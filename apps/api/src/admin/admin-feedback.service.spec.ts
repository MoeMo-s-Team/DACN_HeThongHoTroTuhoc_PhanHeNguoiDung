import { createHash } from 'node:crypto';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser } from '../auth/auth.service';
import { AdminFeedbackService } from './admin-feedback.service';
import { AdminFeedbackQueryDto } from './admin-feedback.dto';

const admin: AuthUser = { id: '94000000-0000-4000-8000-000000000001', fullName: 'Admin', email: 'admin@example.test', role: 'ADMINISTRATOR', status: 'ACTIVE' };

const saveSnapshot = { filter: {}, feedbackIds: ['f1'], totalFeedback: 1, tagStatistics: { AI_PERFORMANCE: 0, STUDY_PLAN: 0, UI_UX: 1, LEARNING_ANALYTICS: 0, OTHER: 0 } };
const saveResult = { issueGroups: [], summary: 'Saved', priorityAreas: [], recommendations: [] };
const savePayload = { inputSnapshot: saveSnapshot, analysisResult: saveResult };
const saveResource = 'feedback-dataset:' + createHash('sha256').update(JSON.stringify({ filter: {}, feedbackIds: ['f1'] })).digest('hex');

describe('AdminFeedbackService', () => {
  const feedback = { findMany: jest.fn(), count: jest.fn(), groupBy: jest.fn() };
  const temporaryContext = { create: jest.fn(), findUnique: jest.fn(), updateMany: jest.fn() };
  const feedbackAnalysis = { create: jest.fn() };
  const currentUser = { findUnique: jest.fn() };
  const prisma = { user: currentUser, feedback, temporaryContext, feedbackAnalysis, $queryRaw: jest.fn(), $transaction: jest.fn() };
  const ai = { infer: jest.fn() };
  let service: AdminFeedbackService;
  beforeEach(() => {
    jest.resetAllMocks();
    prisma.$transaction.mockImplementation((operation: (tx: unknown) => unknown) => operation(prisma));
    service = new AdminFeedbackService(prisma as unknown as PrismaService, ai as never);
    currentUser.findUnique.mockResolvedValue({ role: 'ADMINISTRATOR', status: 'ACTIVE' });
    feedback.findMany.mockResolvedValue([]);
    feedback.count.mockResolvedValue(0);
    feedback.groupBy.mockResolvedValue([]);
    ai.infer.mockReset();
    temporaryContext.create.mockReset();
  });

  it('returns all five zero tag statistics for an empty list', async () => {
    await expect(service.listFeedback(admin, { page: 1, limit: 20 })).resolves.toEqual({
      items: [], tagStatistics: { AI_PERFORMANCE: 0, STUDY_PLAN: 0, UI_UX: 0, LEARNING_ANALYTICS: 0, OTHER: 0 }, meta: { page: 1, limit: 20, total: 0, totalPages: 0 },
    });
  });

  it('uses inclusive combined filters for page, total and all-page tag counts', async () => {
    feedback.count.mockResolvedValue(21);
    feedback.groupBy.mockResolvedValue([{ tag: 'UI_UX', _count: { _all: 21 } }]);
    const query: AdminFeedbackQueryDto = { page: 2, limit: 20, tag: 'UI_UX', rating: 2, fromDate: '2026-10-01T00:00:00.000Z', toDate: '2026-10-02T00:00:00.000Z' };
    const result = await service.listFeedback(admin, query);
    const where = { tag: 'UI_UX', rating: 2, createdAt: { gte: new Date(query.fromDate!), lte: new Date(query.toDate!) } };
    expect(feedback.findMany).toHaveBeenCalledWith(expect.objectContaining({ where, skip: 20, take: 20, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] }));
    expect(feedback.count).toHaveBeenCalledWith({ where });
    expect(feedback.groupBy).toHaveBeenCalledWith({ by: ['tag'], where, _count: { _all: true } });
    expect(result.tagStatistics.UI_UX).toBe(21);
    expect(result.meta).toEqual({ page: 2, limit: 20, total: 21, totalPages: 2 });
  });

  it('rejects a reversed date range before database access', async () => {
    await expect(service.listFeedback(admin, { page: 1, limit: 20, fromDate: '2026-10-02T00:00:00Z', toDate: '2026-10-01T00:00:00Z' })).rejects.toMatchObject({ response: { code: 'VALIDATION_ERROR' } });
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('rejects non-Administrator roles before database access', async () => {
    await expect(service.listFeedback({ ...admin, role: 'TEACHER' }, { page: 1, limit: 20 })).rejects.toMatchObject({ response: { code: 'FORBIDDEN_RESOURCE' } });
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('returns insufficient data without calling AI for an empty filtered dataset', async () => {
    await expect(service.analyze(admin, { filter: {} })).rejects.toMatchObject({ response: { code: 'INSUFFICIENT_DATA' } });
    expect(ai.infer).not.toHaveBeenCalled();
    expect(temporaryContext.create).not.toHaveBeenCalled();
  });

  it('runs both real AI stages with backend-deduplicated feedback IDs and stores the save context', async () => {
    feedback.findMany.mockResolvedValue([
      { id: 'f1', tag: 'UI_UX', rating: 2, content: 'Khó tìm nút chính' },
      { id: 'f2', tag: 'OTHER', rating: 4, content: 'Mất thời gian thao tác' },
    ]);
    feedback.count.mockResolvedValue(2);
    feedback.groupBy.mockResolvedValue([{ tag: 'UI_UX', _count: { _all: 1 } }, { tag: 'OTHER', _count: { _all: 1 } }]);
    ai.infer.mockResolvedValueOnce({ issueGroups: [
      { title: 'Nhóm A', summary: 'A', feedbackIds: ['f1', 'f1', 'f2'] },
      { title: 'Nhóm B', summary: 'B', feedbackIds: ['f2'] },
    ] }).mockResolvedValueOnce({ summary: 'Summary', priorityAreas: ['Ưu tiên'], recommendations: [] });

    const result = await service.analyze(admin, { filter: {} });
    expect(ai.infer).toHaveBeenNthCalledWith(1, admin, 'ADMIN_FEEDBACK_GROUPING_STAGE1', { feedback: [
      { feedbackId: 'f1', tag: 'UI_UX', rating: 2, content: 'Khó tìm nút chính' },
      { feedbackId: 'f2', tag: 'OTHER', rating: 4, content: 'Mất thời gian thao tác' },
    ] });
    expect(ai.infer).toHaveBeenNthCalledWith(2, admin, 'ADMIN_FEEDBACK_SUMMARY_STAGE2', expect.objectContaining({
      issueGroups: [{ title: 'Nhóm A', summary: 'A', feedbackIds: ['f1', 'f2'], count: 2 }], totalFeedback: 2,
    }));
    expect(result.issueGroups).toEqual([{ title: 'Nhóm A', summary: 'A', feedbackIds: ['f1', 'f2'], count: 2 }]);
    expect(temporaryContext.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({
      contextType: 'ADMIN_FEEDBACK_ANALYSIS', ownerUserId: admin.id, resourceKey: expect.stringMatching(/^feedback-dataset:[a-f0-9]{64}$/),
    }) }));
  });

  it('saves only the backend context and atomically consumes its reference', async () => {
    const inputSnapshot = { filter: {}, feedbackIds: ['f1'], totalFeedback: 1, tagStatistics: { AI_PERFORMANCE: 0, STUDY_PLAN: 0, UI_UX: 1, LEARNING_ANALYTICS: 0, OTHER: 0 } };
    const analysisResult = { issueGroups: [], summary: 'Saved', priorityAreas: [], recommendations: [] };
    temporaryContext.findUnique.mockResolvedValue({
      id: 'context-id', ownerUserId: admin.id, resourceKey: saveResource, contextType: 'ADMIN_FEEDBACK_ANALYSIS', status: 'OPEN',
      expiresAt: new Date(Date.now() + 60_000), payload: { inputSnapshot, analysisResult },
    });
    feedbackAnalysis.create.mockResolvedValue({ id: 'analysis-id', createdAt: new Date('2026-12-01T00:00:00Z') });
    temporaryContext.updateMany.mockResolvedValue({ count: 1 });
    await expect(service.saveAnalysis(admin, { analysisRef: 'opaque-ref' })).resolves.toEqual({
      replayed: false, id: 'analysis-id', createdAt: new Date('2026-12-01T00:00:00Z'),
    });
    expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
    expect(feedbackAnalysis.create).toHaveBeenCalledWith({ data: expect.objectContaining({ inputSnapshot, analysisResult }), select: { id: true, createdAt: true } });
    expect(temporaryContext.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'context-id', ownerUserId: admin.id, contextType: 'ADMIN_FEEDBACK_ANALYSIS', status: 'OPEN' },
      data: expect.objectContaining({ status: 'CONSUMED', replayResult: expect.objectContaining({ id: 'analysis-id' }) }),
    }));
  });

  it('replays an already-saved analysis without creating a second record', async () => {
    const requestFingerprint = createHash('sha256').update(JSON.stringify({ analysisRef: 'opaque-ref' })).digest('hex');
    temporaryContext.findUnique.mockResolvedValueOnce({
      id: 'context-id', ownerUserId: admin.id, resourceKey: saveResource, contextType: 'ADMIN_FEEDBACK_ANALYSIS', status: 'CONSUMED',
      expiresAt: new Date(Date.now() - 60_000), retentionUntil: new Date(Date.now() + 60_000), requestFingerprint, payload: savePayload,
      replayResult: { replayed: false, id: 'analysis-id', createdAt: '2026-12-01T00:00:00.000Z' },
    });
    await expect(service.saveAnalysis(admin, { analysisRef: 'opaque-ref' })).resolves.toMatchObject({ replayed: true, id: 'analysis-id' });
    expect(feedbackAnalysis.create).not.toHaveBeenCalled();
    expect(temporaryContext.updateMany).not.toHaveBeenCalled();
  });

  it.each([
    { resourceKey: 'wrong-dataset', payload: savePayload },
    { resourceKey: saveResource, payload: { ...savePayload, analysisResult: {} } },
  ])('rejects invalid analysis context binding or payload before persistence', async ({ resourceKey, payload }) => {
    temporaryContext.findUnique.mockResolvedValue({
      id: 'context-id', ownerUserId: admin.id, resourceKey, contextType: 'ADMIN_FEEDBACK_ANALYSIS', status: 'OPEN',
      expiresAt: new Date(Date.now() + 60_000), payload,
    });
    await expect(service.saveAnalysis(admin, { analysisRef: 'opaque-ref' })).rejects.toMatchObject({
      response: { code: 'CONTEXT_INVALID_OR_EXPIRED' },
    });
    expect(feedbackAnalysis.create).not.toHaveBeenCalled();
  });

  it('checks the current role before saving a preview', async () => {
    currentUser.findUnique.mockResolvedValue({ role: 'TEACHER', status: 'ACTIVE' });
    temporaryContext.findUnique.mockResolvedValue({
      id: 'context-id', ownerUserId: admin.id, resourceKey: saveResource, contextType: 'ADMIN_FEEDBACK_ANALYSIS',
      status: 'OPEN', expiresAt: new Date(Date.now() + 60_000), payload: savePayload,
    });
    await expect(service.saveAnalysis(admin, { analysisRef: 'opaque-ref' })).rejects.toMatchObject({
      response: { code: 'FORBIDDEN_RESOURCE' },
    });
    expect(feedbackAnalysis.create).not.toHaveBeenCalled();
  });

  it('validates ISO dates, rating, tag and pagination at the HTTP boundary', async () => {
    for (const input of [{ fromDate: 'yesterday' }, { toDate: '2026-02-30T00:00:00Z' }, { rating: '0' }, { rating: '1.2' }, { tag: 'INVALID' }, { page: '0' }, { limit: '101' }]) {
      expect((await validate(plainToInstance(AdminFeedbackQueryDto, input))).length).toBeGreaterThan(0);
    }
    expect(await validate(plainToInstance(AdminFeedbackQueryDto, { rating: '5', tag: 'OTHER', page: '2' }))).toEqual([]);
  });
});
