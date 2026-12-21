import { AuthUser } from '../auth/auth.service';
import { PrismaService } from '../prisma/prisma.service';
import { TeacherService } from './teacher.service';
import { TeacherHistoryService } from './teacher-history.service';

const teacher = { id: 'teacher-1', role: 'TEACHER' } as AuthUser;
const classId = '93000000-0000-4000-8000-000000000001';
const reportId = '93000000-0000-4000-8000-000000000002';
const oldSavedAnalysis = {
  summary: 'Historical free-text report remains a stored snapshot.',
  weakTopics: [{ topicId: 'topic-old', topicName: 'Algebra', reason: 'Legacy stored reason.' }],
  progressIssues: [],
  attentionGroups: [],
  recommendations: [{ title: 'Review topic', description: 'Legacy stored recommendation.' }],
};

describe('TeacherHistoryService', () => {
  it('returns a legacy saved analysis snapshot as stored without rerendering it', async () => {
    const record = {
      id: reportId,
      classId,
      inputSnapshot: { classId, studentCount: 4, classAverageScore: null, topicAverageScores: [], classCompletionRate: null,
        overdueTaskCount: 0, needsAttentionStudents: [{ studentId: 'student-old', fullName: 'Tên tại thời điểm phân tích', reasons: ['AVERAGE_SCORE_BELOW_60'] }], progressWarnings: [] },
      analysisResult: oldSavedAnalysis,
      createdAt: new Date('2026-12-01T12:00:00.000Z'),
    };
    const prisma = { classAnalysisReport: { findFirst: jest.fn().mockResolvedValue(record) } };
    const teacherService = {
      validateTeacherClass: jest.fn(),
      getStudents: jest.fn().mockResolvedValue({ items: [{ student: { id: 'student-old', fullName: 'Tên đã đổi sau báo cáo' } }] }),
    };
    const service = new TeacherHistoryService(prisma as unknown as PrismaService, teacherService as unknown as TeacherService);

    await expect(service.getReport(teacher, classId, reportId)).resolves.toEqual(record);
    expect(teacherService.validateTeacherClass).toHaveBeenCalledWith(teacher, classId);
    expect(teacherService.getStudents).not.toHaveBeenCalled();
    expect(prisma.classAnalysisReport.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: reportId, classId }, select: expect.objectContaining({ analysisResult: true }),
    }));
  });
});
