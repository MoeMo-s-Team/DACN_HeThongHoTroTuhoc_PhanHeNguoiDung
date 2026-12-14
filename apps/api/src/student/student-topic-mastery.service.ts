import { Prisma } from '@prisma/client';
import { MVP_COURSE_ID } from '../common/mvp-course';
import { PrismaService } from '../prisma/prisma.service';
import { calculateTopicMastery } from './student-topic-mastery';

export async function getStudentTopicMastery(tx: Prisma.TransactionClient, studentId: string) {
  const topics = await tx.topic.findMany({
    where: { courseId: MVP_COURSE_ID },
    orderBy: { name: 'asc' },
    select: {
      id: true,
      name: true,
      assessmentResults: {
        where: { studentId },
        orderBy: [{ evaluatedAt: 'desc' }, { id: 'desc' }],
        take: 1,
        select: { id: true, score: true, evaluatedAt: true },
      },
      lessons: {
        where: { isPublished: true },
        select: {
          id: true,
          quiz: {
            select: {
              attempts: {
                where: { studentId },
                orderBy: [{ submittedAt: 'desc' }, { id: 'desc' }],
                take: 1,
                select: { id: true, score: true, submittedAt: true },
              },
            },
          },
        },
      },
    },
  });

  const assessmentRows = topics.flatMap(({ id: topicId, assessmentResults }) =>
    assessmentResults.map((result) => ({ ...result, topicId })));
  const attemptRows = topics.flatMap(({ id: topicId, lessons }) => lessons.flatMap((lesson) =>
    lesson.quiz?.attempts.map((attempt) => ({ ...attempt, topicId, lessonId: lesson.id })) ?? []));
  return calculateTopicMastery(
    topics.map(({ id, name, lessons }) => ({ id, name, publishedLessonCount: lessons.length })),
    assessmentRows,
    attemptRows,
  );
}

export function getStudentTopicMasterySnapshot(prisma: PrismaService, studentId: string) {
  return prisma.$transaction((tx) => getStudentTopicMastery(tx, studentId), {
    isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
  });
}
