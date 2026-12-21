import { Prisma } from '@prisma/client';
import { calculateTopicMastery } from './student-topic-mastery';

const topic = { id: 'topic-a', name: 'Databases', publishedLessonCount: 3 };
const assessment = (score: string, evaluatedAt: string, id = 'a') => ({ topicId: topic.id, score: new Prisma.Decimal(score), evaluatedAt: new Date(evaluatedAt), id });
const attempt = (lessonId: string, score: string, submittedAt: string, id: string) => ({ topicId: topic.id, lessonId, score: new Prisma.Decimal(score), submittedAt: new Date(submittedAt), id });

describe('calculateTopicMastery', () => {
  it('weights latest AssessmentResult and one latest attempt per distinct Lesson', () => {
    const [result] = calculateTopicMastery([topic], [
      assessment('80', '2026-01-02T00:00:00Z'), assessment('10', '2026-01-01T00:00:00Z'),
    ], [
      attempt('lesson-1', '100', '2026-01-01T00:00:00Z', 'old'),
      attempt('lesson-1', '60', '2026-01-02T00:00:00Z', 'new'),
      attempt('lesson-2', '80', '2026-01-01T00:00:00Z', 'only'),
    ]);

    expect(result.score.equals(new Prisma.Decimal('73'))).toBe(true);
    expect(result.assessmentScore?.equals(new Prisma.Decimal(80))).toBe(true);
    expect(result.quizAverageScore?.equals(new Prisma.Decimal(70))).toBe(true);
    expect(result).toMatchObject({ completedLessons: 2, totalLessons: 3 });
  });

  it('calculates 82 from AssessmentResult 40 and Quiz average 100', () => {
    const [result] = calculateTopicMastery([topic], [assessment('40', '2026-01-02T00:00:00Z')], [
      attempt('lesson-1', '100', '2026-01-02T00:00:00Z', 'latest'),
    ]);

    expect(result.score.equals(new Prisma.Decimal('82'))).toBe(true);
    expect(result.assessmentScore?.equals(new Prisma.Decimal('40'))).toBe(true);
    expect(result.quizAverageScore?.equals(new Prisma.Decimal('100'))).toBe(true);
  });

  it('uses either available source and leaves missing Topics unassessed', () => {
    const topics = [topic, { ...topic, id: 'topic-b', name: 'Algorithms', publishedLessonCount: 1 }, { ...topic, id: 'topic-c', name: 'Testing' }];
    const results = calculateTopicMastery(topics, [assessment('61.25', '2026-01-01T00:00:00Z')], [
      { ...attempt('lesson-3', '90', '2026-01-01T00:00:00Z', 'quiz-b'), topicId: 'topic-b' },
    ]);

    expect(results).toHaveLength(2);
    expect(results[0].score.equals(new Prisma.Decimal('61.25'))).toBe(true);
    expect(results[1].score.equals(new Prisma.Decimal('90'))).toBe(true);
  });

  it('uses id as deterministic tie-breaker and does not mix unrelated Topics', () => {
    const results = calculateTopicMastery([topic], [
      assessment('95', '2026-01-01T00:00:00Z', 'a'), assessment('55', '2026-01-01T00:00:00Z', 'z'),
    ], [
      attempt('lesson-1', '100', '2026-01-01T00:00:00Z', 'a'), attempt('lesson-1', '40', '2026-01-01T00:00:00Z', 'z'),
      { ...attempt('lesson-x', '0', '2026-01-02T00:00:00Z', 'other'), topicId: 'topic-other' },
    ]);

    expect(results[0].score.equals(new Prisma.Decimal('44.5'))).toBe(true);
    expect(results[0].completedLessons).toBe(1);
  });
});
