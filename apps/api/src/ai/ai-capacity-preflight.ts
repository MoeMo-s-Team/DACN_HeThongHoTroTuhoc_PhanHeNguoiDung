import { HttpException, HttpStatus } from '@nestjs/common';
import { AiTaskKey } from './ai-task.registry';

const demoStudentTasks: readonly AiTaskKey[] = [
  'STUDENT_LEARNING_ANALYSIS',
  'STUDENT_STUDY_PLAN_GENERATION',
  'STUDENT_STUDY_PLAN_ADJUSTMENT',
];

export function assertAiCapacityProfileAvailable(task: AiTaskKey, nodeEnv: unknown, demoFlag: unknown, runtimeAvailable: boolean): void {
  if (nodeEnv === 'development' && demoFlag === 'true' && runtimeAvailable && demoStudentTasks.includes(task)) return;
  throw new HttpException({
    code: 'AI_RUNTIME_FAILURE',
    message: 'AI tạm thời chưa thể xử lý yêu cầu. Vui lòng thử lại sau.',
    details: null,
  }, HttpStatus.BAD_GATEWAY);
}
