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
  const quizAttempt = { create: jest.fn(), findFirst: jest.fn() };
  const topic = { findMany: jest.fn() };
  const prisma = {
    lesson: { findMany: jest.fn(), findFirst: jest.fn() },
    quiz: { findUnique: jest.fn(), findFirst: jest.fn() },
    quizAttempt,
    topic,
    $transaction: jest.fn(async (callback: (tx: { quizAttempt: typeof quizAttempt; topic: typeof topic; $queryRaw: jest.Mock }) => unknown) => callback({
      quizAttempt, topic, $queryRaw: jest.fn().mockResolvedValue([{ id: student.id }]),
    })),
  };
  const service = new StudentLessonsService(prisma as unknown as PrismaService);

  beforeEach(() => jest.clearAllMocks());

  const masteryRows = () => [{ id: 'topic1', name: 'Databases', lessons: [{ id: 'lesson1', quiz: { attempts: [
    { id: 'attempt1', score: new Prisma.Decimal('66.67'), submittedAt: new Date('2026-01-01T00:00:00Z') },
  ] } }], assessmentResults: [] }];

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
});
