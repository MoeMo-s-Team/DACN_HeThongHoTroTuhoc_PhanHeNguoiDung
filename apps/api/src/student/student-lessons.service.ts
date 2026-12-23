import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuthUser } from '../auth/auth.service';
import { PrismaService } from '../prisma/prisma.service';
import { getStudentTopicMastery } from './student-topic-mastery.service';
import { classifyAssessmentScore, masteryResultView } from './student-dashboard.service';
import { StudentTasksService } from './student-tasks.service';
import { StudentQuizAttemptHistoryQueryDto } from './student-lessons.dto';

type Answer = { questionId: string; optionId: string };
type Option = { id: string; label: string };
const maxSerializationAttempts = 3;

function hasPrismaCode(error: unknown, code: string): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError
    ? error.code === code
    : typeof error === 'object' && error !== null && 'code' in error && error.code === code;
}

function forbidden() {
  return new ForbiddenException({ code: 'FORBIDDEN_RESOURCE', message: 'Không có quyền truy cập tài nguyên này.', details: null });
}

function notFound() {
  return new NotFoundException({ code: 'RESOURCE_NOT_FOUND', message: 'Không tìm thấy tài nguyên.', details: null });
}

function invalidAnswers() {
  return new BadRequestException({ code: 'VALIDATION_ERROR', message: 'Mỗi câu hỏi cần đúng một đáp án hợp lệ.', details: null });
}

function invalidQuizHistoryRange() {
  return new BadRequestException({ code: 'VALIDATION_ERROR', message: 'Khoảng thời gian không hợp lệ.', details: null });
}

function optionsOf(value: unknown): Option[] {
  if (!Array.isArray(value) || value.length < 2 || value.some((item) => typeof item !== 'object' || item === null
    || typeof item.id !== 'string' || typeof item.label !== 'string')) {
    throw new Error('Stored quiz options are invalid.');
  }
  return value as Option[];
}

@Injectable()
export class StudentLessonsService {
  constructor(private readonly prisma: PrismaService, private readonly tasks: StudentTasksService) {}

  private assertStudent(user: AuthUser) {
    if (user.role !== 'STUDENT') throw forbidden();
  }

  async list(user: AuthUser) {
    this.assertStudent(user);
    const lessons = await this.prisma.lesson.findMany({
      where: { isPublished: true },
      orderBy: { title: 'asc' },
      include: {
        topic: { select: { id: true, name: true, course: { select: { id: true, name: true } } } },
        quiz: { select: { id: true, attempts: { where: { studentId: user.id }, orderBy: { submittedAt: 'desc' }, take: 1, select: { score: true } } } },
      },
    });
    return { items: lessons.map(({ quiz, ...lesson }) => ({
      ...lesson,
      quizId: quiz?.id ?? null,
      status: quiz?.attempts.length ? 'COMPLETED' : 'NOT_STARTED',
      lastScore: quiz?.attempts.length ? Number(quiz.attempts[0].score) : null,
    })) };
  }

  async lesson(user: AuthUser, lessonId: string) {
    this.assertStudent(user);
    const lesson = await this.prisma.lesson.findFirst({
      where: { id: lessonId, isPublished: true },
      include: {
        topic: { select: { id: true, name: true, course: { select: { id: true, name: true } } } },
        quiz: { select: { id: true, title: true, attempts: { where: { studentId: user.id }, orderBy: { submittedAt: 'desc' }, select: { id: true, score: true, submittedAt: true } } } },
      },
    });
    if (!lesson) throw notFound();
    const { quiz, ...lessonFields } = lesson;
    const attempts = quiz?.attempts.map((attempt) => ({ ...attempt, score: Number(attempt.score) })) ?? [];
    return {
      ...lessonFields,
      quizId: quiz?.id ?? null,
      status: attempts.length ? 'COMPLETED' : 'NOT_STARTED',
      lastScore: attempts[0]?.score ?? null,
      quiz: quiz ? { id: quiz.id, title: quiz.title, attempts } : null,
    };
  }

  async quiz(user: AuthUser, lessonId: string) {
    this.assertStudent(user);
    const quiz = await this.prisma.quiz.findFirst({
      where: { lessonId, lesson: { isPublished: true } },
      include: { questions: { orderBy: { position: 'asc' }, select: { id: true, prompt: true, options: true, position: true } } },
    });
    if (!quiz) throw notFound();
    return { id: quiz.id, lessonId, title: quiz.title, questions: quiz.questions.map((question) => ({
      id: question.id, prompt: question.prompt, position: question.position, options: optionsOf(question.options),
    })) };
  }

