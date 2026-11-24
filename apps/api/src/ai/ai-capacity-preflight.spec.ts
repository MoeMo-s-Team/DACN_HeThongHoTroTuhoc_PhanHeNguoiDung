import { HttpException } from '@nestjs/common';
import { assertAiCapacityProfileAvailable } from './ai-capacity-preflight';

describe('AI capacity preflight', () => {
  it('rejects before runtime dispatch or AIRequestLog creation when no profile is released', async () => {
    const dispatch = jest.fn();
    const createAiRequestLog = jest.fn();

    try {
      assertAiCapacityProfileAvailable('STUDENT_STUDY_PLAN_GENERATION', 'production', 'true', true);
      dispatch();
      createAiRequestLog();
      fail('preflight should reject without an approved capacity profile');
    } catch (error) {
      expect(error).toBeInstanceOf(HttpException);
      expect((error as HttpException).getStatus()).toBe(502);
      expect((error as HttpException).getResponse()).toEqual({
        code: 'AI_RUNTIME_FAILURE',
        message: 'AI tạm thời chưa thể xử lý yêu cầu. Vui lòng thử lại sau.',
        details: null,
      });
    }

    expect(dispatch).not.toHaveBeenCalled();
    expect(createAiRequestLog).not.toHaveBeenCalled();
  });

  it.each([
    'STUDENT_LEARNING_ANALYSIS',
    'STUDENT_STUDY_PLAN_GENERATION',
    'STUDENT_STUDY_PLAN_ADJUSTMENT',
  ] as const)('allows %s only with the development demo flag enabled', (task) => {
    expect(() => assertAiCapacityProfileAvailable(task, 'development', 'true', true)).not.toThrow();
  });

  it.each([
    ['disabled flag', 'development', 'false', 'STUDENT_LEARNING_ANALYSIS'],
    ['missing flag', 'development', undefined, 'STUDENT_LEARNING_ANALYSIS'],
    ['production even when enabled', 'production', 'true', 'STUDENT_LEARNING_ANALYSIS'],
    ['other AI task', 'development', 'true', 'TEACHER_CLASS_ANALYSIS'],
  ] as const)('keeps the capacity gate closed for %s', (_case, nodeEnv, demoFlag, task) => {
    expect(() => assertAiCapacityProfileAvailable(task, nodeEnv, demoFlag, true)).toThrow(HttpException);
  });

  it('does not let the waiver bypass missing runtime configuration', () => {
    expect(() => assertAiCapacityProfileAvailable('STUDENT_LEARNING_ANALYSIS', 'development', 'true', false))
      .toThrow(HttpException);
  });
});
