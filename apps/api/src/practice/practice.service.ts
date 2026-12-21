import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { createHash } from 'node:crypto';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { AuthUser } from '../auth/auth.service';
import { paginationMeta } from '../admin/admin.dto';
import { PrismaService } from '../prisma/prisma.service';
import { assertTeacher, forbiddenResource, resourceNotFound } from '../teacher/teacher.service';
import {
  CreatePracticeDto,
  PracticeContentDto,
  PracticeQueryDto,
  PracticeScheduleDto,
  UpdatePracticeDto,
} from './practice.dto';
import {
  activeRecipient,
  practiceConflict,
  practiceInclude,
  practiceRow,
  PracticeRow,
  teacherClass,
} from './practice-access';
import {
  gradeCustomQuiz,
  invalidPractice,
  PracticeAnswer,
  PracticeQuiz,
  studentQuiz,
  validateCustomQuiz,
  validatePdf,
} from './practice-quiz';

export function fingerprint(value: unknown): string {
  function ordered(item: unknown): unknown {
    if (Array.isArray(item)) return item.map(ordered);
    if (item && typeof item === 'object')
      return Object.fromEntries(
        Object.entries(item)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([k, v]) => [k, ordered(v)]),
      );
    return item;
  }
  return createHash('sha256')
    .update(JSON.stringify(ordered(value)))
    .digest('hex');
}

export function validatePracticeDate(date: string) {
  if (
    typeof date !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !Number.isFinite(Date.parse(`${date}T00:00:00.000Z`)) ||
    new Date(`${date}T00:00:00.000Z`).toISOString().slice(0, 10) !== date
  )
    invalidPractice('Ngày mục tiêu không hợp lệ.');
}

export async function practiceView(
  tx: Prisma.TransactionClient,
  row: PracticeRow,
  student = false,
  lessonScores?: Map<string, number>,
) {
  const latest =
    row.quizMode === 'CUSTOM'
      ? (row.attempts[0] ?? null)
      : row.quizMode === 'LESSON' && row.selectedQuizId && row.publishedAt
        ? lessonScores
          ? lessonScores.has(row.id)
            ? { score: lessonScores.get(row.id)! }
            : null
          : await tx.quizAttempt.findFirst({
              where: {
                studentId: row.studentId,
                quizId: row.selectedQuizId,
                submittedAt: { gte: row.publishedAt },
              },
              orderBy: [{ submittedAt: 'desc' }, { id: 'desc' }],
              select: { score: true },
            })
        : null;
  const common = {
    id: row.id,
    classId: row.classId,
    studentId: row.studentId,
    topicId: row.topicId,
    lessonId: row.lessonId,
    selectedQuizId: row.selectedQuizId,
    title: row.title,
    instructions: row.instructions,
    expectedMinutes: row.expectedMinutes,
    targetDate: row.targetDate,
    quizMode: row.quizMode,
    status: row.status,
    version: row.version,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    publishedAt: row.publishedAt?.toISOString() ?? null,
    completedAt: row.completedAt?.toISOString() ?? null,
    teacher: row.teacher,
    student: row.student,
    topic: row.topic,
    attachment: row.attachment,
    latestScore: latest ? Number(latest.score) : null,
  };
  const quiz = row.customQuiz as unknown as PracticeQuiz;
  if (student)
    return { ...common, customQuiz: row.quizMode === 'CUSTOM' ? studentQuiz(quiz) : null };
  return {
    ...common,
    customQuiz: quiz,
    sourceReportId: row.sourceReportId,
    recommendationIndex: row.recommendationIndex,
  };
}

@Injectable()
export class PracticeService {
  constructor(private readonly prisma: PrismaService) {}

