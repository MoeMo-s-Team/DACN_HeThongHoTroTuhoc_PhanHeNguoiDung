import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { AuthUser } from '../auth/auth.service';
import { MVP_COURSE_ID } from '../common/mvp-course';
import { PrismaService } from '../prisma/prisma.service';
import { AiTaskKey } from './ai-task.registry';

const seededStudentEmails = new Map<string, string>([
  ['10000000-0000-4000-8000-000000000001', 'student.one@example.test'],
  ['10000000-0000-4000-8000-000000000002', 'student.two@example.test'],
  ...Array.from({ length: 8 }, (_, index) => {
    const suffix = String(index + 6).padStart(12, '0');
    const studentNumber = String(index + 3).padStart(2, '0');
    return [`10000000-0000-4000-8000-${suffix}`, `student.${studentNumber}@example.test`] as const;
  }),
]);

const syntheticGoals = new Set([
  'Build core computing knowledge',
  'Review introductory topics',
  'Practice core topics and retain a steady routine',
  'Improve accuracy through regular practice',
  'Complete the planned review of core topics',
  'Review introductory material',
  'Rebuild weak topics and catch up on overdue practice',
  'Complete focused practice in priority topics',
  'Review a plan with no tasks yet',
]);

const seedAssessmentPrefix = '50000000-';
const seedTopicPrefix = '20000000-';
const seedPlanPrefix = '40000000-';
const generatedPlanPrefix = '41000000-';
const seedTaskPrefix = '60000000-';
const generatedTaskPrefix = '61000000-';
const syntheticGenerationDeadline = '2026-12-31T23:59:59.000Z';

type JsonObject = Record<string, unknown>;

function object(value: unknown): value is JsonObject {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isSeedId(value: unknown, prefix: string): value is string {
  return typeof value === 'string'
    && value.startsWith(prefix)
    && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value);
}

export function isSeededActiveStudent(user: AuthUser): boolean {
  return user.role === 'STUDENT'
    && user.status === 'ACTIVE'
    && seededStudentEmails.get(user.id) === user.email;
}

export function isApprovedDacnStudyPlanId(id: unknown): id is string {
  return isSeedId(id, seedPlanPrefix) || isSeedId(id, generatedPlanPrefix);
}

export function isApprovedDacnStudyTaskId(id: unknown): id is string {
  return isSeedId(id, seedTaskPrefix) || isSeedId(id, generatedTaskPrefix);
}

export function createDacnSyntheticEntityId(entity: 'plan' | 'task'): string {
  const id = randomUUID().split('-');
  id[0] = entity === 'plan' ? '41000000' : '61000000';
  return id.join('-');
}

@Injectable()
export class AiSyntheticDataScopeService {
  constructor(private readonly prisma: PrismaService) {}

  async isAllowed(user: AuthUser, task: AiTaskKey, input: unknown): Promise<boolean> {
    if (!isSeededActiveStudent(user) || !object(input)) return false;
    if (typeof input.goal === 'string' && !syntheticGoals.has(input.goal.trim())) return false;

    if (task === 'STUDENT_LEARNING_ANALYSIS') {
      return (input.goal === null || syntheticGoals.has(String(input.goal).trim()))
        && this.hasSeedMasteryReferences(user.id, input.assessments);
    }

    if (task === 'STUDENT_STUDY_PLAN_GENERATION') {
      if (!syntheticGoals.has(String(input.goal).trim())
        || ![120, 180, 240, 300].includes(Number(input.availableMinutesPerWeek))
        || input.targetDeadline !== syntheticGenerationDeadline
        || !this.hasSeedTopicReferences(input.topics)) return false;
      return this.hasSeedMasteryReferences(user.id, input.assessments);
    }

    if (task === 'STUDENT_STUDY_PLAN_ADJUSTMENT') {
      if (!syntheticGoals.has(String(input.goal).trim()) || !Array.isArray(input.todoTasks) || !input.todoTasks.length) return false;
      const tasksValid = input.todoTasks.every((item) => object(item)
        && isApprovedDacnStudyTaskId(item.taskId)
        && typeof item.title === 'string'
        && item.title.trim().length > 0
        && isSeedId(item.topicId, seedTopicPrefix));
      if (!tasksValid || !Array.isArray(input.topicMastery)) return false;
      if (!input.topicMastery.length) return true;
      const taskTopicIds = new Set(input.todoTasks.map((item) => object(item) ? item.topicId : null));
      if (!input.topicMastery.every((item) => object(item) && taskTopicIds.has(item.topicId) && isSeedId(item.topicId, seedTopicPrefix))) return false;
      return this.hasSeedMasteryReferences(user.id, input.topicMastery);
    }

    return false;
  }

  private async hasSeedMasteryReferences(studentId: string, input: unknown): Promise<boolean> {
    if (!Array.isArray(input) || !input.length || !input.every((item) => object(item) && isSeedId(item.topicId, seedTopicPrefix))) return false;
    const [assessmentRows, attempts] = await Promise.all([
      this.prisma.assessmentResult.findMany({
        where: { studentId, topic: { courseId: MVP_COURSE_ID } },
        select: { id: true, topicId: true },
      }),
      this.prisma.quizAttempt.findMany({
        where: { studentId, quiz: { lesson: { topic: { courseId: MVP_COURSE_ID } } } },
        select: { quiz: { select: { lesson: { select: { id: true, topicId: true } } } } },
      }),
    ]);
    if (assessmentRows.some((row) => !isSeedId(row.id, seedAssessmentPrefix) || !isSeedId(row.topicId, seedTopicPrefix))) return false;
    if (attempts.some((attempt) => !isSeedId(attempt.quiz.lesson.id, '21000000-')
      || !isSeedId(attempt.quiz.lesson.topicId, seedTopicPrefix))) return false;
    const sourceTopicIds = new Set([
      ...assessmentRows.map((row) => row.topicId),
      ...attempts.map((attempt) => attempt.quiz.lesson.topicId),
    ]);
    return sourceTopicIds.size > 0 && input.every((item) => object(item) && sourceTopicIds.has(String(item.topicId)));
  }

  private hasSeedTopicReferences(input: unknown): boolean {
    return Array.isArray(input)
      && input.length > 0
      && input.every((item) => object(item) && isSeedId(item.topicId, seedTopicPrefix));
  }
}
