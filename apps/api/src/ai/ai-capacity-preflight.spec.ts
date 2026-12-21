import { HttpException } from '@nestjs/common';
import { assertAiCapacityProfileAvailable, isDacnDevelopmentEnabled } from './ai-capacity-preflight';

const dacnConfig = {
  nodeEnv: 'development',
  demoFlag: 'false',
  dacnDevFlag: 'true',
  phase1Flag: 'false',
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
    'STUDENT_LEARNING_ANALYSIS', 'STUDENT_STUDY_PLAN_GENERATION', 'STUDENT_STUDY_PLAN_ADJUSTMENT',
  ] as const)('allows Phase 1 %s only until the approved cutoff', (task) => {
    const phase1 = { ...dacnConfig, dacnDevFlag: 'false', phase1Flag: 'true', now: new Date('2027-01-31T16:59:59.999Z') };
    expect(() => assertAiCapacityProfileAvailable(task, phase1)).not.toThrow();
    expect(() => assertAiCapacityProfileAvailable(task, { ...phase1, now: new Date('2027-01-31T17:00:00.000Z') })).toThrow();
  });

  it.each([
    { phase1Flag: 'false' }, { nodeEnv: 'production' }, { databaseName: 'other' },
    { runtimeAvailable: false }, { task: 'TEACHER_CLASS_ANALYSIS' },
  ])('keeps Phase 1 fail-closed outside its scope: %j', (overrides) => {
    const { task = 'STUDENT_LEARNING_ANALYSIS', ...config } = overrides as { task?: string } & Partial<typeof dacnConfig>;
    expect(() => assertAiCapacityProfileAvailable(task as never, {
      ...dacnConfig, dacnDevFlag: 'false', phase1Flag: 'true', ...config,
    })).toThrow();
  });

  it('allows Admin feedback tasks only with the explicit development override on dacn', () => {
    const adminDev = { ...dacnConfig, dacnDevFlag: 'false', adminDevFlag: 'true' };
    expect(() => assertAiCapacityProfileAvailable('ADMIN_FEEDBACK_GROUPING_STAGE1', adminDev)).not.toThrow();
    expect(() => assertAiCapacityProfileAvailable('ADMIN_FEEDBACK_SUMMARY_STAGE2', adminDev)).not.toThrow();
    expect(() => assertAiCapacityProfileAvailable('ADMIN_FEEDBACK_GROUPING_STAGE1', { ...adminDev, nodeEnv: 'production' })).toThrow(HttpException);
    expect(() => assertAiCapacityProfileAvailable('ADMIN_FEEDBACK_GROUPING_STAGE1', { ...adminDev, databaseName: 'dacn_test' })).toThrow(HttpException);
    expect(() => assertAiCapacityProfileAvailable('ADMIN_FEEDBACK_GROUPING_STAGE1', { ...adminDev, runtimeAvailable: false })).toThrow(HttpException);
    expect(() => assertAiCapacityProfileAvailable('ADMIN_FEEDBACK_GROUPING_STAGE1', { ...adminDev, adminDevFlag: 'false' })).toThrow(HttpException);
  });

  it('allows teacher analysis only with its explicit development override on dacn', () => {
    const teacherDev = { ...dacnConfig, dacnDevFlag: 'false', teacherDevFlag: 'true' };
    expect(() => assertAiCapacityProfileAvailable('TEACHER_CLASS_ANALYSIS', teacherDev)).not.toThrow();
    expect(() => assertAiCapacityProfileAvailable('TEACHER_CLASS_ANALYSIS', { ...teacherDev, nodeEnv: 'production' })).toThrow(HttpException);
    expect(() => assertAiCapacityProfileAvailable('TEACHER_CLASS_ANALYSIS', { ...teacherDev, databaseName: 'dacn_test' })).toThrow(HttpException);
    expect(() => assertAiCapacityProfileAvailable('TEACHER_CLASS_ANALYSIS', { ...teacherDev, runtimeAvailable: false })).toThrow(HttpException);
    expect(() => assertAiCapacityProfileAvailable('TEACHER_CLASS_ANALYSIS', { ...teacherDev, teacherDevFlag: 'false' })).toThrow(HttpException);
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
