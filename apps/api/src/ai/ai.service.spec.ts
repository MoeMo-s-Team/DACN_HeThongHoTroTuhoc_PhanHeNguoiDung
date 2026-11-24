import { AuthUser } from '../auth/auth.service';
import { AiService } from './ai.service';

describe('AiService', () => {
  it('fails before network dispatch or AIRequestLog creation when no profile is released', async () => {
    const gateway = { infer: jest.fn() };
    const requestLog = { runAttempt: jest.fn() };
    const service = new AiService(gateway as never, requestLog as never, { nodeEnv: 'production', enabled: 'true', runtimeAvailable: true });
    const student: AuthUser = {
      id: 'student-1', fullName: 'Student', email: 'student@example.test', role: 'STUDENT', status: 'ACTIVE',
    };

    await expect(service.infer(student, 'STUDENT_STUDY_PLAN_GENERATION', {})).rejects.toMatchObject({
      response: { code: 'AI_RUNTIME_FAILURE' },
    });
    expect(gateway.infer).not.toHaveBeenCalled();
    expect(requestLog.runAttempt).not.toHaveBeenCalled();
  });

  it('keeps failing before request logging when demo is enabled but runtime config is unavailable', async () => {
    const gateway = { infer: jest.fn() };
    const requestLog = { runAttempt: jest.fn() };
    const service = new AiService(gateway as never, requestLog as never, {
      nodeEnv: 'development', enabled: 'true', runtimeAvailable: false,
    });
    const student: AuthUser = {
      id: 'student-1', fullName: 'Student', email: 'student@example.test', role: 'STUDENT', status: 'ACTIVE',
    };

    await expect(service.infer(student, 'STUDENT_LEARNING_ANALYSIS', {})).rejects.toMatchObject({
      response: { code: 'AI_RUNTIME_FAILURE' },
    });
    expect(gateway.infer).not.toHaveBeenCalled();
    expect(requestLog.runAttempt).not.toHaveBeenCalled();
  });

  it.each([
    'STUDENT_LEARNING_ANALYSIS',
    'STUDENT_STUDY_PLAN_GENERATION',
    'STUDENT_STUDY_PLAN_ADJUSTMENT',
  ] as const)('dispatches %s through request logging when the development demo is enabled', async (task) => {
    const gateway = { infer: jest.fn().mockResolvedValue({ ok: true }) };
    const requestLog = { runAttempt: jest.fn(({ dispatch }: { dispatch: () => Promise<unknown> }) => dispatch()) };
    const service = new AiService(gateway as never, requestLog as never, { nodeEnv: 'development', enabled: 'true', runtimeAvailable: true });
    const student: AuthUser = {
      id: 'student-1', fullName: 'Student', email: 'student@example.test', role: 'STUDENT', status: 'ACTIVE',
    };

    await expect(service.infer(student, task, {})).resolves.toEqual({ ok: true });
    expect(requestLog.runAttempt).toHaveBeenCalledTimes(1);
    expect(gateway.infer).toHaveBeenCalledWith(task, expect.any(String), {});
  });
});
