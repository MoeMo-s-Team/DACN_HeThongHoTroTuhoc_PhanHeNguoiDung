import { AuthUser } from '../auth/auth.service';
import { AiOutputValidator } from '../ai/ai-output.validator';
import { AiService } from '../ai/ai.service';
import { PrismaService } from '../prisma/prisma.service';
import { TeacherAnalysisService } from './teacher-analysis.service';
import { TeacherAnalysisAiInput } from './teacher-analysis-evidence';
import { TeacherService } from './teacher.service';

const teacher: AuthUser = {
  id: '95000000-0000-4000-8000-000000000001', fullName: 'Teacher A', email: 'teacher@example.test', role: 'TEACHER', status: 'ACTIVE',
};
const classId = '95000000-0000-4000-8000-000000000010';

describe('TeacherAnalysisService', () => {
  const prisma = {
    classMember: { findMany: jest.fn() },
    assessmentResult: { count: jest.fn() },
    studyPlan: { count: jest.fn() },
    temporaryContext: { create: jest.fn() },
  };
  const teacherService = { validateTeacherClass: jest.fn(), getDashboard: jest.fn() };
  const ai = { infer: jest.fn() };
  const validator = { validate: jest.fn() };
  let service: TeacherAnalysisService;

  beforeEach(() => {
    jest.resetAllMocks();
    service = new TeacherAnalysisService(
      prisma as unknown as PrismaService,
      teacherService as unknown as TeacherService,
      ai as unknown as AiService,
      validator as unknown as AiOutputValidator,
    );
    teacherService.validateTeacherClass.mockResolvedValue({ id: classId, name: 'Class A', teacherId: teacher.id });
    prisma.classMember.findMany.mockResolvedValue([{ studentId: 'student-1' }]);
    prisma.assessmentResult.count.mockResolvedValue(1);
    prisma.studyPlan.count.mockResolvedValue(0);
    teacherService.getDashboard.mockResolvedValue({
      class: { id: classId, name: 'Class A' }, studentCount: 1, classAverageScore: 55,
      topicAverageScores: [{ topic: { id: 'topic-1', name: 'Topic A' }, averageScore: 55, weakTopic: true }],
      classCompletionRate: null, overdueTaskCount: 0,
      needsAttentionStudents: [{ studentId: 'student-1', fullName: 'Student Name', reasons: ['AVERAGE_SCORE_BELOW_60'] }],
      progressWarnings: [],
    });
    ai.infer.mockImplementation(async (_user, _task, input: TeacherAnalysisAiInput) => {
      const topic = input.evidenceCatalog.find(({ kind }) => kind === 'WEAK_TOPIC')!;
      const attention = input.evidenceCatalog.find(({ kind, studentId }) => kind === 'ATTENTION_REASON' && studentId === 'student-1')!;
      return {
        taskContractVersion: 'structured-evidence-v1',
        highlights: [topic.evidenceId],
        attentionGroups: [{ reasonCodes: ['AVERAGE_SCORE_BELOW_60'], evidenceIds: [attention.evidenceId] }],
        recommendations: [{ action: 'REVIEW_WEAK_TOPIC', evidenceIds: [topic.evidenceId] }],
      };
    });
    validator.validate.mockReturnValue({ valid: true });
    prisma.temporaryContext.create.mockResolvedValue({});
  });

  it('rejects insufficient source data before inference or log-producing AI call', async () => {
    prisma.assessmentResult.count.mockResolvedValue(0);
    prisma.studyPlan.count.mockResolvedValue(0);
    await expect(service.analyze(teacher, classId)).rejects.toMatchObject({ response: { code: 'INSUFFICIENT_DATA' } });
    expect(ai.infer).not.toHaveBeenCalled();
    expect(prisma.temporaryContext.create).not.toHaveBeenCalled();
  });

  it('sends an opaque evidence catalog, renders from backend facts, and creates an owned class context', async () => {
    const result = await service.analyze(teacher, classId);
    expect(ai.infer).toHaveBeenCalledWith(teacher, 'TEACHER_CLASS_ANALYSIS', expect.objectContaining({
      taskContractVersion: 'structured-evidence-v1', evidenceCatalog: expect.arrayContaining([
        expect.objectContaining({ scope: 'topic', kind: 'WEAK_TOPIC', topicId: 'topic-1' }),
        expect.objectContaining({ scope: 'student', kind: 'ATTENTION_REASON', studentId: 'student-1', value: 'AVERAGE_SCORE_BELOW_60' }),
      ]),
    }));
    expect(ai.infer.mock.calls[0][2].evidenceCatalog.some((item: { fullName?: unknown }) => 'fullName' in item)).toBe(false);
    expect(result.result.weakTopics).toEqual([{
      topicId: 'topic-1', topicName: 'Topic A', reason: 'Điểm trung bình chủ đề “Topic A” là 55/100.',
    }]);
    expect(result.result.attentionGroups).toEqual([{
      title: 'Nhóm cần hỗ trợ', studentIds: ['student-1'], description: 'Điểm trung bình dưới 60/100.',
    }]);
    expect(prisma.temporaryContext.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({
      contextType: 'TEACHER_CLASS_ANALYSIS', ownerUserId: teacher.id, resourceKey: `class:${classId}`,
      payload: expect.objectContaining({ inputSnapshot: expect.objectContaining({
        needsAttentionStudents: [{ studentId: 'student-1', fullName: 'Student Name', reasons: ['AVERAGE_SCORE_BELOW_60'] }],
      }) }),
    }) }));
  });

  it('does not create a usable context for invalid AI output', async () => {
    validator.validate.mockReturnValue({ valid: false, code: 'AI_INVALID_STRUCTURE', category: 'semantic', issues: [] });
    await expect(service.analyze(teacher, classId)).rejects.toMatchObject({ response: { code: 'AI_INVALID_STRUCTURE' } });
    expect(prisma.temporaryContext.create).not.toHaveBeenCalled();
  });
});
