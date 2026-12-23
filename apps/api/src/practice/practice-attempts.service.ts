import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuthUser } from '../auth/auth.service';
import { PaginationQueryDto, paginationMeta } from '../admin/admin.dto';
import { PrismaService } from '../prisma/prisma.service';
import { assertStoredResourceId, assertTeacher, resourceNotFound } from '../teacher/teacher.service';
import { PracticeQuiz, gradeCustomQuiz } from './practice-quiz';
import { practiceConflict, practiceRow } from './practice-access';
import { fingerprint } from './practice.service';
import { PracticeTeacherAttemptListDto, SubmitPracticeQuizDto } from './practice.dto';

function attemptView(row: {
  id: string;
  score: Prisma.Decimal;
  correctAnswers: number;
  totalQuestions: number;
  review: Prisma.JsonValue;
  submittedAt: Date;
}) {
  return {
    id: row.id,
    score: Number(row.score),
    correctAnswers: row.correctAnswers,
    totalQuestions: row.totalQuestions,
    review: row.review,
    submittedAt: row.submittedAt.toISOString(),
  };
}

@Injectable()
export class PracticeAttemptsService {
  constructor(private readonly prisma: PrismaService) {}
  async listForTeacher(
    user: AuthUser,
    classId: string,
    id: string,
    query: PaginationQueryDto,
  ): Promise<PracticeTeacherAttemptListDto> {
    assertTeacher(user);
    return this.prisma.$transaction(async (tx) => {
      const row = await practiceRow(tx, user, id, classId);
      if (row.status !== 'PUBLISHED' || row.quizMode === 'NONE' || !row.publishedAt)
        return { items: [], meta: paginationMeta(query, 0) };
      const skip = (query.page - 1) * query.limit;
      const select = {
        id: true, score: true, correctAnswers: true, totalQuestions: true, submittedAt: true,
      } as const;
      const orderBy = [{ submittedAt: 'desc' }, { id: 'desc' }] as const;
      let rows: Array<{
        id: string;
        score: Prisma.Decimal;
        correctAnswers: number;
        totalQuestions: number;
        submittedAt: Date;
      }>;
      let total: number;
      if (row.quizMode === 'CUSTOM') {
        const where = { recommendationId: id };
        [rows, total] = await Promise.all([
          skip > 2_147_483_647
            ? Promise.resolve([])
            : tx.practiceQuizAttempt.findMany({ where, select, orderBy: [...orderBy], skip, take: query.limit }),
          tx.practiceQuizAttempt.count({ where }),
        ]);
      } else if (row.quizMode === 'LESSON' && row.selectedQuizId) {
        // Lesson attempts belong to the Student/Quiz, not exclusively to a recommendation.
        const where = {
          studentId: row.studentId,
          quizId: row.selectedQuizId,
          submittedAt: { gte: row.publishedAt },
        };
        [rows, total] = await Promise.all([
          skip > 2_147_483_647
            ? Promise.resolve([])
            : tx.quizAttempt.findMany({ where, select, orderBy: [...orderBy], skip, take: query.limit }),
          tx.quizAttempt.count({ where }),
        ]);
      } else return { items: [], meta: paginationMeta(query, 0) };
      return {
        items: rows.map((attempt, index) => ({
          id: attempt.id,
          attemptNumber: total - skip - index,
          submittedAt: attempt.submittedAt.toISOString(),
          score: Number(attempt.score),
          correctAnswers: attempt.correctAnswers,
          totalQuestions: attempt.totalQuestions,
        })),
        meta: paginationMeta(query, total),
      };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
  }
  async submit(user: AuthUser, id: string, body: SubmitPracticeQuizDto) {
    return this.prisma.$transaction(async (tx) => {
      const row = await practiceRow(tx, user, id, undefined, true);
      if (row.quizMode !== 'CUSTOM') practiceConflict('Đề xuất chưa chọn quiz tự tạo.');
      const result = gradeCustomQuiz(row.customQuiz as unknown as PracticeQuiz, body.answers);
      const normalized = body.answers
        .map((a) => ({ questionId: a.questionId, optionIds: [...a.optionIds].sort() }))
        .sort((a, b) => a.questionId.localeCompare(b.questionId));
      const digest = fingerprint(normalized);
      const existing = await tx.practiceQuizAttempt.findUnique({
        where: { recommendationId_requestId: { recommendationId: id, requestId: body.requestId } },
      });
      if (existing) {
        if (existing.fingerprint !== digest)
          practiceConflict('Mã yêu cầu đã dùng với đáp án khác.');
        return attemptView(existing);
      }
      const attempt = await tx.practiceQuizAttempt.create({
        data: {
          recommendationId: id,
          requestId: body.requestId,
          fingerprint: digest,
          score: result.score,
          correctAnswers: result.correctAnswers,
          totalQuestions: result.totalQuestions,
          review: result.review as Prisma.InputJsonValue,
        },
      });
      return attemptView(attempt);
    });
  }
  async list(user: AuthUser, id: string, query: PaginationQueryDto) {
    return this.prisma.$transaction(async (tx) => {
      await practiceRow(tx, user, id);
      const where = { recommendationId: id };
      const [rows, total] = await Promise.all([
        tx.practiceQuizAttempt.findMany({
          where,
          orderBy: [{ submittedAt: 'desc' }, { id: 'desc' }],
          skip: (query.page - 1) * query.limit,
          take: query.limit,
        }),
        tx.practiceQuizAttempt.count({ where }),
      ]);
      return { items: rows.map(attemptView), meta: paginationMeta(query, total) };
    });
  }
  async get(user: AuthUser, id: string, attemptId: string) {
    assertStoredResourceId(attemptId);
    return this.prisma.$transaction(async (tx) => {
      await practiceRow(tx, user, id);
      const row = await tx.practiceQuizAttempt.findFirst({
        where: { id: attemptId, recommendationId: id },
      });
      if (!row) throw resourceNotFound();
      return attemptView(row);
    });
  }
}
