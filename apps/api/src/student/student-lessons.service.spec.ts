import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { AuthUser } from '../auth/auth.service';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma } from '@prisma/client';
import { StudentLessonsService } from './student-lessons.service';

const student: AuthUser = {
  id: '10000000-0000-4000-8000-000000000001',
  fullName: 'Student One', email: 'student.one@example.test', role: 'STUDENT', status: 'ACTIVE',
};
const questions = [
  { id: 'q1', prompt: 'Question 1', options: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }], correctOptionId: 'a' },
  { id: 'q2', prompt: 'Question 2', options: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }], correctOptionId: 'b' },
  { id: 'q3', prompt: 'Question 3', options: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }], correctOptionId: 'a' },
];

describe('StudentLessonsService', () => {
  const quizAttempt = { create: jest.fn(), findFirst: jest.fn(), findMany: jest.fn() };
  const topic = { findMany: jest.fn() };
  const taskService = { completeTasksForTopic: jest.fn() };
  let lastTransactionClient: unknown;
  const prisma = {
    lesson: { findMany: jest.fn(), findFirst: jest.fn() },
    quiz: { findUnique: jest.fn(), findFirst: jest.fn() },
    quizAttempt,
    topic,
    $transaction: jest.fn(async (callback: (tx: { quizAttempt: typeof quizAttempt; topic: typeof topic; $queryRaw: jest.Mock }) => unknown) => {
      const tx = { quizAttempt, topic, $queryRaw: jest.fn().mockResolvedValue([{ id: student.id }]) };
      lastTransactionClient = tx;
      return callback(tx);
    }),
  };
  const service = new (StudentLessonsService as unknown as new (
    prisma: PrismaService,
    tasks: typeof taskService,
  ) => StudentLessonsService)(prisma as unknown as PrismaService, taskService);

  beforeEach(() => { jest.clearAllMocks(); lastTransactionClient = undefined; });

  const masteryRows = (score = '66.67') => [{ id: 'topic1', name: 'Databases', lessons: [{ id: 'lesson1', quiz: { attempts: [
    { id: 'attempt1', score: new Prisma.Decimal(score), submittedAt: new Date('2026-01-01T00:00:00Z') },
  ] } }], assessmentResults: [] }];

  const historyAttempts = () => [
    { id: 'attempt-new', quizId: 'quiz1', score: new Prisma.Decimal('80'), submittedAt: new Date('2026-12-22T16:59:59.999Z'), quiz: { lesson: { id: 'lesson1', title: 'Lesson one' } } },
    { id: 'attempt-middle', quizId: 'quiz2', score: new Prisma.Decimal('65'), submittedAt: new Date('2026-12-21T17:00:00.000Z'), quiz: { lesson: { id: 'lesson2', title: 'Lesson two' } } },
    { id: 'attempt-old', quizId: 'quiz1', score: new Prisma.Decimal('59.99'), submittedAt: new Date('2026-12-20T17:00:00.000Z'), quiz: { lesson: { id: 'lesson1', title: 'Lesson one' } } },
  ];

  type HistoryResponse = {
    items: Array<{ id: string; lessonId: string; lessonTitle: string; attemptNumber: number; score: number; submittedAt: Date; classification: string }>;
    lessons: Array<{ id: string; title: string }>;
  };
  const quizHistory = (filters: Record<string, string> = {}) => (service as unknown as {
    quizHistory: (user: AuthUser, filters: Record<string, string>) => Promise<HistoryResponse>;
  }).quizHistory(student, filters);

  const submitQuiz = () => service.submit(student, 'quiz1', [
    { questionId: 'q1', optionId: 'a' }, { questionId: 'q2', optionId: 'a' }, { questionId: 'q3', optionId: 'a' },
  ]);

  it('does not return correct answers before submission', async () => {
    prisma.quiz.findFirst.mockResolvedValue({ id: 'quiz1', lessonId: 'lesson1', title: 'Quiz', questions });
    const result = await service.quiz(student, 'lesson1');
    expect(JSON.stringify(result)).not.toContain('correctOptionId');
    expect(JSON.stringify(result)).not.toContain('correct');
  });

  it('scores on the server and stores an immutable review for each attempt', async () => {
    prisma.quiz.findUnique.mockResolvedValue({ id: 'quiz1', lessonId: 'lesson1', lesson: { isPublished: true, topic: { id: 'topic1' } }, questions });
    prisma.quizAttempt.create.mockImplementation(async ({ data }: any) => ({ id: 'attempt1', ...data }));
    topic.findMany.mockResolvedValue(masteryRows());
    const result = await service.submit(student, 'quiz1', [
      { questionId: 'q1', optionId: 'a' }, { questionId: 'q2', optionId: 'a' }, { questionId: 'q3', optionId: 'a' },
    ]);
    expect(result).toMatchObject({ totalQuestions: 3, correctAnswers: 2, score: 66.67, topicMastery: { score: 66.67 } });
    expect(prisma.quizAttempt.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ studentId: student.id, quizId: 'quiz1', correctAnswers: 2, totalQuestions: 3, review: expect.any(Array) }),
    }));
    expect(taskService.completeTasksForTopic).not.toHaveBeenCalled();
  });

  it('completes Topic tasks for an aggregated score of exactly 80 using the quiz transaction', async () => {
    prisma.quiz.findUnique.mockResolvedValue({ id: 'quiz1', lessonId: 'lesson1', lesson: { isPublished: true, topic: { id: 'topic1' } }, questions });
    prisma.quizAttempt.create.mockImplementation(async ({ data }: any) => ({ id: 'attempt1', ...data }));
    topic.findMany.mockResolvedValue(masteryRows('80'));

    await submitQuiz();

    expect(taskService.completeTasksForTopic).toHaveBeenCalledWith(lastTransactionClient, student.id, 'topic1');
  });

  it('does not complete Topic tasks for an aggregated score of 79.99', async () => {
    prisma.quiz.findUnique.mockResolvedValue({ id: 'quiz1', lessonId: 'lesson1', lesson: { isPublished: true, topic: { id: 'topic1' } }, questions });
    prisma.quizAttempt.create.mockImplementation(async ({ data }: any) => ({ id: 'attempt1', ...data }));
    topic.findMany.mockResolvedValue(masteryRows('79.99'));

    await submitQuiz();

    expect(taskService.completeTasksForTopic).not.toHaveBeenCalled();
  });

  it('propagates task completion failure so the quiz transaction can roll back', async () => {
    prisma.quiz.findUnique.mockResolvedValue({ id: 'quiz1', lessonId: 'lesson1', lesson: { isPublished: true, topic: { id: 'topic1' } }, questions });
    prisma.quizAttempt.create.mockImplementation(async ({ data }: any) => ({ id: 'attempt1', ...data }));
    topic.findMany.mockResolvedValue(masteryRows('80'));
    taskService.completeTasksForTopic.mockRejectedValue(new Error('task completion failed'));

    await expect(submitQuiz()).rejects.toThrow('task completion failed');
  });

  it('validates that every question has one valid answer', async () => {
    prisma.quiz.findUnique.mockResolvedValue({ id: 'quiz1', lessonId: 'lesson1', lesson: { isPublished: true, topic: { id: 'topic1' } }, questions });
    await expect(service.submit(student, 'quiz1', [{ questionId: 'q1', optionId: 'a' }])).rejects.toBeInstanceOf(BadRequestException);
  });

  it('prevents a Student from reading another Student attempt', async () => {
    prisma.quizAttempt.findFirst.mockResolvedValue(null);
    await expect(service.attempt(student, 'attempt-other')).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.quizAttempt.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'attempt-other', studentId: student.id } }));
  });

  it('rejects non-Student callers', async () => {
    await expect(service.list({ ...student, role: 'TEACHER' })).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.lesson.findMany).not.toHaveBeenCalled();
  });

  it('lists only owned attempt summaries newest first and assigns attempt numbers before filtering', async () => {
    quizAttempt.findMany.mockResolvedValue(historyAttempts());

    const result = await quizHistory();

    expect(result.items.map(({ id, attemptNumber }) => [id, attemptNumber])).toEqual([
      ['attempt-new', 2], ['attempt-middle', 1], ['attempt-old', 1],
    ]);
    expect(result.lessons).toEqual([{ id: 'lesson1', title: 'Lesson one' }, { id: 'lesson2', title: 'Lesson two' }]);
    const args = quizAttempt.findMany.mock.calls[0][0];
    expect(args.where).toEqual({ studentId: student.id });
    expect(args.orderBy).toEqual([{ submittedAt: 'desc' }, { id: 'desc' }]);
    expect(args.select).not.toHaveProperty('review');
  });

  it('filters by lesson and preserves the full lesson options', async () => {
    quizAttempt.findMany.mockResolvedValue(historyAttempts());

    const result = await quizHistory({ lessonId: 'lesson1' });

    expect(result.items.map((item) => item.id)).toEqual(['attempt-new', 'attempt-old']);
    expect(result.lessons).toHaveLength(2);
  });

  it('filters an inclusive timestamp range', async () => {
    quizAttempt.findMany.mockResolvedValue(historyAttempts());

    const result = await quizHistory({ submittedFrom: '2026-12-21T17:00:00.000Z', submittedTo: '2026-12-21T17:00:00.000Z' });

    expect(result.items.map((item) => item.id)).toEqual(['attempt-middle']);
  });

  it.each([
    ['GOOD', 'attempt-new', 2],
    ['NEEDS_REINFORCEMENT', 'attempt-middle', 1],
    ['PRIORITY', 'attempt-old', 1],
  ])('filters %s without changing the original attempt number', async (classification, attemptId, attemptNumber) => {
    quizAttempt.findMany.mockResolvedValue(historyAttempts());

    const result = await quizHistory({ classification });

    expect(result.items).toEqual([expect.objectContaining({ id: attemptId, attemptNumber, classification })]);
    expect(result.lessons).toHaveLength(2);
  });

  it('combines filters and returns empty items without removing lesson options', async () => {
    quizAttempt.findMany.mockResolvedValue(historyAttempts());

    const result = await quizHistory({ lessonId: 'lesson2', classification: 'GOOD' });

    expect(result.items).toEqual([]);
    expect(result.lessons).toHaveLength(2);
  });

  it('rejects an inverted submission date range', async () => {
    await expect(quizHistory({ submittedFrom: '2026-12-22T00:00:00.000Z', submittedTo: '2026-12-21T00:00:00.000Z' }))
      .rejects.toBeInstanceOf(BadRequestException);
    expect(quizAttempt.findMany).not.toHaveBeenCalled();
  });
});