  private content(input: PracticeContentDto) {
    if (validateSync(plainToInstance(PracticeContentDto, input)).length)
      invalidPractice('Thông tin đề xuất không hợp lệ.');
    validatePracticeDate(input.targetDate);
    const quiz = input.customQuiz ?? { title: '', questions: [] };
    validateCustomQuiz(quiz, false);
    return {
      studentId: input.studentId,
      topicId: input.topicId,
      lessonId: input.lessonId ?? null,
      selectedQuizId: input.quizMode === 'LESSON' ? (input.selectedQuizId ?? null) : null,
      title: input.title,
      instructions: input.instructions,
      quizMode: input.quizMode,
      customQuiz: JSON.parse(JSON.stringify(quiz)) as Prisma.InputJsonValue,
      expectedMinutes: input.expectedMinutes,
      targetDate: input.targetDate,
      sourceReportId: input.sourceReportId ?? null,
      recommendationIndex: input.recommendationIndex ?? null,
    };
  }

  private async validateReferences(
    tx: Prisma.TransactionClient,
    classId: string,
    input: ReturnType<PracticeService['content']>,
    complete: boolean,
  ) {
    await activeRecipient(tx, classId, input.studentId, true);
    if (!(await tx.topic.findUnique({ where: { id: input.topicId } }))) throw resourceNotFound();
    if (input.lessonId) {
      const lessons = await tx.$queryRaw<
        Array<{ id: string }>
      >`SELECT id FROM lessons WHERE id = ${input.lessonId}::uuid AND topic_id = ${input.topicId}::uuid AND is_published = true FOR SHARE`;
      if (!lessons.length) invalidPractice('Bài học phải được xuất bản và thuộc đúng chủ đề.');
    }
    if (input.quizMode === 'LESSON') {
      const quiz =
        input.selectedQuizId &&
        (await tx.quiz.findUnique({
          where: { id: input.selectedQuizId },
          select: { lessonId: true, _count: { select: { questions: true } } },
        }));
      if (!quiz || !input.lessonId || quiz.lessonId !== input.lessonId || !quiz._count.questions)
        invalidPractice('Quiz phải thuộc bài học đã chọn và có câu hỏi.');
    }
    if ((input.sourceReportId === null) !== (input.recommendationIndex === null))
      invalidPractice('Nguồn AI cần có báo cáo và vị trí đề xuất.');
    if (input.sourceReportId) {
      const report = await tx.classAnalysisReport.findUnique({
        where: { id: input.sourceReportId },
      });
      if (!report || report.classId !== classId) throw forbiddenResource();
      const result = report.analysisResult as Prisma.JsonObject;
      if (
        !Array.isArray(result.recommendations) ||
        input.recommendationIndex! >= result.recommendations.length
      )
        invalidPractice('Không tìm thấy đề xuất trong báo cáo nguồn.');
    }
    if (complete) {
      if (!input.title.trim() || !input.instructions.trim())
        invalidPractice('Cần tiêu đề và hướng dẫn trước khi hoàn tất.');
      if (input.quizMode === 'CUSTOM') validateCustomQuiz(input.customQuiz, true);
    }
  }

