import { AuthUser } from '../auth/auth.service';
import { StudyPlanApplyService } from './study-plan-apply.service';

describe('StudyPlanApplyService', () => {
  const student: AuthUser = { id: 'student-1', fullName: 'Student', email: 's@example.test', role: 'STUDENT', status: 'ACTIVE' };
  const syntheticPreview = {
    planTitle: 'Synthetic plan', goal: 'Build core computing knowledge', availableMinutesPerWeek: 300,
    targetDeadline: '2099-01-01T00:00:00.000Z',
    tasks: [{ previewTaskId: 'preview-task', topic: { id: 'topic-1', name: 'Trees' }, title: 'Read trees', goal: 'Understand trees',
      expectedMinutes: 60, dueDate: '2098-12-01T00:00:00.000Z', priority: 'HIGH', reason: null }],
  };

  function createTransaction(payload: unknown, currentPlans: { id: string }[] = []) {
    const transaction = {
      $queryRaw: jest.fn().mockResolvedValue([{ id: 'context-1' }]),
      temporaryContext: {
        findUnique: jest.fn().mockResolvedValue({ id: 'context-1', opaqueRef: 'preview-ref', ownerUserId: student.id,
          resourceKey: student.id, contextType: 'STUDY_PLAN_PREVIEW', status: 'OPEN', payload,
          expiresAt: new Date('2098-01-01T00:00:00.000Z') }),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      studyPlan: {
        findFirst: jest.fn().mockResolvedValue(currentPlans[0] ?? null),
        findMany: jest.fn().mockResolvedValue(currentPlans),
        update: jest.fn(),
        create: jest.fn().mockResolvedValue({ id: '41000000-0000-4000-8000-000000000001', title: syntheticPreview.planTitle,
          goal: syntheticPreview.goal, availableMinutesPerWeek: 300, startDate: new Date('2026-12-10T00:00:00.000Z'),
          endDate: new Date('2099-01-01T00:00:00.000Z'), status: 'ACTIVE', createdAt: new Date('2026-12-10T00:00:00.000Z'), tasks: [] }),
      },
      topic: { findMany: jest.fn().mockResolvedValue([{ id: 'topic-1' }]) },
    };
    const prisma = { $transaction: jest.fn((callback) => callback(transaction)) };
    return { transaction, prisma };
  }

  it('rejects a preview reference that is not owned by this Student without mutating a plan', async () => {
    const transaction = {
      $queryRaw: jest.fn().mockResolvedValue([]),
      temporaryContext: { findUnique: jest.fn().mockResolvedValue(null) },
      studyPlan: { findFirst: jest.fn(), update: jest.fn(), create: jest.fn() },
    };
    const prisma = { $transaction: jest.fn((callback) => callback(transaction)) };
    const service = new StudyPlanApplyService(prisma as never, { isDacnDatabase: () => false } as never);

    await expect(service.apply(student, { planPreviewRef: 'unknown-ref' })).rejects.toMatchObject({
      response: { code: 'CONTEXT_INVALID_OR_EXPIRED' },
    });
    expect(transaction.studyPlan.create).not.toHaveBeenCalled();
  });

  it('rejects old unmarked previews on dacn', async () => {
    const { transaction, prisma } = createTransaction({ preview: syntheticPreview });
    const service = new StudyPlanApplyService(prisma as never, { isDacnDatabase: () => true } as never);

    await expect(service.apply(student, { planPreviewRef: 'preview-ref' })).rejects.toMatchObject({
      response: { code: 'CONTEXT_INVALID_OR_EXPIRED' },
    });
    expect(transaction.studyPlan.update).not.toHaveBeenCalled();
    expect(transaction.studyPlan.create).not.toHaveBeenCalled();
  });

  it('does not archive or overwrite the excluded non-seed current plan', async () => {
    const { transaction, prisma } = createTransaction({ preview: syntheticPreview, dacnSyntheticScope: 'CP-002-DACN-SYNTHETIC' },
      [
        { id: '40000000-0000-4000-8000-000000000001' },
        { id: '90000000-0000-4000-8000-000000000001' },
      ]);
    const service = new StudyPlanApplyService(prisma as never, { isDacnDatabase: () => true } as never);

    await expect(service.apply(student, { planPreviewRef: 'preview-ref' })).rejects.toMatchObject({
      response: { code: 'CONTEXT_INVALID_OR_EXPIRED' },
    });
    expect(transaction.studyPlan.findMany).toHaveBeenCalledTimes(1);
    expect(transaction.studyPlan.update).not.toHaveBeenCalled();
    expect(transaction.studyPlan.create).not.toHaveBeenCalled();
  });

  it('creates lineage IDs only from a trusted dacn preview and rejects free-text edits', async () => {
    const { transaction, prisma } = createTransaction({ preview: syntheticPreview, dacnSyntheticScope: 'CP-002-DACN-SYNTHETIC' });
    const service = new StudyPlanApplyService(prisma as never, { isDacnDatabase: () => true } as never);

    await expect(service.apply(student, { planPreviewRef: 'preview-ref', planTitle: 'Personal plan' })).rejects.toMatchObject({
      response: { code: 'CONTEXT_INVALID_OR_EXPIRED' },
    });
    expect(transaction.studyPlan.create).not.toHaveBeenCalled();

    await service.apply(student, { planPreviewRef: 'preview-ref' });
    const createData = transaction.studyPlan.create.mock.calls[0][0].data;
    expect(createData.id).toMatch(/^41000000-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
    expect(createData.tasks.create[0].id).toMatch(/^61000000-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
    expect(createData.tasks.create[0].title).toBe(syntheticPreview.tasks[0].title);
    expect(transaction.temporaryContext.updateMany).toHaveBeenCalledTimes(1);
  });

  it('rejects an edited task title in a synthetic preview without persisting a plan', async () => {
    const { transaction, prisma } = createTransaction({ preview: syntheticPreview, dacnSyntheticScope: 'CP-002-DACN-SYNTHETIC' });
    const service = new StudyPlanApplyService(prisma as never, { isDacnDatabase: () => true } as never);

    await expect(service.apply(student, {
      planPreviewRef: 'preview-ref',
      taskEdits: [{ previewTaskId: 'preview-task', title: 'Databases Fundamentals' }],
    })).rejects.toMatchObject({ response: { code: 'CONTEXT_INVALID_OR_EXPIRED' } });

    expect(transaction.studyPlan.update).not.toHaveBeenCalled();
    expect(transaction.studyPlan.create).not.toHaveBeenCalled();
    expect(transaction.temporaryContext.updateMany).not.toHaveBeenCalled();
  });
});
