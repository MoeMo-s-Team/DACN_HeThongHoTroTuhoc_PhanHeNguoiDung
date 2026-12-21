import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuthUser } from '../auth/auth.service';
import { paginationMeta } from '../admin/admin.dto';
import { PrismaService } from '../prisma/prisma.service';
import { assertStoredResourceId, resourceNotFound } from '../teacher/teacher.service';
import { teacherClass } from './practice-access';
import { PracticeResourcesQueryDto } from './practice.dto';

const resourceInclude = {
  topic: { include: { course: { select: { id: true, name: true } } } },
  quiz: { select: { id: true, title: true, _count: { select: { questions: true } } } },
} satisfies Prisma.LessonInclude;
type Resource = Prisma.LessonGetPayload<{ include: typeof resourceInclude }>;
function resource(row: Resource) {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    expectedMinutes: row.expectedMinutes,
    topic: { id: row.topic.id, name: row.topic.name, course: row.topic.course },
    quiz:
      row.quiz && row.quiz._count.questions > 0
        ? { id: row.quiz.id, title: row.quiz.title, questionCount: row.quiz._count.questions }
        : null,
  };
}

@Injectable()
export class PracticeResourcesService {
  constructor(private readonly prisma: PrismaService) {}
  async list(user: AuthUser, classId: string, query: PracticeResourcesQueryDto) {
    return this.prisma.$transaction(async (tx) => {
      await teacherClass(tx, user, classId);
      const where: Prisma.LessonWhereInput = {
        isPublished: true,
        topicId: query.topicId,
        ...(query.q
          ? {
              OR: [
                { title: { contains: query.q, mode: 'insensitive' } },
                { description: { contains: query.q, mode: 'insensitive' } },
              ],
            }
          : {}),
        ...(query.hasQuiz === 'true' ? { quiz: { questions: { some: {} } } } : {}),
        ...(query.hasQuiz === 'false'
          ? {
              OR: [{ quiz: null }, { quiz: { questions: { none: {} } } }],
              AND: query.q
                ? [
                    {
                      OR: [
                        { title: { contains: query.q, mode: 'insensitive' } },
                        { description: { contains: query.q, mode: 'insensitive' } },
                      ],
                    },
                  ]
                : [],
            }
          : {}),
      };
      const [rows, total, topics] = await Promise.all([
        tx.lesson.findMany({
          where,
          include: resourceInclude,
          orderBy: [{ title: 'asc' }, { id: 'asc' }],
          skip: (query.page - 1) * query.limit,
          take: query.limit,
        }),
        tx.lesson.count({ where }),
        tx.topic.findMany({
          include: { course: { select: { id: true, name: true } } },
          orderBy: [{ name: 'asc' }, { id: 'asc' }],
        }),
      ]);
      return {
        items: rows.map(resource),
        topics: topics.map(({ id, name, course }) => ({ id, name, course })),
        meta: paginationMeta(query, total),
      };
    });
  }
  async detail(user: AuthUser, classId: string, lessonId: string) {
    assertStoredResourceId(lessonId);
    return this.prisma.$transaction(async (tx) => {
      await teacherClass(tx, user, classId);
      const row = await tx.lesson.findFirst({
        where: { id: lessonId, isPublished: true },
        include: resourceInclude,
      });
      if (!row) throw resourceNotFound();
      return {
        ...resource(row),
        theoryContent: row.theoryContent,
        exampleContent: row.exampleContent,
        practiceGuide: row.practiceGuide,
      };
    });
  }
}
