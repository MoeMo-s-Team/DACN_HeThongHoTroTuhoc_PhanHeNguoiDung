import { AuthUser } from '../auth/auth.service';
import { Prisma } from '@prisma/client';
import { StudyPlanAdjustmentService } from './study-plan-adjustment.service';

describe('StudyPlanAdjustmentService', () => {
  const student: AuthUser = { id: 'student-1', fullName: 'Student', email: 's@example.test', role: 'STUDENT', status: 'ACTIVE' };

  it('rejects missing current plans before inference or temporary context creation', async () => {
    const prisma = { studyPlan: { findMany: jest.fn().mockResolvedValue([]) }, temporaryContext: { create: jest.fn() } };
    const ai = { infer: jest.fn(), isDacnDatabase: () => false, isDacnPhase1Enabled: () => false };
    const service = new StudyPlanAdjustmentService(prisma as never, ai as never);

    await expect(service.generate(student)).rejects.toMatchObject({ response: { code: 'NO_CURRENT_PLAN' } });
    expect(ai.infer).not.toHaveBeenCalled();
    expect(prisma.temporaryContext.create).not.toHaveBeenCalled();
  });

  it('takes the shared Student row lock before loading the current plan for apply', async () => {
    const transaction = {
      $queryRaw: jest.fn().mockResolvedValue([{ id: 'student-1' }]),
      temporaryContext: { findUnique: jest.fn().mockResolvedValue({
        id: 'context-1', ownerUserId: student.id, contextType: 'STUDY_PLAN_ADJUSTMENT', status: 'OPEN',
        resourceKey: 'plan-1', expiresAt: new Date('2099-01-01T00:00:00.000Z'),
        payload: { planId: 'plan-1', changes: [] },
      }) },
      studyPlan: { findFirst: jest.fn().mockResolvedValue(null) },
    };
    const prisma = { $transaction: jest.fn((callback) => callback(transaction)) };
    const service = new StudyPlanAdjustmentService(prisma as never, { isDacnDatabase: () => false } as never);

    await expect(service.apply(student, { adjustmentRef: 'adjustment-1' })).rejects.toMatchObject({
      response: { code: 'STALE_PREVIEW' },
    });
    expect(transaction.$queryRaw).toHaveBeenCalledTimes(2);
    expect(transaction.studyPlan.findFirst).toHaveBeenCalledTimes(1);
  });

  it('rejects Apply for the excluded non-seed plan and tasks before loading or mutating them', async () => {
    const transaction = {
      $queryRaw: jest.fn().mockResolvedValue([{ id: student.id }]),
      temporaryContext: { findUnique: jest.fn().mockResolvedValue({
        id: 'context-1', ownerUserId: student.id, contextType: 'STUDY_PLAN_ADJUSTMENT', status: 'OPEN',
        resourceKey: '90000000-0000-4000-8000-000000000001', expiresAt: new Date('2099-01-01T00:00:00.000Z'),
        payload: { planId: '90000000-0000-4000-8000-000000000001', changes: [{ taskId: '90000000-0000-4000-8000-000000000002' }] },
      }) },
      studyPlan: { findFirst: jest.fn(), updateMany: jest.fn() },
      studyTask: { updateMany: jest.fn() },
    };
    const prisma = { $transaction: jest.fn((callback) => callback(transaction)) };
    const service = new StudyPlanAdjustmentService(prisma as never, { isDacnDatabase: () => true } as never);

    await expect(service.apply(student, { adjustmentRef: 'adjustment-1' })).rejects.toMatchObject({
      response: { code: 'CONTEXT_INVALID_OR_EXPIRED' },
    });
    expect(transaction.studyPlan.findFirst).not.toHaveBeenCalled();
    expect(transaction.studyTask.updateMany).not.toHaveBeenCalled();
  });

  it('rejects a Phase 1 adjustment after the opt-in is disabled', async () => {
    const transaction = {
      $queryRaw: jest.fn().mockResolvedValue([{ id: student.id }]),
      temporaryContext: { findUnique: jest.fn().mockResolvedValue({
        id: 'context-1', ownerUserId: student.id, contextType: 'STUDY_PLAN_ADJUSTMENT', status: 'OPEN',
        resourceKey: 'non-seed-plan', expiresAt: new Date('2027-01-30T00:00:00.000Z'),
        payload: { planId: 'non-seed-plan', changes: [], dacnPhase1Scope: 'PHASE1-DACN-2027' },
      }) },
      studyPlan: { findFirst: jest.fn() },
    };
    const prisma = { $transaction: jest.fn((callback) => callback(transaction)) };
    const service = new StudyPlanAdjustmentService(prisma as never, {
      isDacnDatabase: () => true, isDacnPhase1Enabled: () => false,
    } as never);
    await expect(service.apply(student, { adjustmentRef: 'phase1-ref' }))
      .rejects.toMatchObject({ response: { code: 'CONTEXT_INVALID_OR_EXPIRED' } });
    expect(transaction.studyPlan.findFirst).not.toHaveBeenCalled();
  });

  it('does not select or dispatch the unverified non-seed Student One plan', async () => {
    const excludedPlan = {
      id: '90000000-0000-4000-8000-000000000001',
      status: 'ACTIVE',
      endDate: new Date('2099-12-31T00:00:00.000Z'),
      tasks: [{ id: '90000000-0000-4000-8000-000000000002', title: 'unverified task text', status: 'TODO' }],
    };
    const prisma = { studyPlan: { findMany: jest.fn().mockResolvedValue([excludedPlan]) }, temporaryContext: { create: jest.fn() } };
    const ai = { infer: jest.fn(), isDacnDatabase: () => true, isDacnPhase1Enabled: () => false };
    const service = new StudyPlanAdjustmentService(prisma as never, ai as never);

    await expect(service.generate({ ...student, id: '10000000-0000-4000-8000-000000000001', email: 'student.one@example.test' }))
      .rejects.toMatchObject({ response: { code: 'NO_CURRENT_PLAN' } });
    expect(prisma.studyPlan.findMany).toHaveBeenCalled();
    expect(ai.infer).not.toHaveBeenCalled();
    expect(prisma.temporaryContext.create).not.toHaveBeenCalled();
  });

  it('calculates progress from the same verified plan and its tasks sent to AI', async () => {
    const todoTask = { id: '60000000-0000-4000-8000-000000000004', topicId: 'topic-js', title: 'Review JavaScript', goal: 'Complete: Review JavaScript',
      expectedMinutes: 45, dueDate: new Date('2026-12-01T00:00:00.000Z'), priority: 'HIGH', status: 'TODO' };
    const completedTask = { id: '60000000-0000-4000-8000-000000000005', title: 'Practice algorithms', goal: 'Complete: Practice algorithms',
      expectedMinutes: 60, dueDate: new Date('2026-12-02T00:00:00.000Z'), priority: 'MEDIUM', status: 'COMPLETED' };
    const plan = { id: '40000000-0000-4000-8000-000000000003', startDate: new Date('2026-11-01T00:00:00.000Z'),
      endDate: new Date('2099-12-31T00:00:00.000Z'), goal: 'Build strong foundations', tasks: [todoTask, completedTask] };
    const prisma = {
      studyPlan: { findMany: jest.fn().mockResolvedValue([plan]) },
      $transaction: jest.fn((callback) => callback({ topic: { findMany: jest.fn().mockResolvedValue([{
        id: 'topic-js', name: 'JavaScript', assessmentResults: [{ id: 'assessment-1', score: new Prisma.Decimal(80), evaluatedAt: new Date('2026-11-20T00:00:00Z') }],
        lessons: [
          { id: 'lesson-js-1', quiz: { attempts: [{ id: 'attempt-1', score: new Prisma.Decimal(100), submittedAt: new Date('2026-11-21T00:00:00Z') }] } },
          { id: 'lesson-js-2', quiz: null },
        ],
      }]) } })),
      temporaryContext: { create: jest.fn().mockResolvedValue({}) },
    };
    const ai = { infer: jest.fn().mockResolvedValue({ changes: [{ taskId: todoTask.id, expectedMinutes: 30 }] }), isDacnDatabase: () => true, isDacnPhase1Enabled: () => false };
    const service = new StudyPlanAdjustmentService(prisma as never, ai as never);

    await service.generate({ ...student, id: '10000000-0000-4000-8000-000000000006', email: 'student.03@example.test' });

    expect(ai.infer).toHaveBeenCalledWith(expect.objectContaining({ id: '10000000-0000-4000-8000-000000000006' }),
      'STUDENT_STUDY_PLAN_ADJUSTMENT', expect.objectContaining({
        todoTasks: [{ taskId: todoTask.id, topicId: 'topic-js', title: todoTask.title, expectedMinutes: 45, dueDate: todoTask.dueDate.toISOString(), priority: 'HIGH' }],
        actualProgress: 50,
        expectedProgress: 100,
        overdueTasks: 1,
        remainingMinutes: 45,
        topicMastery: [{ topicId: 'topic-js', topicName: 'JavaScript', score: 94, classification: 'GOOD', quizzedLessons: 1, totalLessons: 2 }],
      }));
  });

  it('returns an empty preview when a valid AI suggestion makes no effective change', async () => {
    const task = { id: 'non-seed-task', title: 'Ôn tập', expectedMinutes: 45,
      dueDate: new Date('2027-01-20T00:00:00.000Z'), priority: 'HIGH', status: 'TODO' };
    const plan = { id: 'non-seed-plan', startDate: new Date('2026-12-01T00:00:00.000Z'),
      endDate: new Date('2027-01-30T00:00:00.000Z'), goal: 'Mục tiêu riêng', tasks: [task] };
    const prisma = {
      studyPlan: { findMany: jest.fn().mockResolvedValue([plan]) },
      $transaction: jest.fn((callback) => callback({ topic: { findMany: jest.fn().mockResolvedValue([]) } })),
      temporaryContext: { create: jest.fn().mockResolvedValue({}) },
    };
    const ai = { infer: jest.fn().mockResolvedValue({ changes: [{ taskId: task.id, expectedMinutes: 45 }] }),
      isDacnDatabase: () => true, isDacnPhase1Enabled: () => true,
      dacnPhase1ExpiresAt: () => new Date('2027-02-01T00:00:00+07:00') };
    const service = new StudyPlanAdjustmentService(prisma as never, ai as never);

    const result = await service.generate(student);
    expect(result.preview.changes).toEqual([]);
    expect(prisma.temporaryContext.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({
      payload: { planId: plan.id, changes: [], dacnPhase1Scope: 'PHASE1-DACN-2027' },
    }) }));
  });

  it('preserves the existing CP-002 no-op preview behavior', async () => {
    const task = { id: '60000000-0000-4000-8000-000000000004', title: 'Ôn tập', expectedMinutes: 45,
      dueDate: new Date('2099-01-20T00:00:00.000Z'), priority: 'HIGH', status: 'TODO' };
    const plan = { id: '40000000-0000-4000-8000-000000000003', startDate: new Date('2026-12-01T00:00:00.000Z'),
      endDate: new Date('2099-01-30T00:00:00.000Z'), goal: 'Build core computing knowledge', tasks: [task] };
    const prisma = {
      studyPlan: { findMany: jest.fn().mockResolvedValue([plan]) },
      $transaction: jest.fn((callback) => callback({ topic: { findMany: jest.fn().mockResolvedValue([]) } })),
      temporaryContext: { create: jest.fn().mockResolvedValue({}) },
    };
    const ai = { infer: jest.fn().mockResolvedValue({ changes: [{ taskId: task.id, expectedMinutes: 45 }] }),
      isDacnDatabase: () => true, isDacnPhase1Enabled: () => false };
    const service = new StudyPlanAdjustmentService(prisma as never, ai as never);

    const result = await service.generate({ ...student, id: '10000000-0000-4000-8000-000000000001', email: 'student.one@example.test' });
    expect(result.preview.changes).toEqual([{ taskId: task.id, title: task.title, expectedMinutes: 45,
      dueDate: task.dueDate.toISOString(), priority: 'HIGH' }]);
    expect(prisma.temporaryContext.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({
      payload: { planId: plan.id, changes: [{ taskId: task.id, expectedMinutes: 45 }] },
    }) }));
  });
});
