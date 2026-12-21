import { HttpException, HttpStatus } from '@nestjs/common';
import { AiTaskKey } from './ai-task.registry';

export const DACN_DEVELOPMENT_AI_DATABASE = 'dacn';
export const CP002_DEMO_AI_DATABASE = 'dacn_student_ai_demo_20261210';
export const DACN_DEVELOPMENT_AI_EXPIRES_AT = Date.parse('2026-12-18T00:00:00+07:00');
export const DACN_PHASE1_AI_EXPIRES_AT = Date.parse('2027-02-01T00:00:00+07:00');

const studentTasks: readonly AiTaskKey[] = [
  'STUDENT_LEARNING_ANALYSIS',
  'STUDENT_STUDY_PLAN_GENERATION',
  'STUDENT_STUDY_PLAN_ADJUSTMENT',
];
const adminTasks: readonly AiTaskKey[] = ['ADMIN_FEEDBACK_GROUPING_STAGE1', 'ADMIN_FEEDBACK_SUMMARY_STAGE2'];

export type AiCapacityPreflightConfig = {
  nodeEnv: unknown;
  demoFlag: unknown;
  dacnDevFlag: unknown;
  phase1Flag?: unknown;
  teacherDevFlag?: unknown;
  adminDevFlag?: unknown;
  databaseName: string | null;
  runtimeAvailable: boolean;
  now?: Date;
};

export function isDacnDevelopmentEnabled(config: AiCapacityPreflightConfig): boolean {
  return config.nodeEnv === 'development'
    && config.dacnDevFlag === 'true'
    && config.databaseName === DACN_DEVELOPMENT_AI_DATABASE
    && config.runtimeAvailable
    && (config.now?.getTime() ?? Date.now()) < DACN_DEVELOPMENT_AI_EXPIRES_AT;
}

export function isDacnPhase1Enabled(config: AiCapacityPreflightConfig): boolean {
  return config.nodeEnv === 'development'
    && config.phase1Flag === 'true'
    && config.databaseName === DACN_DEVELOPMENT_AI_DATABASE
    && config.runtimeAvailable
    && (config.now?.getTime() ?? Date.now()) < DACN_PHASE1_AI_EXPIRES_AT;
}

export function isTeacherDevelopmentEnabled(config: AiCapacityPreflightConfig): boolean {
  return config.nodeEnv === 'development'
    && config.teacherDevFlag === 'true'
    && config.databaseName === DACN_DEVELOPMENT_AI_DATABASE
    && config.runtimeAvailable;
}

export function isAiAdminDevelopmentEnabled(config: AiCapacityPreflightConfig): boolean {
  return config.nodeEnv === 'development'
    && config.adminDevFlag === 'true'
    && config.databaseName === DACN_DEVELOPMENT_AI_DATABASE
    && config.runtimeAvailable;
}

function runtimeUnavailable(): HttpException {
  return new HttpException({
    code: 'AI_RUNTIME_FAILURE',
    message: 'AI tạm thời chưa thể xử lý yêu cầu. Vui lòng thử lại sau.',
    details: null,
  }, HttpStatus.BAD_GATEWAY);
}

export function assertAiCapacityProfileAvailable(task: AiTaskKey, config: AiCapacityPreflightConfig): void {
  if (adminTasks.includes(task) && isAiAdminDevelopmentEnabled(config)) return;
  if (adminTasks.includes(task)) throw runtimeUnavailable();
  // CP-008 is an independent development exception, not a certified capacity profile.
  if (task === 'TEACHER_CLASS_ANALYSIS' && isTeacherDevelopmentEnabled(config)) return;
  if (!config.runtimeAvailable || config.nodeEnv !== 'development' || !studentTasks.includes(task)) {
    throw runtimeUnavailable();
  }

  if (config.databaseName === DACN_DEVELOPMENT_AI_DATABASE) {
    if (isDacnPhase1Enabled(config) || isDacnDevelopmentEnabled(config)) return;
    throw runtimeUnavailable();
  }

  if (config.databaseName === CP002_DEMO_AI_DATABASE && config.demoFlag === 'true') return;
  throw runtimeUnavailable();
}

export { runtimeUnavailable as createAiRuntimeUnavailableError };