  async create(user: AuthUser, classId: string, body: CreatePracticeDto) {
    assertTeacher(user);
    return this.prisma.$transaction(async (tx) => {
      // Serializes create request keys for this author without introducing new infrastructure.
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${user.id}::uuid FOR UPDATE`;
      await teacherClass(tx, user, classId, true);
      const data = this.content(body);
      const digest = fingerprint(data);
      const previous = await tx.practiceRecommendation.findUnique({
        where: {
          teacherId_classId_requestId: { teacherId: user.id, classId, requestId: body.requestId },
        },
        include: practiceInclude,
      });
      if (previous) {
        await activeRecipient(tx, classId, previous.studentId, true);
        if (previous.requestFingerprint !== digest)
          practiceConflict('Mã yêu cầu đã được sử dụng với nội dung khác.');
        return practiceView(tx, previous);
      }
      await this.validateReferences(tx, classId, data, false);
      const row = await tx.practiceRecommendation.create({
        data: {
          ...data,
          teacherId: user.id,
          classId,
          requestId: body.requestId,
          requestFingerprint: digest,
        },
        include: practiceInclude,
      });
      return practiceView(tx, row);
    });
  }

  async get(user: AuthUser, id: string, classId?: string) {
    return this.prisma.$transaction(async (tx) =>
      practiceView(tx, await practiceRow(tx, user, id, classId), classId === undefined),
    );
  }

  async list(user: AuthUser, query: PracticeQueryDto, classId?: string) {
    if (classId === undefined && user.role !== 'STUDENT') throw forbiddenResource();
    return this.prisma.$transaction(async (tx) => {
      let where: Prisma.PracticeRecommendationWhereInput;
      if (classId) {
        await teacherClass(tx, user, classId);
        where = {
          classId,
          teacherId: user.id,
          studentId: query.studentId,
          topicId: query.topicId,
          status: query.status,
          ...(query.q
            ? {
                OR: [
                  { title: { contains: query.q, mode: 'insensitive' } },
                  { student: { fullName: { contains: query.q, mode: 'insensitive' } } },
                ],
              }
            : {}),
        };
      } else {
        const memberships = await tx.classMember.findMany({
          where: { studentId: user.id },
          select: { classId: true, class: { select: { teacherId: true } } },
        });
        where = {
          studentId: user.id,
          status: 'PUBLISHED',
          OR: memberships.map((m) => ({ classId: m.classId, teacherId: m.class.teacherId })),
        };
      }
      const [rows, total] = await Promise.all([
        tx.practiceRecommendation.findMany({
          where,
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          include: practiceInclude,
          skip: (query.page - 1) * query.limit,
          take: query.limit,
        }),
        tx.practiceRecommendation.count({ where }),
      ]);
      const lessonRows = rows.filter(
        (row) => row.quizMode === 'LESSON' && row.selectedQuizId && row.publishedAt,
      );
      const scores = lessonRows.length
        ? await tx.quizAttempt.findMany({
            where: {
              OR: lessonRows.map((row) => ({
                studentId: row.studentId,
                quizId: row.selectedQuizId!,
                submittedAt: { gte: row.publishedAt! },
              })),
            },
            orderBy: [{ submittedAt: 'desc' }, { id: 'desc' }],
            select: { studentId: true, quizId: true, submittedAt: true, score: true },
          })
        : [];
      const lessonScores = new Map<string, number>();
      for (const row of lessonRows) {
        const score = scores.find(
          (item) =>
            item.studentId === row.studentId &&
            item.quizId === row.selectedQuizId &&
            item.submittedAt >= row.publishedAt!,
        );
        if (score) lessonScores.set(row.id, Number(score.score));
      }
      return {
        items: await Promise.all(
          rows.map((row) => practiceView(tx, row, classId === undefined, lessonScores)),
        ),
        meta: paginationMeta(query, total),
      };
    });
  }

  async preview(user: AuthUser, classId: string, quiz: PracticeQuiz, answers: PracticeAnswer[]) {
    await teacherClass(this.prisma, user, classId);
    return gradeCustomQuiz(quiz, answers);
  }

  async update(user: AuthUser, classId: string, id: string, body: UpdatePracticeDto) {
    return this.prisma.$transaction(async (tx) => {
      const row = await practiceRow(tx, user, id, classId, true);
      if (row.version !== body.version || row.status === 'PUBLISHED') practiceConflict();
      const { status, ...fields } = body;
      delete (fields as Partial<UpdatePracticeDto>).version;
      if (row.status === 'READY' && Object.keys(fields).length)
        practiceConflict('Chuyển về bản nháp trước khi sửa nội dung.');
      const data = this.content({
        ...row,
        customQuiz: row.customQuiz as unknown as PracticeQuiz,
        ...fields,
      } as PracticeContentDto);
      await this.validateReferences(tx, classId, data, status === 'READY');
      const saved = await tx.practiceRecommendation.update({
        where: { id },
        data: { ...data, status: status ?? row.status, version: { increment: 1 } },
        include: practiceInclude,
      });
      return practiceView(tx, saved);
    });
  }

  async publish(user: AuthUser, classId: string, id: string, version: number) {
    return this.prisma.$transaction(async (tx) => {
      const row = await practiceRow(tx, user, id, classId, true);
      await activeRecipient(tx, classId, row.studentId, true);
      if (row.status === 'PUBLISHED') return practiceView(tx, row);
      if (row.status !== 'READY' || row.version !== version) practiceConflict();
      await this.validateReferences(
        tx,
        classId,
        this.content({
          ...row,
          customQuiz: row.customQuiz as unknown as PracticeQuiz,
        } as PracticeContentDto),
        true,
      );
      const saved = await tx.practiceRecommendation.update({
        where: { id },
        data: { status: 'PUBLISHED', publishedAt: new Date(), version: { increment: 1 } },
        include: practiceInclude,
      });
      return practiceView(tx, saved);
    });
  }

  async schedule(user: AuthUser, classId: string, id: string, body: PracticeScheduleDto) {
    validatePracticeDate(body.targetDate);
    return this.prisma.$transaction(async (tx) => {
      const row = await practiceRow(tx, user, id, classId, true);
      await activeRecipient(tx, classId, row.studentId, true);
      if (row.status !== 'PUBLISHED' || row.completedAt || row.version !== body.version)
        practiceConflict();
      const saved = await tx.practiceRecommendation.update({
        where: { id },
        data: {
          expectedMinutes: body.expectedMinutes,
          targetDate: body.targetDate,
          version: { increment: 1 },
        },
        include: practiceInclude,
      });
      return practiceView(tx, saved);
    });
  }

  async complete(user: AuthUser, id: string) {
    return this.prisma.$transaction(async (tx) => {
      const row = await practiceRow(tx, user, id, undefined, true);
      const saved = row.completedAt
        ? row
        : await tx.practiceRecommendation.update({
            where: { id },
            data: { completedAt: new Date(), version: { increment: 1 } },
            include: practiceInclude,
          });
      return practiceView(tx, saved, true);
    });
  }

  async attachment(user: AuthUser, id: string, classId?: string) {
    return this.prisma.$transaction(async (tx) => {
      const row = await practiceRow(tx, user, id, classId);
      if (classId) await activeRecipient(tx, classId, row.studentId);
      const file = await tx.practiceAttachment.findUnique({ where: { recommendationId: id } });
      if (!file) throw resourceNotFound();
      return file;
    });
  }

  async setAttachment(
    user: AuthUser,
    classId: string,
    id: string,
    file?: { buffer: Buffer; originalname: string },
    remove = false,
  ) {
    if (!remove) {
      if (!file) invalidPractice('Cần chọn tệp PDF.');
      validatePdf(file.buffer);
    }
    return this.prisma.$transaction(async (tx) => {
      const row = await practiceRow(tx, user, id, classId, true);
      await activeRecipient(tx, classId, row.studentId, true);
      if (row.status !== 'DRAFT') practiceConflict();
      if (remove) await tx.practiceAttachment.deleteMany({ where: { recommendationId: id } });
      else {
        const filename =
          Array.from(file!.originalname, (c) =>
            c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127 || '/\\"<>'.includes(c) ? '_' : c,
          )
            .join('')
            .slice(0, 180) || 'practice.pdf';
        const data = { filename, size: file!.buffer.length, content: file!.buffer };
        await tx.practiceAttachment.upsert({
          where: { recommendationId: id },
          create: { recommendationId: id, ...data },
          update: data,
        });
      }
      const saved = await tx.practiceRecommendation.update({
        where: { id },
        data: { version: { increment: 1 } },
        include: practiceInclude,
      });
      return practiceView(tx, saved);
    });
  }
}
