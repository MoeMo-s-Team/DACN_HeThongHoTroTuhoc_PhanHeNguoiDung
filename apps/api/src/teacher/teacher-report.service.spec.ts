import { TeacherReportService } from './teacher-report.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser } from '../auth/auth.service';

const teacher = { id: 'teacher-1', role: 'TEACHER' } as AuthUser;
const classId = '83000000-0000-4000-8000-000000000001';
const report = { id: 'report-1', classId, createdAt: new Date() };
const payload = {
  inputSnapshot: {
    classId, studentCount: 12, classAverageScore: null, classCompletionRate: 60, overdueTaskCount: 0,
    topicAverageScores: [], needsAttentionStudents: [], progressWarnings: [],
  },
  analysisResult: { summary: 'Summary', weakTopics: [], progressIssues: [], attentionGroups: [], recommendations: [] },
};

function setup() {
  const context = {
    id: 'context-1',
    ownerUserId: teacher.id,
    resourceKey: `class:${classId}`,
    contextType: 'TEACHER_CLASS_ANALYSIS',
    status: 'OPEN',
    payload,
    replayResult: null,
    expiresAt: new Date(Date.now() + 60_000),
    retentionUntil: new Date(Date.now() + 60_000),
  };
  const tx = {
    $queryRaw: jest.fn().mockResolvedValueOnce([{ id: classId, teacher_id: teacher.id }]).mockResolvedValueOnce([]),
    temporaryContext: { findUnique: jest.fn().mockResolvedValue(context), update: jest.fn() },
    classAnalysisReport: { create: jest.fn().mockResolvedValue(report) },
  };
  const prisma = { $transaction: jest.fn((action: (value: typeof tx) => unknown) => action(tx)) };
  return { context, tx, service: new TeacherReportService(prisma as unknown as PrismaService) };
}

describe('TeacherReportService', () => {
  it('copies the backend snapshot and consumes the context after inserting the report', async () => {
    const { tx, service } = setup();
    await expect(service.save(teacher, classId, 'ref')).resolves.toEqual({
      ...report, createdAt: report.createdAt.toISOString(), replayed: false,
    });
    expect(tx.classAnalysisReport.create).toHaveBeenCalledWith({ data: { classId, ...payload } });
    expect(tx.temporaryContext.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: 'CONSUMED', consumedAt: expect.any(Date), retentionUntil: expect.any(Date) }),
    }));
  });

  it('replays a consumed report inside retention even after the open expiry', async () => {
    const { context, tx, service } = setup();
    const replayResult = { ...report, createdAt: report.createdAt.toISOString() };
    tx.temporaryContext.findUnique.mockResolvedValue({
      ...context, status: 'CONSUMED', expiresAt: new Date(0), replayResult,
    });
    await expect(service.save(teacher, classId, 'ref')).resolves.toEqual({ ...replayResult, replayed: true });
    expect(tx.classAnalysisReport.create).not.toHaveBeenCalled();
  });

  it.each([
    { ownerUserId: 'other' },
    { resourceKey: 'class:other' },
    { contextType: 'ADMIN_FEEDBACK_ANALYSIS' },
    { expiresAt: new Date(0) },
    { status: 'CONSUMED', retentionUntil: new Date(0) },
    { payload: { ...payload, analysisResult: { summary: 'Incomplete result' } } },
  ])('rejects an invalid context %j', async (override) => {
    const { context, tx, service } = setup();
    tx.temporaryContext.findUnique.mockResolvedValue({ ...context, ...override });
    await expect(service.save(teacher, classId, 'ref')).rejects.toMatchObject({
      response: { code: 'CONTEXT_INVALID_OR_EXPIRED' },
    });
    expect(tx.classAnalysisReport.create).not.toHaveBeenCalled();
  });

  it('does not return success if the context update fails', async () => {
    const { tx, service } = setup();
    tx.temporaryContext.update.mockRejectedValueOnce(new Error('Database failure'));
    await expect(service.save(teacher, classId, 'ref')).rejects.toThrow('Database failure');
    expect(tx.classAnalysisReport.create).toHaveBeenCalledTimes(1);
  });
});
