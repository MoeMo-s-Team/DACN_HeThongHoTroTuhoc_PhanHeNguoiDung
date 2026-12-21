import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, StudyTaskStatus } from '@prisma/client';
import { AuthUser } from '../auth/auth.service';
import { PrismaService } from '../prisma/prisma.service';
import { calculateProgress } from './student-dashboard.service';
import {
  StudentStudyTasksResponseDto,
  UpdateStudyTaskStatusResponseDto,
} from './student-tasks.dto';

const maxSerializationAttempts = 3;

function hasPrismaCode(error: unknown, code: string): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError
    ? error.code === code
    : typeof error === 'object' && error !== null && 'code' in error && error.code === code;
}

function forbidden() {
  return new ForbiddenException({
    code: 'FORBIDDEN_RESOURCE',
    message: 'Không có quyền truy cập tài nguyên này.',
    details: null,
  });
}

@Injectable()
export class StudentTasksService {
  constructor(private readonly prisma: PrismaService) {}

  async completeTasksForTopic(tx: Prisma.TransactionClient, studentId: string, topicId: string): Promise<void> {
    const plan = await tx.studyPlan.findFirst({
      where: { studentId, status: { in: ['ACTIVE', 'COMPLETED'] } },
      select: { id: true, status: true },
    });
    if (!plan) return;

    const tasks = await tx.studyTask.findMany({
      where: { studyPlanId: plan.id, topicId, status: 'TODO' },
      select: { id: true, status: true, completedAt: true },
    });
    if (!tasks.length) return;

    const now = new Date();
    for (const task of tasks) await this.writeStatus(tx, task, 'COMPLETED', now);
    await this.refreshPlan(tx, plan.id, plan.status);
  }

  private writeStatus(
    tx: Prisma.TransactionClient,
    task: { id: string; status: StudyTaskStatus; completedAt: Date | null },
    status: StudyTaskStatus,
    now: Date,
  ) {
    const completedAt = status === 'TODO' ? null : task.status === 'COMPLETED' ? task.completedAt ?? now : now;
    return tx.studyTask.update({ where: { id: task.id }, data: { status, completedAt } });
  }

  private async refreshPlan(tx: Prisma.TransactionClient, studyPlanId: string, currentStatus: string) {
    const tasks = await tx.studyTask.findMany({
      where: { studyPlanId },
      orderBy: { dueDate: 'asc' },
      include: { topic: { select: { id: true, name: true } } },
    });
    const allCompleted = tasks.length > 0 && tasks.every((item) => item.status === 'COMPLETED');
    const planStatus: 'ACTIVE' | 'COMPLETED' = allCompleted ? 'COMPLETED' : 'ACTIVE';
    if (currentStatus !== planStatus) {
      await tx.studyPlan.update({ where: { id: studyPlanId }, data: { status: planStatus } });
    }
    return { planStatus, tasks };
  }

  async list(user: AuthUser): Promise<StudentStudyTasksResponseDto> {
    if (user.role !== 'STUDENT') throw forbidden();

    const plan = await this.prisma.studyPlan.findFirst({
      where: { studentId: user.id, status: { in: ['ACTIVE', 'COMPLETED'] } },
      select: {
        id: true,
        status: true,
        tasks: {
          orderBy: { dueDate: 'asc' },
          select: {
            id: true,
            topic: { select: { id: true, name: true } },
            lesson: { select: { id: true, title: true } },
            title: true,
            goal: true,
            expectedMinutes: true,
            dueDate: true,
            priority: true,
            status: true,
            completedAt: true,
          },
        },
      },
    });

    if (!plan) return { planId: null, planStatus: null, items: [] };
    if (plan.status !== 'ACTIVE' && plan.status !== 'COMPLETED') {
      throw new Error('Current StudyPlan query returned a non-current plan.');
    }
    return { planId: plan.id, planStatus: plan.status, items: plan.tasks.map(({ lesson, ...task }) => ({
      ...task, lessonId: lesson?.id ?? null, lessonTitle: lesson?.title ?? null,
    })) };
  }

  async updateStatus(user: AuthUser, taskId: string, status: StudyTaskStatus): Promise<UpdateStudyTaskStatusResponseDto> {
    if (user.role !== 'STUDENT') throw forbidden();

    for (let attempt = 1; attempt <= maxSerializationAttempts; attempt += 1) {
      try {
        return await this.prisma.$transaction(async (tx) => {
          const task = await tx.studyTask.findUnique({
            where: { id: taskId },
            include: { studyPlan: true },
          });
          if (!task) {
            throw new NotFoundException({
              code: 'RESOURCE_NOT_FOUND',
              message: 'Không tìm thấy tài nguyên.',
              details: null,
            });
          }
          if (task.studyPlan.studentId !== user.id) throw forbidden();
          if (task.studyPlan.status === 'ARCHIVED') {
            throw new ConflictException({
              code: 'TASK_NOT_IN_CURRENT_PLAN',
              message: 'Nhiệm vụ không thuộc kế hoạch hiện tại.',
              details: null,
            });
          }

          const now = new Date();
          const updated = await this.writeStatus(tx, task, status, now);
          const { planStatus, tasks } = await this.refreshPlan(tx, task.studyPlanId, task.studyPlan.status);
          const metrics = calculateProgress(tasks, now);
          return {
            task: { id: updated.id, status: updated.status, completedAt: updated.completedAt },
            planStatus,
            progress: {
              completedTasks: metrics.completedTasks,
              totalTasks: metrics.totalTasks,
              completionPercentage: metrics.completionPercentage,
              actualProgress: metrics.actualProgress,
              expectedProgress: metrics.expectedProgress,
              overdueTasks: metrics.overdueTasks,
              slowProgress: metrics.slowProgress,
            },
          };
        }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
      } catch (error) {
        if (!hasPrismaCode(error, 'P2034') || attempt === maxSerializationAttempts) throw error;
      }
    }

    throw new Error('StudyTask update exhausted serialization retries.');
  }
}
