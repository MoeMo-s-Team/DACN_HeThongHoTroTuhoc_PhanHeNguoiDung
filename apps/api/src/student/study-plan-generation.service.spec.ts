import { AuthUser } from '../auth/auth.service';
import { BadRequestException } from '@nestjs/common';
import { StudyContextService } from './study-context.service';
import { StudyPlanGenerationService } from './study-plan-generation.service';

describe('StudyPlanGenerationService', () => {
  const student: AuthUser = { id: 'student-1', fullName: 'Student', email: 's@example.test', role: 'STUDENT', status: 'ACTIVE' };
  const request = { goal: 'Learn trees', availableHoursPerWeek: 5, targetDeadline: '2099-01-01T00:00:00.000Z' };
  const assessments = { items: [{ topic: { id: 'topic-1', name: 'Trees' }, score: 58, classification: 'PRIORITY' as const, evaluatedAt: new Date() }] };

  it('rejects missing assessments before inference or temporary context creation', async () => {
    const prisma = { topic: { findMany: jest.fn().mockResolvedValue([{ id: 'topic-1', name: 'Trees' }]) }, temporaryContext: { create: jest.fn() } };
    const dashboard = { getAssessmentResults: jest.fn().mockResolvedValue({ items: [] }) };
    const ai = { infer: jest.fn(), isDacnPhase1Enabled: () => false, isDacnDevelopmentScopeEnabled: () => false, dacnDevelopmentScopeExpiresAt: () => new Date('2026-12-18T00:00:00+07:00') };
    const service = new StudyPlanGenerationService(prisma as never, dashboard as never, new StudyContextService(), ai as never);

    await expect(service.generate(student, request)).rejects.toMatchObject({
      response: { code: 'INSUFFICIENT_DATA' },
    });
    expect(ai.infer).not.toHaveBeenCalled();
    expect(prisma.temporaryContext.create).not.toHaveBeenCalled();
  });

  it('stores only a validated server-owned preview context and returns its opaque reference', async () => {
    const prisma = {
      topic: { findMany: jest.fn().mockResolvedValue([{ id: 'topic-1', name: 'Trees' }]) },
      temporaryContext: { create: jest.fn().mockImplementation(async ({ data }) => ({ opaqueRef: data.opaqueRef })) },
    };
    const dashboard = { getAssessmentResults: jest.fn().mockResolvedValue(assessments) };
    const ai = { infer: jest.fn().mockResolvedValue({ planTitle: 'Tree plan', tasks: [{ title: 'Read trees', topicId: 'topic-1', goal: 'Understand trees', expectedMinutes: 60, dueDate: '2098-12-01T00:00:00.000Z', priority: 'HIGH', reason: null }],
    }), isDacnPhase1Enabled: () => false, dacnPhase1ExpiresAt: () => new Date('2027-02-01T00:00:00+07:00'), isDacnDevelopmentScopeEnabled: () => false, dacnDevelopmentScopeExpiresAt: () => new Date('2026-12-18T00:00:00+07:00') };
    const service = new StudyPlanGenerationService(prisma as never, dashboard as never, new StudyContextService(), ai as never);

    const result = await service.generate(student, request);

    expect(ai.infer).toHaveBeenCalledWith(student, 'STUDENT_STUDY_PLAN_GENERATION', expect.objectContaining({
      goal: 'Learn trees', assessments: [{ topicId: 'topic-1', topicName: 'Trees', score: 58, classification: 'PRIORITY' }],
    }));
    expect(prisma.temporaryContext.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({
      contextType: 'STUDY_PLAN_PREVIEW', ownerUserId: student.id, resourceKey: student.id,
    }) }));
    expect(result.preview.tasks[0].topic).toEqual({ id: 'topic-1', name: 'Trees' });
    expect(result.planPreviewRef).toBeTruthy();
  });

  it('corrects a SQL task assigned to JavaScript before creating the preview', async () => {
    const topics = [
      { id: 'db', name: 'Databases', lessons: [{ title: 'SELECT and WHERE', description: 'SQL query examples' }] },
      { id: 'js', name: 'JavaScript', lessons: [{ title: 'JavaScript functions', description: 'Variables and functions' }] },
    ];
    const prisma = {
      topic: { findMany: jest.fn().mockResolvedValue(topics) },
      temporaryContext: { create: jest.fn().mockImplementation(async ({ data }) => ({ opaqueRef: data.opaqueRef })) },
    };
    const dashboard = { getAssessmentResults: jest.fn().mockResolvedValue(assessments) };
    const ai = { infer: jest.fn().mockResolvedValue({ planTitle: 'SQL plan', tasks: [{
      title: 'Truy vấn SQL cơ bản', topicId: 'js', goal: 'Thực hành SELECT và WHERE', expectedMinutes: 60,
      dueDate: '2098-12-01T00:00:00.000Z', priority: 'HIGH', reason: null,
    }] }), isDacnPhase1Enabled: () => false, isDacnDevelopmentScopeEnabled: () => false,
    dacnDevelopmentScopeExpiresAt: () => new Date('2026-12-18T00:00:00+07:00'), dacnPhase1ExpiresAt: () => new Date('2027-01-01T00:00:00+07:00') };
    const service = new StudyPlanGenerationService(prisma as never, dashboard as never, new StudyContextService(), ai as never);

    const result = await service.generate(student, request);

    expect(result.preview.tasks[0].topic).toEqual({ id: 'db', name: 'Databases' });
    expect(prisma.temporaryContext.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({
      payload: expect.objectContaining({ preview: expect.objectContaining({ tasks: [expect.objectContaining({ topic: { id: 'db', name: 'Databases' } })] }) }),
    }) }));
  });

  it('does not persist a preview when inference times out', async () => {
    const prisma = {
      topic: { findMany: jest.fn().mockResolvedValue([{ id: 'topic-1', name: 'Trees', lessons: [] }]) },
      temporaryContext: { create: jest.fn() },
    };
    const dashboard = { getAssessmentResults: jest.fn().mockResolvedValue(assessments) };
    const ai = { infer: jest.fn().mockRejectedValue(new Error('AI_TIMEOUT')), isDacnPhase1Enabled: () => false,
      isDacnDevelopmentScopeEnabled: () => false, dacnDevelopmentScopeExpiresAt: () => new Date('2027-01-01'),
      dacnPhase1ExpiresAt: () => new Date('2027-01-01') };
    const service = new StudyPlanGenerationService(prisma as never, dashboard as never, new StudyContextService(), ai as never);

    await expect(service.generate(student, request)).rejects.toThrow('AI_TIMEOUT');
    expect(prisma.temporaryContext.create).not.toHaveBeenCalled();
  });

  it('rejects ambiguous or unsupported task Topics without persisting a preview', async () => {
    const topic = { id: 'databases', name: 'Databases', lessons: [{ title: 'SQL SELECT', description: 'SQL querying' }] };
    const similarlyNamed = { id: 'database', name: 'Database', lessons: [{ title: 'SQL SELECT', description: 'SQL querying' }] };
    const prisma = { topic: { findMany: jest.fn().mockResolvedValue([topic, similarlyNamed]) }, temporaryContext: { create: jest.fn() } };
    const dashboard = { getAssessmentResults: jest.fn().mockResolvedValue(assessments) };
    const ai = { infer: jest.fn().mockResolvedValue({ planTitle: 'SQL plan', tasks: [{ title: 'SQL SELECT', topicId: 'databases', goal: 'Query SQL data', expectedMinutes: 60,
      dueDate: '2098-12-01T00:00:00.000Z', priority: 'HIGH', reason: null }] }), isDacnPhase1Enabled: () => false,
      isDacnDevelopmentScopeEnabled: () => false, dacnDevelopmentScopeExpiresAt: () => new Date('2027-01-01'), dacnPhase1ExpiresAt: () => new Date('2027-01-01') };
    const service = new StudyPlanGenerationService(prisma as never, dashboard as never, new StudyContextService(), ai as never);

    await expect(service.generate(student, request)).rejects.toMatchObject({ response: { code: 'AI_INVALID_STRUCTURE' } });
    expect(prisma.temporaryContext.create).not.toHaveBeenCalled();
  });

  it('marks free-text preview edits unavailable for the approved dacn development scope', async () => {
    const prisma = {
      topic: { findMany: jest.fn().mockResolvedValue([{ id: 'topic-1', name: 'Trees' }]) },
      temporaryContext: { create: jest.fn().mockImplementation(async ({ data }) => ({ opaqueRef: data.opaqueRef })) },
    };
    const dashboard = { getAssessmentResults: jest.fn().mockResolvedValue(assessments) };
    const ai = { infer: jest.fn().mockResolvedValue({ planTitle: 'Tree plan', tasks: [{ title: 'Read trees', topicId: 'topic-1', goal: 'Understand trees', expectedMinutes: 60, dueDate: '2098-12-01T00:00:00.000Z', priority: 'HIGH', reason: null }] }),
      isDacnPhase1Enabled: () => false, dacnPhase1ExpiresAt: () => new Date('2027-02-01T00:00:00+07:00'), isDacnDevelopmentScopeEnabled: () => true, dacnDevelopmentScopeExpiresAt: () => new Date('2099-01-01T00:00:00.000Z') };
    const service = new StudyPlanGenerationService(prisma as never, dashboard as never, new StudyContextService(), ai as never);

    const result = await service.generate(student, request);

    expect((result as typeof result & { textEditsAllowed?: boolean }).textEditsAllowed).toBe(false);
  });

  it('marks a custom Phase 1 preview as editable and caps its lifetime at the Phase 1 expiry', async () => {
    const prisma = {
      topic: { findMany: jest.fn().mockResolvedValue([{ id: 'topic-1', name: 'Trees' }]) },
      temporaryContext: { create: jest.fn().mockResolvedValue({}) },
    };
    const dashboard = { getAssessmentResults: jest.fn().mockResolvedValue(assessments) };
    const ai = { infer: jest.fn().mockResolvedValue({ planTitle: 'Tree plan', tasks: [{ title: 'Read trees', topicId: 'topic-1', goal: 'Understand trees', expectedMinutes: 60, dueDate: '2098-12-01T00:00:00.000Z', priority: 'HIGH', reason: null }] }),
      isDacnPhase1Enabled: () => true, dacnPhase1ExpiresAt: () => new Date('2099-01-01T00:00:00.000Z'),
      isDacnDevelopmentScopeEnabled: () => true, dacnDevelopmentScopeExpiresAt: () => new Date('2026-12-18T00:00:00+07:00') };
    const service = new StudyPlanGenerationService(prisma as never, dashboard as never, new StudyContextService(), ai as never);

    const result = await service.generate(student, { ...request, goal: 'Mục tiêu riêng', availableHoursPerWeek: 4.5 });
    expect(result.textEditsAllowed).toBe(true);
    expect(prisma.temporaryContext.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({
      payload: expect.objectContaining({ dacnPhase1Scope: 'PHASE1-DACN-2027' }),
    }) }));
  });

  it('preserves the contract conversion for fractional weekly hours outside Phase 1', async () => {
    const prisma = {
      topic: { findMany: jest.fn().mockResolvedValue([{ id: 'topic-1', name: 'Trees' }]) },
      temporaryContext: { create: jest.fn().mockImplementation(async ({ data }) => ({ opaqueRef: data.opaqueRef })) },
    };
    const dashboard = { getAssessmentResults: jest.fn().mockResolvedValue(assessments) };
    const ai = { infer: jest.fn().mockResolvedValue({ planTitle: 'Tree plan', tasks: [{ title: 'Read trees', topicId: 'topic-1', goal: 'Understand trees', expectedMinutes: 60, dueDate: '2098-12-01T00:00:00.000Z', priority: 'HIGH', reason: null }],
    }), isDacnPhase1Enabled: () => false, dacnPhase1ExpiresAt: () => new Date('2027-02-01T00:00:00+07:00'), isDacnDevelopmentScopeEnabled: () => false, dacnDevelopmentScopeExpiresAt: () => new Date('2026-12-18T00:00:00+07:00') };
    const service = new StudyPlanGenerationService(prisma as never, dashboard as never, new StudyContextService(), ai as never);

    const result = await service.generate(student, { ...request, availableHoursPerWeek: 1.3333 });

    expect(result.preview.availableMinutesPerWeek).toBe(1.3333 * 60);
    expect(ai.infer).toHaveBeenCalledWith(student, 'STUDENT_STUDY_PLAN_GENERATION', expect.any(Object));
    expect(ai.infer.mock.calls[0][2].availableMinutesPerWeek).toBe(1.3333 * 60);
  });

  it('uses decimal-safe half-up minutes in Phase 1 inference and preview', async () => {
    const prisma = {
      topic: { findMany: jest.fn().mockResolvedValue([{ id: 'topic-1', name: 'Trees' }]) },
      temporaryContext: { create: jest.fn().mockImplementation(async ({ data }) => ({ opaqueRef: data.opaqueRef })) },
    };
    const dashboard = { getAssessmentResults: jest.fn().mockResolvedValue(assessments) };
    const ai = { infer: jest.fn().mockResolvedValue({ planTitle: 'Tree plan', tasks: [{ title: 'Read trees', topicId: 'topic-1', goal: 'Understand trees', expectedMinutes: 60, dueDate: '2098-12-01T00:00:00.000Z', priority: 'HIGH', reason: null }] }),
      isDacnPhase1Enabled: () => true, dacnPhase1ExpiresAt: () => new Date('2027-02-01T00:00:00+07:00'), isDacnDevelopmentScopeEnabled: () => false,
      dacnDevelopmentScopeExpiresAt: () => new Date('2026-12-18T00:00:00+07:00') };
    const service = new StudyPlanGenerationService(prisma as never, dashboard as never, new StudyContextService(), ai as never);

    const result = await service.generate(student, { ...request, availableHoursPerWeek: 1.025 });

    expect(ai.infer.mock.calls[0][2].availableMinutesPerWeek).toBe(62);
    expect(result.preview.availableMinutesPerWeek).toBe(62);
  });

  it.each([0.001, 2_147_483_648 / 60])('rejects out-of-range hours %s before data lookup, inference, or preview creation', async (availableHoursPerWeek) => {
    const prisma = { topic: { findMany: jest.fn() }, temporaryContext: { create: jest.fn() } };
    const dashboard = { getAssessmentResults: jest.fn() };
    const ai = { infer: jest.fn(), isDacnPhase1Enabled: () => true };
    const service = new StudyPlanGenerationService(prisma as never, dashboard as never, new StudyContextService(), ai as never);

    await expect(service.generate(student, { ...request, availableHoursPerWeek })).rejects.toBeInstanceOf(BadRequestException);
    expect(dashboard.getAssessmentResults).not.toHaveBeenCalled();
    expect(prisma.topic.findMany).not.toHaveBeenCalled();
    expect(ai.infer).not.toHaveBeenCalled();
    expect(prisma.temporaryContext.create).not.toHaveBeenCalled();
  });
});
