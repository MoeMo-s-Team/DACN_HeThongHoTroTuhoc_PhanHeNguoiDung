import { HttpException } from '@nestjs/common';
import { assertAiCapacityProfileAvailable, isDacnDevelopmentEnabled } from './ai-capacity-preflight';

const dacnConfig = {
  nodeEnv: 'development',
  demoFlag: 'false',
  dacnDevFlag: 'true',
  databaseName: 'dacn',
  runtimeAvailable: true,
  now: new Date('2026-12-10T12:00:00.000Z'),
};

describe('AI capacity preflight', () => {
  it.each([
    'STUDENT_LEARNING_ANALYSIS',
    'STUDENT_STUDY_PLAN_GENERATION',
    'STUDENT_STUDY_PLAN_ADJUSTMENT',
  ] as const)('allows %s on dacn only inside the approved development window', (task) => {
    expect(() => assertAiCapacityProfileAvailable(task, dacnConfig)).not.toThrow();
    expect(isDacnDevelopmentEnabled(dacnConfig)).toBe(true);
  });

  it('fails closed at the exclusive approved expiration time', () => {
    const expired = { ...dacnConfig, now: new Date('2026-12-17T17:00:00.000Z') };
    expect(() => assertAiCapacityProfileAvailable('STUDENT_LEARNING_ANALYSIS', expired)).toThrow(HttpException);
    expect(isDacnDevelopmentEnabled(expired)).toBe(false);
  });

  it.each([
    ['flag disabled', { dacnDevFlag: 'false' }],
    ['wrong database', { databaseName: 'dacn_test' }],
    ['production', { nodeEnv: 'production' }],
    ['runtime unavailable', { runtimeAvailable: false }],
    ['wrong task', { task: 'TEACHER_CLASS_ANALYSIS' }],
  ])('fails closed for %s', (_label, overrides) => {
    const { task = 'STUDENT_LEARNING_ANALYSIS', ...configOverrides } = overrides as { task?: string } & Partial<typeof dacnConfig>;
    expect(() => assertAiCapacityProfileAvailable(task as never, { ...dacnConfig, ...configOverrides })).toThrow(HttpException);
  });

  it('cannot use the old demo flag to enable dacn', () => {
    expect(() => assertAiCapacityProfileAvailable('STUDENT_LEARNING_ANALYSIS', {
      ...dacnConfig, demoFlag: 'true', dacnDevFlag: 'false',
    })).toThrow(HttpException);
  });

  it('keeps the old demo waiver limited to its exact isolated synthetic database', () => {
    const demo = { ...dacnConfig, databaseName: 'dacn_student_ai_demo_20261210', demoFlag: 'true', dacnDevFlag: 'false' };
    expect(() => assertAiCapacityProfileAvailable('STUDENT_LEARNING_ANALYSIS', demo)).not.toThrow();
    expect(() => assertAiCapacityProfileAvailable('STUDENT_LEARNING_ANALYSIS', { ...demo, databaseName: 'another_db' })).toThrow(HttpException);
  });

  it('rejects before runtime dispatch or AIRequestLog creation when no release path applies', () => {
    const dispatch = jest.fn();
    const createAiRequestLog = jest.fn();

    expect(() => {
      assertAiCapacityProfileAvailable('STUDENT_STUDY_PLAN_GENERATION', {
        ...dacnConfig, dacnDevFlag: 'false',
      });
      dispatch();
      createAiRequestLog();
    }).toThrow(HttpException);

    expect(dispatch).not.toHaveBeenCalled();
    expect(createAiRequestLog).not.toHaveBeenCalled();
  });
});