  async submit(user: AuthUser, quizId: string, answers: Answer[]) {
    this.assertStudent(user);
    const quiz = await this.prisma.quiz.findUnique({
      where: { id: quizId },
      include: { lesson: { select: { isPublished: true, topic: { select: { id: true } } } }, questions: { orderBy: { position: 'asc' } } },
    });
    if (!quiz || !quiz.lesson.isPublished || !quiz.questions.length) throw notFound();
    const answerByQuestion = new Map(answers.map((answer) => [answer.questionId, answer.optionId]));
    if (answerByQuestion.size !== quiz.questions.length || answers.length !== quiz.questions.length
      || quiz.questions.some((question) => !answerByQuestion.has(question.id))) {
      throw invalidAnswers();
    }

    const review = quiz.questions.map((question) => {
      const options = optionsOf(question.options);
      const selectedOptionId = answerByQuestion.get(question.id)!;
      const selectedOption = options.find((option) => option.id === selectedOptionId);
      const correctOption = options.find((option) => option.id === question.correctOptionId);
      if (!selectedOption || !correctOption) throw invalidAnswers();
      return {
        questionId: question.id,
        prompt: question.prompt,
        selectedOptionId,
        selectedOptionLabel: selectedOption.label,
        correctOptionId: question.correctOptionId,
        correctOptionLabel: correctOption.label,
        isCorrect: selectedOptionId === question.correctOptionId,
        explanation: question.explanation,
      };
    });
    const correctAnswers = review.filter((item) => item.isCorrect).length;
    const score = Math.round(correctAnswers / review.length * 10000) / 100;
    for (let attemptNumber = 1; attemptNumber <= maxSerializationAttempts; attemptNumber += 1) {
      try {
        return await this.prisma.$transaction(async (tx) => {
          await tx.$queryRaw<Array<{ id: string }>>`SELECT "id" FROM "users" WHERE "id" = ${user.id}::uuid FOR UPDATE`;
          const attempt = await tx.quizAttempt.create({
            data: { studentId: user.id, quizId, correctAnswers, totalQuestions: review.length, score, review },
          });
          const topicMastery = (await getStudentTopicMastery(tx, user.id)).find((item) => item.topic.id === quiz.lesson.topic.id);
          if (!topicMastery) throw new Error('Submitted quiz did not contribute to Topic mastery.');
          const topicMasteryView = masteryResultView(topicMastery);
          if (classifyAssessmentScore(topicMastery.score) === 'GOOD') {
            await this.tasks.completeTasksForTopic(tx, user.id, topicMastery.topic.id);
          }
          return {
            id: attempt.id,
            totalQuestions: attempt.totalQuestions,
            correctAnswers: attempt.correctAnswers,
            score: Number(attempt.score),
            submittedAt: attempt.submittedAt,
            review: attempt.review,
            topicMastery: topicMasteryView,
          };
        }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
      } catch (error) {
        if (!hasPrismaCode(error, 'P2034') || attemptNumber === maxSerializationAttempts) throw error;
      }
    }

    throw new Error('Quiz submission exhausted serialization retries.');
  }

  async attempt(user: AuthUser, attemptId: string) {
    this.assertStudent(user);
    const attempt = await this.prisma.quizAttempt.findFirst({
      where: { id: attemptId, studentId: user.id },
      include: { quiz: { select: { title: true, lesson: { select: { id: true, title: true, topic: { select: { id: true } } } } } } },
    });
    if (!attempt) throw notFound();
    const topicMastery = (await this.prisma.$transaction((tx) => getStudentTopicMastery(tx, user.id), {
      isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
    })).find((item) => item.topic.id === attempt.quiz.lesson.topic.id);
    if (!topicMastery) throw new Error('Stored quiz attempt has no Topic mastery.');
    return {
      id: attempt.id,
      lesson: attempt.quiz.lesson,
      quizTitle: attempt.quiz.title,
      totalQuestions: attempt.totalQuestions,
      correctAnswers: attempt.correctAnswers,
      score: Number(attempt.score),
      submittedAt: attempt.submittedAt,
      review: attempt.review,
      topicMastery: masteryResultView(topicMastery),
    };
  }

  async quizHistory(user: AuthUser, filters: StudentQuizAttemptHistoryQueryDto) {
    this.assertStudent(user);
    const submittedFrom = filters.submittedFrom ? new Date(filters.submittedFrom) : null;
    const submittedTo = filters.submittedTo ? new Date(filters.submittedTo) : null;
    if (submittedFrom && submittedTo && submittedFrom > submittedTo) throw invalidQuizHistoryRange();

    const attempts = await this.prisma.quizAttempt.findMany({
      where: { studentId: user.id },
      orderBy: [{ submittedAt: 'desc' }, { id: 'desc' }],
      select: {
        id: true,
        quizId: true,
        score: true,
        submittedAt: true,
        quiz: { select: { lesson: { select: { id: true, title: true } } } },
      },
    });
    const lessons = [...new Map(attempts.map(({ quiz }) => [quiz.lesson.id, { id: quiz.lesson.id, title: quiz.lesson.title }])).values()];
    const remainingAttemptNumbers = new Map<string, number>();
    for (const attempt of attempts) remainingAttemptNumbers.set(attempt.quizId, (remainingAttemptNumbers.get(attempt.quizId) ?? 0) + 1);

    const items = attempts.map((attempt) => {
      const attemptNumber = remainingAttemptNumbers.get(attempt.quizId)!;
      remainingAttemptNumbers.set(attempt.quizId, attemptNumber - 1);
      return {
        id: attempt.id,
        lessonId: attempt.quiz.lesson.id,
        lessonTitle: attempt.quiz.lesson.title,
        attemptNumber,
        score: Number(attempt.score),
        submittedAt: attempt.submittedAt,
        classification: classifyAssessmentScore(attempt.score),
      };
    }).filter((attempt) => (!filters.lessonId || attempt.lessonId === filters.lessonId)
      && (!submittedFrom || attempt.submittedAt >= submittedFrom)
      && (!submittedTo || attempt.submittedAt <= submittedTo)
      && (!filters.classification || attempt.classification === filters.classification));

    return { items, lessons };
  }
}
