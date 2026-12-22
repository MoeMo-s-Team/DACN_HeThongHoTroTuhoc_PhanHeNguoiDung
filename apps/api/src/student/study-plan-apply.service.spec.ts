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

  it('lists all plans for the authenticated Student, including archived plans and task statuses', async () => {
    const activePlan = {
      id: 'active-plan', title: 'Kế hoạch hiện tại', goal: 'Học cấu trúc dữ liệu', availableMinutesPerWeek: 300,
      startDate: new Date('2098-01-01T00:00:00.000Z'), endDate: new Date('2098-12-01T00:00:00.000Z'),
      status: 'ACTIVE', createdAt: new Date('2098-01-01T00:00:00.000Z'), tasks: [{
        id: 'task-1', topic: { id: 'topic-1', name: 'Cây' }, lesson: null, title: 'Ôn cây', goal: 'Hiểu cây',
        expectedMinutes: 60, dueDate: new Date('2098-11-01T00:00:00.000Z'), priority: 'HIGH', status: 'TODO', completedAt: null,
      }],
    };
    const archivedPlan = {
      ...activePlan, id: 'archived-plan', title: 'Kế hoạch cũ', status: 'ARCHIVED', tasks: [],
    };
    const studyPlan = { findMany: jest.fn().mockResolvedValue([activePlan, archivedPlan]) };
    const service = new StudyPlanApplyService({ studyPlan } as never, { isDacnDatabase: () => false } as never);

    const result = await service.list(student);

    expect(studyPlan.findMany).toHaveBeenCalledWith({
      where: { studentId: student.id },
      orderBy: { createdAt: 'desc' },
      include: { tasks: {
        include: { topic: { select: { id: true, name: true } }, lesson: { select: { id: true, title: true } } },
        orderBy: { dueDate: 'asc' },
      } },
    });
    expect(result.items.map(({ id, status }) => ({ id, status }))).toEqual([
      { id: 'active-plan', status: 'ACTIVE' }, { id: 'archived-plan', status: 'ARCHIVED' },
    ]);
    expect(result.items[0].tasks[0]).toMatchObject({
      id: 'task-1', topic: { id: 'topic-1', name: 'Cây' }, title: 'Ôn cây', expectedMinutes: 60, status: 'TODO',
    });
  });

  it('does not list study plans for a non-Student user', async () => {
    const studyPlan = { findMany: jest.fn() };
    const service = new StudyPlanApplyService({ studyPlan } as never, { isDacnDatabase: () => false } as never);

    await expect(service.list({ ...student, role: 'TEACHER' })).rejects.toMatchObject({
      response: { code: 'FORBIDDEN_RESOURCE' },
    });
    expect(studyPlan.findMany).not.toHaveBeenCalled();
  });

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
      lesson: { findMany: jest.fn().mockResolvedValue([]) },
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

  it('rejects an already-issued fractional-minute preview before replacing the current plan', async () => {
    const { transaction, prisma } = createTransaction({
      preview: { ...syntheticPreview, availableMinutesPerWeek: 79.998 },
      dacnPhase1Scope: 'PHASE1-DACN-2027',
    }, [{ id: 'current-plan' }]);
    const service = new StudyPlanApplyService(prisma as never, {
      isDacnDatabase: () => true, isDacnPhase1Enabled: () => true,
    } as never);

    await expect(service.apply(student, { planPreviewRef: 'preview-ref' })).rejects.toMatchObject({
      response: { code: 'CONTEXT_INVALID_OR_EXPIRED' },
    });
    expect(transaction.studyPlan.findFirst).not.toHaveBeenCalled();
    expect(transaction.studyPlan.update).not.toHaveBeenCalled();
    expect(transaction.studyPlan.create).not.toHaveBeenCalled();
    expect(transaction.temporaryContext.updateMany).not.toHaveBeenCalled();
  });

  it('keeps the existing non-Phase-1 Apply path for an unmarked fractional preview', async () => {
    const { transaction, prisma } = createTransaction({
      preview: { ...syntheticPreview, availableMinutesPerWeek: 79.998 },
    });
    const service = new StudyPlanApplyService(prisma as never, { isDacnDatabase: () => false, isDacnPhase1Enabled: () => false } as never);

    await service.apply(student, { planPreviewRef: 'preview-ref' });

    expect(transaction.studyPlan.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ availableMinutesPerWeek: 79.998 }),
    }));
  });

  it('replays a consumed preview unchanged without creating a second plan', async () => {
    const { transaction, prisma } = createTransaction({ preview: syntheticPreview });
    const service = new StudyPlanApplyService(prisma as never, { isDacnDatabase: () => false } as never);
    const request = { planPreviewRef: 'preview-ref', taskEdits: [{ previewTaskId: 'preview-task', goal: '  Review graph traversal  ' }] };
    const original = await service.apply(student, request as never);
    const consumed = transaction.temporaryContext.updateMany.mock.calls[0][0].data;
    transaction.temporaryContext.findUnique.mockResolvedValue({
      id: 'context-1', opaqueRef: 'preview-ref', ownerUserId: student.id, resourceKey: student.id,
      contextType: 'STUDY_PLAN_PREVIEW', status: 'CONSUMED', payload: { preview: syntheticPreview },
      expiresAt: new Date('2098-01-01T00:00:00.000Z'), requestFingerprint: consumed.requestFingerprint,
      replayResult: consumed.replayResult,
    });

    const replay = await service.apply(student, request as never);
    expect(replay).toMatchObject({ ...original, replayed: true });
    expect(transaction.studyPlan.create.mock.calls[0][0].data.tasks.create[0].goal).toBe('Review graph traversal');
    await expect(service.apply(student, {
      planPreviewRef: 'preview-ref', taskEdits: [{ previewTaskId: 'preview-task', goal: 'Different goal' }],
    } as never)).rejects.toMatchObject({ response: { code: 'CONTEXT_ALREADY_CONSUMED' } });
    expect(transaction.studyPlan.create).toHaveBeenCalledTimes(1);
  });

  it('persists a trimmed task goal edit', async () => {
    const { transaction, prisma } = createTransaction({ preview: syntheticPreview });
    const service = new StudyPlanApplyService(prisma as never, { isDacnDatabase: () => false } as never);

    await service.apply(student, {
      planPreviewRef: 'preview-ref', taskEdits: [{ previewTaskId: 'preview-task', goal: '  Explore graph traversal  ' }],
    } as never);

    expect(transaction.studyPlan.create.mock.calls[0][0].data.tasks.create[0].goal).toBe('Explore graph traversal');
  });

  it('rejects a Phase 1 preview after its server-side opt-in is disabled', async () => {
    const { transaction, prisma } = createTransaction({ preview: syntheticPreview, dacnPhase1Scope: 'PHASE1-DACN-2027' });
    const service = new StudyPlanApplyService(prisma as never, {
      isDacnDatabase: () => true, isDacnPhase1Enabled: () => false,
    } as never);
    await expect(service.apply(student, { planPreviewRef: 'preview-ref' }))
      .rejects.toMatchObject({ response: { code: 'CONTEXT_INVALID_OR_EXPIRED' } });
    expect(transaction.studyPlan.create).not.toHaveBeenCalled();
  });

  it('rejects a consumed Phase 1 preview outside the exact mode before replay', async () => {
    const { transaction, prisma } = createTransaction({ preview: syntheticPreview, dacnPhase1Scope: 'PHASE1-DACN-2027' });
    transaction.temporaryContext.findUnique.mockResolvedValue({
      id: 'context-1', opaqueRef: 'preview-ref', ownerUserId: student.id, resourceKey: student.id,
      contextType: 'STUDY_PLAN_PREVIEW', status: 'CONSUMED', payload: { preview: syntheticPreview, dacnPhase1Scope: 'PHASE1-DACN-2027' },
      expiresAt: new Date('2098-01-01T00:00:00.000Z'), requestFingerprint: 'fingerprint', replayResult: { replayed: false },
    });
    const ai = { isDacnDatabase: () => false, isDacnPhase1Enabled: jest.fn(() => false) };
    const service = new StudyPlanApplyService(prisma as never, ai as never);

    await expect(service.apply(student, { planPreviewRef: 'preview-ref' })).rejects.toMatchObject({
      response: { code: 'CONTEXT_INVALID_OR_EXPIRED' },
    });
    expect(ai.isDacnPhase1Enabled).toHaveBeenCalled();
    expect(transaction.studyPlan.create).not.toHaveBeenCalled();
    expect(transaction.temporaryContext.updateMany).not.toHaveBeenCalled();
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

  it('rejects an edited task goal in a synthetic preview without persisting a plan', async () => {
    const { transaction, prisma } = createTransaction({ preview: syntheticPreview, dacnSyntheticScope: 'CP-002-DACN-SYNTHETIC' });
    const service = new StudyPlanApplyService(prisma as never, { isDacnDatabase: () => true } as never);

    await expect(service.apply(student, {
      planPreviewRef: 'preview-ref', taskEdits: [{ previewTaskId: 'preview-task', goal: 'New goal' }],
    } as never)).rejects.toMatchObject({ response: { code: 'CONTEXT_INVALID_OR_EXPIRED' } });

    expect(transaction.studyPlan.update).not.toHaveBeenCalled();
    expect(transaction.studyPlan.create).not.toHaveBeenCalled();
    expect(transaction.temporaryContext.updateMany).not.toHaveBeenCalled();
  });
});
