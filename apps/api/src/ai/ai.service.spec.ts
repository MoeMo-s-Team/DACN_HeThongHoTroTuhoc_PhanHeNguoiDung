import { AuthUser } from '../auth/auth.service';
import { AiService } from './ai.service';

const student: AuthUser = {
  id: '10000000-0000-4000-8000-000000000001',
  fullName: 'Student One',
  email: 'student.one@example.test',
  role: 'STUDENT',
  status: 'ACTIVE',
};
const dacnConfig = {
  nodeEnv: 'development', demoFlag: 'false', dacnDevFlag: 'true', databaseName: 'dacn', runtimeAvailable: true,
};

describe('AiService', () => {
  const teacher: AuthUser = { ...student, role: 'TEACHER' };

  it.each(['false', 'true'])('dispatches active Teacher once with Student Phase 1=%s', async (phase1Flag) => {
    const gateway = { infer: jest.fn().mockResolvedValue({ candidate: true }) };
    const requestLog = { runAttempt: jest.fn(({ dispatch }: { dispatch: () => Promise<unknown> }) => dispatch()) };
    const scope = { isAllowed: jest.fn().mockResolvedValue(false) };
    const service = new AiService(gateway as never, requestLog as never, {
      ...dacnConfig, dacnDevFlag: 'false', teacherDevFlag: 'true', phase1Flag,
    } as never, scope as never);
    const input = { taskContractVersion: 'structured-evidence-v1', evidenceCatalog: [] };
    await expect(service.infer(teacher, 'TEACHER_CLASS_ANALYSIS', input)).resolves.toEqual({ candidate: true });
    expect(scope.isAllowed).not.toHaveBeenCalled();
    expect(requestLog.runAttempt).toHaveBeenCalledTimes(1);
    expect(requestLog.runAttempt).toHaveBeenCalledWith(expect.objectContaining({
      userId: teacher.id, feature: 'TEACHER_CLASS_ANALYSIS', input,
    }));
    expect(gateway.infer).toHaveBeenCalledTimes(1);
    expect(gateway.infer).toHaveBeenCalledWith('TEACHER_CLASS_ANALYSIS', expect.any(String), input);
  });

  it.each([
    { role: 'STUDENT', status: 'ACTIVE' }, { role: 'ADMINISTRATOR', status: 'ACTIVE' },
    { role: 'TEACHER', status: 'DISABLED' },
  ])('rejects unauthorized Teacher dispatch without attempt: %j', async (identity) => {
    const gateway = { infer: jest.fn() };
    const requestLog = { runAttempt: jest.fn() };
    const scope = { isAllowed: jest.fn() };
    const service = new AiService(gateway as never, requestLog as never, {
      ...dacnConfig, teacherDevFlag: 'true',
    } as never, scope as never);
    await expect(service.infer({ ...teacher, ...identity } as AuthUser, 'TEACHER_CLASS_ANALYSIS', {}))
      .rejects.toMatchObject({ response: { code: 'AI_RUNTIME_FAILURE' } });
    expect(scope.isAllowed).not.toHaveBeenCalled();
    expect(requestLog.runAttempt).not.toHaveBeenCalled();
    expect(gateway.infer).not.toHaveBeenCalled();
  });

  it('rejects Teacher with flag unset before dispatch or attempt logging', async () => {
    const gateway = { infer: jest.fn() };
    const requestLog = { runAttempt: jest.fn() };
    const service = new AiService(gateway as never, requestLog as never, dacnConfig,
      { isAllowed: jest.fn() } as never);
    await expect(service.infer(teacher, 'TEACHER_CLASS_ANALYSIS', {}))
      .rejects.toMatchObject({ response: { code: 'AI_RUNTIME_FAILURE' } });
    expect(requestLog.runAttempt).not.toHaveBeenCalled();
    expect(gateway.infer).not.toHaveBeenCalled();
  });

  it('fails before network dispatch or AIRequestLog creation when no profile is released', async () => {
    const gateway = { infer: jest.fn() };
    const requestLog = { runAttempt: jest.fn() };
    const scope = { isAllowed: jest.fn() };
    const service = new AiService(gateway as never, requestLog as never, {
      ...dacnConfig, nodeEnv: 'production',
    }, scope as never);

    await expect(service.infer(student, 'STUDENT_STUDY_PLAN_GENERATION', {})).rejects.toMatchObject({
      response: { code: 'AI_RUNTIME_FAILURE' },
    });
    expect(gateway.infer).not.toHaveBeenCalled();
    expect(requestLog.runAttempt).not.toHaveBeenCalled();
    expect(scope.isAllowed).not.toHaveBeenCalled();
  });

  it('keeps failing before request logging when the runtime is unavailable', async () => {
    const gateway = { infer: jest.fn() };
    const requestLog = { runAttempt: jest.fn() };
    const scope = { isAllowed: jest.fn() };
    const service = new AiService(gateway as never, requestLog as never, {
      ...dacnConfig, runtimeAvailable: false,
    }, scope as never);

    await expect(service.infer(student, 'STUDENT_LEARNING_ANALYSIS', {})).rejects.toMatchObject({
      response: { code: 'AI_RUNTIME_FAILURE' },
    });
    expect(gateway.infer).not.toHaveBeenCalled();
    expect(requestLog.runAttempt).not.toHaveBeenCalled();
    expect(scope.isAllowed).not.toHaveBeenCalled();
  });

  it('rejects non-synthetic input before dispatch and attempt logging', async () => {
    const gateway = { infer: jest.fn() };
    const requestLog = { runAttempt: jest.fn() };
    const scope = { isAllowed: jest.fn().mockResolvedValue(false) };
    const service = new AiService(gateway as never, requestLog as never, dacnConfig, scope as never);

    await expect(service.infer(student, 'STUDENT_LEARNING_ANALYSIS', { goal: 'personal data' })).rejects.toMatchObject({
      response: { code: 'AI_RUNTIME_FAILURE' },
    });
    expect(scope.isAllowed).toHaveBeenCalledWith(student, 'STUDENT_LEARNING_ANALYSIS', { goal: 'personal data' });
    expect(gateway.infer).not.toHaveBeenCalled();
    expect(requestLog.runAttempt).not.toHaveBeenCalled();
  });

  it.each([
    'STUDENT_LEARNING_ANALYSIS',
    'STUDENT_STUDY_PLAN_GENERATION',
    'STUDENT_STUDY_PLAN_ADJUSTMENT',
  ] as const)('dispatches %s through request logging only after synthetic scope validation', async (task) => {
    const gateway = { infer: jest.fn().mockResolvedValue({ ok: true }) };
    const requestLog = { runAttempt: jest.fn(({ dispatch }: { dispatch: () => Promise<unknown> }) => dispatch()) };
    const scope = { isAllowed: jest.fn().mockResolvedValue(true) };
    const service = new AiService(gateway as never, requestLog as never, dacnConfig, scope as never);

    await expect(service.infer(student, task, { safe: true })).resolves.toEqual({ ok: true });
    expect(scope.isAllowed).toHaveBeenCalledTimes(1);
    expect(requestLog.runAttempt).toHaveBeenCalledTimes(1);
    expect(gateway.infer).toHaveBeenCalledWith(task, expect.any(String), { safe: true });
  });

  it('does not apply dacn row checks to the exact isolated demo database', async () => {
    const gateway = { infer: jest.fn().mockResolvedValue({ ok: true }) };
    const requestLog = { runAttempt: jest.fn(({ dispatch }: { dispatch: () => Promise<unknown> }) => dispatch()) };
    const scope = { isAllowed: jest.fn() };
    const service = new AiService(gateway as never, requestLog as never, {
      ...dacnConfig, databaseName: 'dacn_student_ai_demo_20261210', dacnDevFlag: 'false', demoFlag: 'true',
    }, scope as never);

    await expect(service.infer(student, 'STUDENT_LEARNING_ANALYSIS', {})).resolves.toEqual({ ok: true });
    expect(scope.isAllowed).not.toHaveBeenCalled();
  });

  it('dispatches an active non-fixture Student in Phase 1 without synthetic row checks', async () => {
    const gateway = { infer: jest.fn().mockResolvedValue({ ok: true }) };
    const requestLog = { runAttempt: jest.fn(({ dispatch }: { dispatch: () => Promise<unknown> }) => dispatch()) };
    const scope = { isAllowed: jest.fn() };
    const service = new AiService(gateway as never, requestLog as never, {
      ...dacnConfig, dacnDevFlag: 'false', phase1Flag: 'true',
    }, scope as never);
    const personal = { ...student, id: 'different-student', email: 'different@example.test' };
    const input = { goal: 'Mục tiêu riêng', availableMinutesPerWeek: 375, targetDeadline: '2027-01-30T12:00:00.000Z',
      assessments: [{ topicId: 'non-seed-topic' }], topics: [{ topicId: 'non-seed-topic' }] };
    await expect(service.infer(personal, 'STUDENT_STUDY_PLAN_GENERATION', input)).resolves.toEqual({ ok: true });
    expect(gateway.infer).toHaveBeenCalledWith('STUDENT_STUDY_PLAN_GENERATION', expect.any(String), input);
    expect(scope.isAllowed).not.toHaveBeenCalled();
    expect(requestLog.runAttempt).toHaveBeenCalledTimes(1);
  });

  it('rejects an inactive Student before dispatch in Phase 1', async () => {
    const gateway = { infer: jest.fn() };
    const requestLog = { runAttempt: jest.fn() };
    const service = new AiService(gateway as never, requestLog as never, {
      ...dacnConfig, dacnDevFlag: 'false', phase1Flag: 'true',
    }, { isAllowed: jest.fn() } as never);
    await expect(service.infer({ ...student, status: 'INACTIVE' } as unknown as AuthUser, 'STUDENT_LEARNING_ANALYSIS', {}))
      .rejects.toMatchObject({ response: { code: 'AI_RUNTIME_FAILURE' } });
    expect(requestLog.runAttempt).not.toHaveBeenCalled();
  });
});
