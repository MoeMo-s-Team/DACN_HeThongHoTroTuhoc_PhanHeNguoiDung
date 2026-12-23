import { BadRequestException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { AuthUser } from '../auth/auth.service';
import { PrismaService } from '../prisma/prisma.service';
import { PaginationQueryDto } from '../admin/admin.dto';
import { PracticeContentDto, PracticeQueryDto, UpdatePracticeDto } from './practice.dto';
import { PracticeService } from './practice.service';
import { PracticeAttemptsService } from './practice-attempts.service';

describe('Practice quiz isolation', () => {
  const teacher = { id: randomUUID(), role: 'TEACHER' } as AuthUser;
  const classId = randomUUID();
  const studentId = randomUUID();
  const topicId = randomUUID();
  const lessonId = randomUUID();
  const selectedQuizId = randomUUID();
  const content = { studentId, topicId, title: 'Review', instructions: 'Practice', quizMode: 'NONE', expectedMinutes: 30, targetDate: '2027-01-10' };
  const makeRow = () => ({ ...content, id: randomUUID(), teacherId: teacher.id, classId, lessonId, selectedQuizId, quizMode: 'LESSON', status: 'READY', version: 1, customQuiz: { title: '', questions: [] }, sourceReportId: null, recommendationIndex: null, createdAt: new Date(), updatedAt: new Date(), publishedAt: null as Date | null, completedAt: null, teacher: { id: teacher.id, fullName: 'Teacher' }, student: { id: studentId, fullName: 'Student' }, topic: { id: topicId, name: 'Topic' }, attachment: null, attempts: [] });
  let row: ReturnType<typeof makeRow>;
  const tx = {
    $queryRaw: jest.fn(),
    class: { findMany: jest.fn() },
    topic: { findUnique: jest.fn() },
    quiz: { findUnique: jest.fn() },
    quizAttempt: { findFirst: jest.fn(), findMany: jest.fn(), count: jest.fn() },
    practiceRecommendation: { findUnique: jest.fn(), findMany: jest.fn(), count: jest.fn(), update: jest.fn(), create: jest.fn() },
  };
  const prisma = { ...tx, $transaction: jest.fn(async (fn: (client: typeof tx) => unknown) => fn(tx)) };
  const service = new PracticeService(prisma as unknown as PrismaService);
  const attempts = new PracticeAttemptsService(prisma as unknown as PrismaService);
  beforeEach(() => {
    jest.clearAllMocks();
    row = makeRow();
    tx.$queryRaw.mockResolvedValue([{ id: lessonId, teacherId: teacher.id }]);
    tx.class.findMany.mockResolvedValue([{ id: classId, teacherId: teacher.id }]);
    tx.topic.findUnique.mockResolvedValue({ id: topicId });
    tx.quiz.findUnique.mockResolvedValue({ lessonId, _count: { questions: 1 } });
    tx.quizAttempt.findFirst.mockResolvedValue({ score: new Prisma.Decimal(100) });
    tx.quizAttempt.findMany.mockResolvedValue([]);
    tx.quizAttempt.count.mockResolvedValue(0);
    tx.practiceRecommendation.findUnique.mockImplementation(async () => row);
    tx.practiceRecommendation.findMany.mockImplementation(async () => [row]);
    tx.practiceRecommendation.count.mockResolvedValue(1);
    tx.practiceRecommendation.update.mockImplementation(async ({ data }) => { row = { ...row, ...data, version: row.version + 1 }; return row; });
  });

  it.each([{ quizMode: 'LESSON' }, { lessonId }, { selectedQuizId }])('rejects retired authoring input %j at the DTO boundary', (patch) => {
    expect(validateSync(plainToInstance(PracticeContentDto, { ...content, ...patch })).length).toBeGreaterThan(0);
    expect(validateSync(plainToInstance(UpdatePracticeDto, { version: 1, ...patch })).length).toBeGreaterThan(0);
  });
  it('accepts explicit null references and CUSTOM/NONE', () => {
    for (const quizMode of ['NONE', 'CUSTOM']) expect(validateSync(plainToInstance(PracticeContentDto, { ...content, quizMode, lessonId: null, selectedQuizId: null }))).toEqual([]);
  });
  it('rejects publishing a legacy READY record without changing it', async () => {
    await expect(service.publish(teacher, classId, row.id, row.version)).rejects.toBeInstanceOf(BadRequestException);
    expect(tx.practiceRecommendation.update).not.toHaveBeenCalled();
  });
  it('allows legacy READY back to DRAFT, then requires explicit conversion before READY', async () => {
    await service.update(teacher, classId, row.id, { version: 1, status: 'DRAFT' });
    expect(row).toMatchObject({ status: 'DRAFT', quizMode: 'LESSON', lessonId, selectedQuizId });
    await expect(service.update(teacher, classId, row.id, { version: row.version, status: 'READY' })).rejects.toBeInstanceOf(BadRequestException);
    await service.update(teacher, classId, row.id, { version: row.version, quizMode: 'NONE', lessonId: null, selectedQuizId: null });
    await service.update(teacher, classId, row.id, { version: row.version, status: 'READY' });
    expect(row).toMatchObject({ status: 'READY', quizMode: 'NONE', lessonId: null, selectedQuizId: null });
  });
  it('returns null legacy scores in detail/list and no Teacher history without reading lesson attempts', async () => {
    row.status = 'PUBLISHED'; row.publishedAt = new Date();
    expect((await service.get(teacher, row.id, classId)).latestScore).toBeNull();
    expect((await service.list(teacher, plainToInstance(PracticeQueryDto, {}), classId)).items[0].latestScore).toBeNull();
    expect((await attempts.listForTeacher(teacher, classId, row.id, plainToInstance(PaginationQueryDto, {}))).items).toEqual([]);
    expect(tx.quizAttempt.findFirst).not.toHaveBeenCalled();
    expect(tx.quizAttempt.findMany).not.toHaveBeenCalled();
    expect(tx.quizAttempt.count).not.toHaveBeenCalled();
  });
});
