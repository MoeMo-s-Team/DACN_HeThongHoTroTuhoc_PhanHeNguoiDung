import { randomUUID } from 'node:crypto';
import { aiAttemptError } from '../src/ai/ai-errors';
import { PrismaClient } from '@prisma/client';
import { requireTestDatabaseUrl } from '../prisma/test-database-url';
import { MVP_COURSE_ID } from '../src/common/mvp-course';
import { PrismaService } from '../src/prisma/prisma.service';
import { StudentDashboardService } from '../src/student/student-dashboard.service';
import { StudentLearningAnalysisService } from '../src/student/student-learning-analysis.service';
import { StudyContextService } from '../src/student/study-context.service';
import { StudyPlanGenerationService } from '../src/student/study-plan-generation.service';
import { StudyPlanApplyService } from '../src/student/study-plan-apply.service';
import { StudyPlanAdjustmentService } from '../src/student/study-plan-adjustment.service';

describe('Student AI Phase 1 on isolated PostgreSQL test database', () => {
  const prisma = new PrismaClient({ datasourceUrl: requireTestDatabaseUrl() });
  const users = [randomUUID(), randomUUID()];
  const topicId = randomUUID();
  const students = users.map((id, index) => ({ id, fullName: `Phase 1 Student ${index}`, email: `phase1-${id}@example.test`, role: 'STUDENT' as const, status: 'ACTIVE' as const }));
  const deadline = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString();
  const dueDate = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString();
  const dashboard = new StudentDashboardService(prisma as unknown as PrismaService);
  const infer = jest.fn(async (_user: unknown, task: string, input: Record<string, unknown>) => {
    if (task === 'STUDENT_LEARNING_ANALYSIS') return { reasons: ['Có dữ liệu đánh giá.', 'Tiếp tục ôn tập.'] };
    if (task === 'STUDENT_STUDY_PLAN_GENERATION') return { planTitle: 'Kế hoạch cá nhân', tasks: [{
      title: 'Ôn chủ đề', topicId, goal: 'Hiểu nội dung', expectedMinutes: 60, dueDate, priority: 'HIGH', reason: null,
    }] };
    if (task === 'STUDENT_STUDY_PLAN_ADJUSTMENT') return { changes: [{ taskId: (input.todoTasks as Array<{ taskId: string }>)[0].taskId, expectedMinutes: 45 }] };
    throw new Error(`Unexpected task ${task}`);
  });
  const ai = {
    infer,
    isDacnDatabase: () => true,
    isDacnPhase1Enabled: () => true,
    isDacnDevelopmentScopeEnabled: () => false,
    dacnPhase1ExpiresAt: () => new Date('2027-02-01T00:00:00+07:00'),
    dacnDevelopmentScopeExpiresAt: () => new Date('2026-12-18T00:00:00+07:00'),
  };
  const learning = new StudentLearningAnalysisService(dashboard, ai as never);
  const generation = new StudyPlanGenerationService(prisma as unknown as PrismaService, dashboard, new StudyContextService(), ai as never);
  const apply = new StudyPlanApplyService(prisma as unknown as PrismaService, ai as never);
  const adjustment = new StudyPlanAdjustmentService(prisma as unknown as PrismaService, ai as never);

  beforeAll(async () => {
    await prisma.$connect();
    await prisma.topic.create({ data: { id: topicId, courseId: MVP_COURSE_ID, name: 'Chủ đề Phase 1' } });
    for (const [index, student] of students.entries()) {
      await prisma.user.create({ data: { id: student.id, fullName: student.fullName, email: student.email, passwordHash: 'unused', role: 'STUDENT' } });
      await prisma.assessmentResult.create({ data: { studentId: student.id, topicId, score: index === 0 ? 48 : 87, evaluatedAt: new Date() } });
    }
  });

  afterAll(async () => {
    await prisma.temporaryContext.deleteMany({ where: { ownerUserId: { in: users } } });
    await prisma.studyTask.deleteMany({ where: { studyPlan: { studentId: { in: users } } } });
    await prisma.studyPlan.deleteMany({ where: { studentId: { in: users } } });
    await prisma.assessmentResult.deleteMany({ where: { studentId: { in: users } } });
    await prisma.topic.delete({ where: { id: topicId } });
    await prisma.user.deleteMany({ where: { id: { in: users } } });
    await prisma.$disconnect();
  });

  it('uses each Student’s assessment and custom goal without fixture limits', async () => {
    for (const [index, student] of students.entries()) {
      const result = await learning.analyze(student, `Mục tiêu cá nhân ${index}`);
      expect(result.summary).toBe('Có dữ liệu đánh giá.');
      expect(infer).toHaveBeenCalledWith(student, 'STUDENT_LEARNING_ANALYSIS', expect.objectContaining({
        goal: `Mục tiêu cá nhân ${index}`, assessments: [expect.objectContaining({ score: index === 0 ? 48 : 87 })],
      }));
    }
  });

  it('does not persist a preview or plan when Phase 1 generation times out', async () => {
    const student = students[0];
    const before = await prisma.temporaryContext.count({ where: { ownerUserId: student.id } });
    infer.mockRejectedValueOnce(aiAttemptError('AI_TIMEOUT'));

    await expect(generation.generate(student, {
      goal: 'Mục tiêu timeout riêng', availableHoursPerWeek: 6.333, targetDeadline: deadline,
    })).rejects.toMatchObject({ publicCode: 'AI_TIMEOUT' });

    expect(await prisma.temporaryContext.count({ where: { ownerUserId: student.id } })).toBe(before);
    expect(await prisma.studyPlan.count({ where: { studentId: student.id } })).toBe(0);
  });

  it('generates, applies, reloads, and adjusts each Student plan with ownership protection', async () => {
    for (const [index, student] of students.entries()) {
      const availableHoursPerWeek = index === 0 ? 6.333 : 7.25;
      const expectedMinutesPerWeek = index === 0 ? 380 : 435;
      const preview = await generation.generate(student, {
        goal: `Tự học mục tiêu riêng ${index}`, availableHoursPerWeek, targetDeadline: deadline,
      });
      expect(preview.textEditsAllowed).toBe(true);
      expect(preview.preview.availableMinutesPerWeek).toBe(expectedMinutesPerWeek);
      expect(infer).toHaveBeenCalledWith(student, 'STUDENT_STUDY_PLAN_GENERATION', expect.objectContaining({
        availableMinutesPerWeek: expectedMinutesPerWeek,
      }));
      await expect(apply.apply(students[1 - index], { planPreviewRef: preview.planPreviewRef }))
        .rejects.toMatchObject({ response: { code: 'CONTEXT_INVALID_OR_EXPIRED' } });
      const applied = await apply.apply(student, { planPreviewRef: preview.planPreviewRef, planTitle: `Đã chỉnh ${index}` });
      expect(applied.replayed).toBe(false);
      expect((applied as { plan: { availableMinutesPerWeek: number } }).plan.availableMinutesPerWeek).toBe(expectedMinutesPerWeek);
      const reloaded = await apply.getCurrent(student);
      expect(reloaded.plan).toMatchObject({ id: (applied as { plan: { id: string } }).plan.id,
        title: `Đã chỉnh ${index}`, goal: `Tự học mục tiêu riêng ${index}`, availableMinutesPerWeek: expectedMinutesPerWeek });
      expect(reloaded.tasks).toHaveLength(1);
      const adjustmentPreview = await adjustment.generate(student);
      expect(adjustmentPreview.preview.changes).toHaveLength(1);
      await expect(adjustment.apply(students[1 - index], { adjustmentRef: adjustmentPreview.adjustmentRef }))
        .rejects.toMatchObject({ response: { code: 'CONTEXT_INVALID_OR_EXPIRED' } });
      await adjustment.apply(student, { adjustmentRef: adjustmentPreview.adjustmentRef });
      expect((await apply.getCurrent(student)).tasks[0].expectedMinutes).toBe(45);
      infer.mockResolvedValueOnce({ changes: [{ taskId: reloaded.tasks[0].id, expectedMinutes: 45 }] });
      const noOp = await adjustment.generate(student);
      expect(noOp.preview.changes).toEqual([]);
      await adjustment.apply(student, { adjustmentRef: noOp.adjustmentRef });
      expect((await apply.getCurrent(student)).tasks[0].expectedMinutes).toBe(45);
    }
  });
});
