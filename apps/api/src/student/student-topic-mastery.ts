import { Prisma } from '@prisma/client';

export type MasteryTopic = { id: string; name: string; publishedLessonCount: number };
export type MasteryAssessment = { id: string; topicId: string; score: Prisma.Decimal; evaluatedAt: Date };
export type MasteryQuizAttempt = { id: string; topicId: string; lessonId: string; score: Prisma.Decimal; submittedAt: Date };

export type TopicMastery = {
  topic: { id: string; name: string };
  score: Prisma.Decimal;
  evaluatedAt: Date;
  assessmentScore: Prisma.Decimal | null;
  quizAverageScore: Prisma.Decimal | null;
  completedLessons: number;
  totalLessons: number;
};

function newest<T extends { id: string }>(left: T, right: T, date: (value: T) => Date): T {
  const timeDifference = date(left).getTime() - date(right).getTime();
  return timeDifference === 0 ? (left.id.localeCompare(right.id) > 0 ? left : right) : (timeDifference > 0 ? left : right);
}

export function calculateTopicMastery(
  topics: readonly MasteryTopic[],
  assessments: readonly MasteryAssessment[],
  attempts: readonly MasteryQuizAttempt[],
): TopicMastery[] {
  return topics.flatMap((topic) => {
    const assessment = assessments.filter((item) => item.topicId === topic.id)
      .reduce<MasteryAssessment | null>((latest, item) => latest ? newest(latest, item, (value) => value.evaluatedAt) : item, null);
    const latestByLesson = new Map<string, MasteryQuizAttempt>();
    for (const item of attempts) {
      if (item.topicId !== topic.id) continue;
      const previous = latestByLesson.get(item.lessonId);
      latestByLesson.set(item.lessonId, previous ? newest(previous, item, (value) => value.submittedAt) : item);
    }
    const lessonAttempts = [...latestByLesson.values()];
    if (!assessment && lessonAttempts.length === 0) return [];

    const quizTotal = lessonAttempts.reduce((sum, item) => sum.add(item.score), new Prisma.Decimal(0));
    const quizAverageScore = lessonAttempts.length ? quizTotal.dividedBy(lessonAttempts.length) : null;
    const score = assessment && quizAverageScore
      ? assessment.score.mul('0.30').add(quizAverageScore.mul('0.70'))
      : assessment?.score ?? quizAverageScore!;
    const quizEvaluatedAt = lessonAttempts.reduce<Date | null>((latest, item) => !latest || item.submittedAt > latest ? item.submittedAt : latest, null);

    return [{
      topic: { id: topic.id, name: topic.name },
      score,
      evaluatedAt: assessment && quizEvaluatedAt
        ? new Date(Math.max(assessment.evaluatedAt.getTime(), quizEvaluatedAt.getTime()))
        : assessment?.evaluatedAt ?? quizEvaluatedAt!,
      assessmentScore: assessment?.score ?? null,
      quizAverageScore,
      completedLessons: lessonAttempts.length,
      totalLessons: topic.publishedLessonCount,
    }];
  });
}
