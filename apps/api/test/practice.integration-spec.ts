import { randomUUID } from 'node:crypto';
import { ValidationPipe } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { MVP_COURSE_ID } from '../src/common/mvp-course';
import { getStudentTopicMasterySnapshot } from '../src/student/student-topic-mastery.service';

describe('CP011 practice recommendations (PostgreSQL)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let teacherToken: string;
  let studentToken: string;
  let otherToken: string;
  const teacher = randomUUID();
  const student = randomUUID();
  const other = randomUUID();
  const classId = randomUUID();
  const topic = randomUUID();
  const course = randomUUID();
  const lessonId = randomUUID();
  const lessonQuizId = randomUUID();
  const base = `/api/v1/teacher/classes/${classId}/practice-recommendations`;
  const sbase = '/api/v1/student/practice-recommendations';
  const quiz = {
    title: 'Practice',
    questions: [
      {
        id: 'q1',
        type: 'MULTIPLE',
        prompt: 'Pick A B',
        options: ['A', 'B', 'C', 'D'].map((id) => ({ id, text: id })),
        correctOptionIds: ['A', 'B'],
        explanation: 'A and B',
      },
      {
        id: 'q2',
        type: 'SINGLE',
        prompt: 'Pick C',
        options: ['A', 'B', 'C', 'D'].map((id) => ({ id, text: id })),
        correctOptionIds: ['C'],
        explanation: 'C',
      },
    ],
  };
  const body = () => ({
    requestId: randomUUID(),
    studentId: student,
    topicId: topic,
    title: 'Review SQL',
    instructions: 'Read, practice and quiz',
    lessonId: null,
    selectedQuizId: null,
    quizMode: 'CUSTOM',
    customQuiz: quiz,
    expectedMinutes: 30,
    targetDate: '2027-01-10',
  });

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication<NestExpressApplication>({ bodyParser: false });
    app.useBodyParser('json', { limit: '4mb' });
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }),
    );
    await app.init();
    prisma = app.get(PrismaService);
    await prisma.user.createMany({
      data: [
        {
          id: teacher,
          fullName: 'Practice Teacher',
          email: `${teacher}@test.invalid`,
          role: 'TEACHER',
          passwordHash: 'unused',
        },
        {
          id: student,
          fullName: 'Practice Student',
          email: `${student}@test.invalid`,
          role: 'STUDENT',
          passwordHash: 'unused',
        },
        {
          id: other,
          fullName: 'Other Student',
          email: `${other}@test.invalid`,
          role: 'STUDENT',
          passwordHash: 'unused',
        },
      ],
    });
    await prisma.class.create({
      data: {
        id: classId,
        name: 'Practice Class',
        teacherId: teacher,
        members: { create: { studentId: student } },
      },
    });
    await prisma.course.create({
      data: {
        id: course,
        name: 'Practice Course',
        topics: { create: { id: topic, name: 'Practice Topic' } },
      },
    });
    await prisma.lesson.create({
      data: {
        id: lessonId,
        topicId: topic,
        title: 'SQL practice lesson',
        description: 'Review JOIN',
        expectedMinutes: 25,
        theoryContent: 'Theory',
        exampleContent: 'Example',
        quiz: {
          create: {
            id: lessonQuizId,
            title: 'Lesson quiz',
            questions: {
              create: {
                prompt: 'Pick A',
                options: [
                  { id: 'A', label: 'A' },
                  { id: 'B', label: 'B' },
                ],
                correctOptionId: 'A',
                explanation: 'A',
                position: 1,
              },
            },
          },
        },
      },
    });
    const jwt = app.get(JwtService);
    [teacherToken, studentToken, otherToken] = await Promise.all(
      [teacher, student, other].map((sub) =>
        jwt.signAsync({ sub }, { algorithm: 'HS256', expiresIn: '2h' }),
      ),
    );
  });
  afterAll(async () => {
    if (prisma) {
      const tables = await prisma.$queryRaw<
        Array<{ name: string | null }>
      >`SELECT to_regclass('practice_recommendations')::text AS name`;
      if (tables[0]?.name)
        await prisma.$executeRaw`DELETE FROM practice_recommendations WHERE class_id = ${classId}::uuid`;
      await prisma.temporaryContext.deleteMany({ where: { ownerUserId: teacher } });
      await prisma.classAnalysisReport.deleteMany({ where: { classId } });
      await prisma.quizAttempt.deleteMany({ where: { studentId: student } });
      await prisma.quizQuestion.deleteMany({ where: { quizId: lessonQuizId } });
      await prisma.quiz.deleteMany({ where: { id: lessonQuizId } });
      await prisma.lesson.deleteMany({ where: { id: lessonId } });
      await prisma.classMember.deleteMany({ where: { classId } });
      await prisma.class.deleteMany({ where: { id: classId } });
      await prisma.topic.deleteMany({ where: { id: topic } });
      await prisma.course.deleteMany({ where: { id: course } });
      await prisma.user.deleteMany({ where: { id: { in: [teacher, student, other] } } });
    }
    await app?.close();
  });

  it('filters Teacher follow-up across published custom attempts and confirmations without changing Student list contract', async () => {
    const marker = `Followup ${randomUUID()}`;
    const attempted = await publish({ title: marker });
    const confirmed = await publish({ title: marker });
    const withoutQuiz = await publish({ title: marker, quizMode: 'NONE' });
    await request(app.getHttpServer()).post(base).auth(teacherToken, { type: 'bearer' })
      .send({ ...body(), title: marker }).expect(201);
    await request(app.getHttpServer()).post(`${sbase}/${attempted.id}/quiz-attempts`)
      .auth(studentToken, { type: 'bearer' }).send({ requestId: randomUUID(), answers: [
        { questionId: 'q1', optionIds: ['A', 'B'] }, { questionId: 'q2', optionIds: ['C'] },
      ] }).expect(201);
    await request(app.getHttpServer()).post(`${sbase}/${confirmed.id}/complete`)
      .auth(studentToken, { type: 'bearer' }).expect(200);
    const expected = [
      ['AWAITING_CONFIRMATION', [attempted.id, withoutQuiz.id]],
      ['CUSTOM_NOT_ATTEMPTED', [confirmed.id]],
      ['CONFIRMED', [confirmed.id]],
    ] as const;
    for (const [followUp, ids] of expected) {
      const response = await request(app.getHttpServer()).get(base)
        .query({ q: marker, followUp, page: 1, limit: 1 })
        .auth(teacherToken, { type: 'bearer' }).expect(200);
      expect(response.body.meta.total).toBe(ids.length);
      const all = await request(app.getHttpServer()).get(base)
        .query({ q: marker, followUp, page: 1, limit: 10 })
        .auth(teacherToken, { type: 'bearer' }).expect(200);
      expect(all.body.items.map((row: { id: string }) => row.id).sort()).toEqual([...ids].sort());
    }
    const combined = await request(app.getHttpServer()).get(base)
      .query({ q: marker, followUp: 'CONFIRMED', status: 'PUBLISHED', topicId: topic, studentId: student })
      .auth(teacherToken, { type: 'bearer' }).expect(200);
    expect(combined.body.meta.total).toBe(1);
    expect(combined.body.items[0].id).toBe(confirmed.id);
    const incompatible = await request(app.getHttpServer()).get(base)
      .query({ q: marker, followUp: 'CONFIRMED', status: 'DRAFT', topicId: topic, studentId: student })
      .auth(teacherToken, { type: 'bearer' }).expect(200);
    expect(incompatible.body.meta.total).toBe(0);
    expect(incompatible.body.items).toEqual([]);
    await request(app.getHttpServer()).get(base).query({ followUp: 'CONFIRMED' })
      .auth(otherToken, { type: 'bearer' }).expect(403);
    await request(app.getHttpServer()).get(base).query({ q: marker, followUp: 'UNKNOWN' })
      .auth(teacherToken, { type: 'bearer' }).expect(400);
    await request(app.getHttpServer()).get(sbase).query({ followUp: 'CONFIRMED' })
      .auth(studentToken, { type: 'bearer' }).expect(400);
    const unchanged = await request(app.getHttpServer()).get(base).query({ q: marker })
      .auth(teacherToken, { type: 'bearer' }).expect(200);
    expect(unchanged.body.meta.total).toBe(4);
  });

  it('shows Teacher history of every custom retake without inflating transport retries or leaking private fields', async () => {
    const row = await publish();
    const historyPath = `${base}/${row.id}/quiz-attempts`;
    const answers = [
      { questionId: 'q1', optionIds: ['A', 'B'] },
      { questionId: 'q2', optionIds: ['D'] },
    ];
    const submissions: Array<{ id: string; score: number; correctAnswers: number; totalQuestions: number }> = [];
    for (let index = 0; index < 3; index++) {
      const input = { requestId: randomUUID(), answers: index === 0 ? answers : [answers[0], { questionId: 'q2', optionIds: ['C'] }] };
      const result = await request(app.getHttpServer()).post(`${sbase}/${row.id}/quiz-attempts`)
        .auth(studentToken, { type: 'bearer' }).send(input).expect(201);
      submissions.push(result.body);
      const replay = await request(app.getHttpServer()).post(`${sbase}/${row.id}/quiz-attempts`)
        .auth(studentToken, { type: 'bearer' }).send(input).expect(201);
      expect(replay.body.id).toBe(result.body.id);
      // Staged fixture times make ordering independent of wall-clock resolution.
      await prisma.practiceQuizAttempt.update({ where: { id: result.body.id }, data: { submittedAt: new Date(Date.parse(row.publishedAt) + (index + 1) * 1000) } });
    }
    expect(submissions.map(({ score }) => score)).toEqual([50, 100, 100]);
    const another = await publish();
    await request(app.getHttpServer()).post(`${sbase}/${another.id}/quiz-attempts`)
      .auth(studentToken, { type: 'bearer' }).send({ requestId: randomUUID(), answers }).expect(201);
    const before = await prisma.practiceQuizAttempt.findMany({ where: { recommendationId: row.id }, orderBy: { id: 'asc' } });
    const first = await request(app.getHttpServer()).get(`${historyPath}?page=1&limit=2`)
      .auth(teacherToken, { type: 'bearer' }).expect(200);
    expect(first.body.meta).toEqual({ page: 1, limit: 2, total: 3, totalPages: 2 });
    expect(first.body.items).toEqual([
      { id: submissions[2].id, attemptNumber: 3, score: 100, correctAnswers: 2, totalQuestions: 2, submittedAt: new Date(Date.parse(row.publishedAt) + 3000).toISOString() },
      { id: submissions[1].id, attemptNumber: 2, score: 100, correctAnswers: 2, totalQuestions: 2, submittedAt: new Date(Date.parse(row.publishedAt) + 2000).toISOString() },
    ]);
    expect(Object.keys(first.body.items[0]).sort()).toEqual(['attemptNumber', 'correctAnswers', 'id', 'score', 'submittedAt', 'totalQuestions']);
    expect(first.body.items[0].submittedAt).toBe(new Date(Date.parse(row.publishedAt) + 3000).toISOString());
    const second = await request(app.getHttpServer()).get(`${historyPath}?page=2&limit=2`)
      .auth(teacherToken, { type: 'bearer' }).expect(200);
    expect(second.body.items).toEqual([expect.objectContaining({ id: submissions[0].id, attemptNumber: 1, score: 50 })]);
    const huge = await request(app.getHttpServer()).get(`${historyPath}?page=9007199254740991&limit=100`)
      .auth(teacherToken, { type: 'bearer' }).expect(200);
    expect(huge.body.items).toEqual([]);
    expect(huge.body.meta.total).toBe(3);
    await request(app.getHttpServer()).get(`${historyPath}?page=0`).auth(teacherToken, { type: 'bearer' }).expect(400);
    await request(app.getHttpServer()).get(`${historyPath}?limit=101`).auth(teacherToken, { type: 'bearer' }).expect(400);
    await request(app.getHttpServer()).get(historyPath).expect(401);
    await request(app.getHttpServer()).get(historyPath).auth(studentToken, { type: 'bearer' }).expect(403);
    expect(await prisma.practiceQuizAttempt.findMany({ where: { recommendationId: row.id }, orderBy: { id: 'asc' } })).toEqual(before);
    const latest = await request(app.getHttpServer()).get(`${base}/${row.id}`).auth(teacherToken, { type: 'bearer' }).expect(200);
    expect(latest.body.latestScore).toBe(100);
  });

  it('retires shared legacy lesson links without changing actual lesson attempt history', async () => {
    const first = await publish({ quizMode: 'NONE' });
    const second = await publish({ quizMode: 'CUSTOM' });
    for (const row of [first, second]) {
      await prisma.practiceRecommendation.update({
        where: { id: row.id },
        data: { quizMode: 'LESSON', lessonId, selectedQuizId: lessonQuizId },
      });
    }
    const assertRetired = async () => {
      for (const row of [first, second]) {
        const detail = await request(app.getHttpServer()).get(`${base}/${row.id}`).auth(teacherToken, { type: 'bearer' }).expect(200);
        expect(detail.body).toMatchObject({ quizMode: 'LESSON', lessonId, selectedQuizId: lessonQuizId, latestScore: null });
        const history = await request(app.getHttpServer()).get(`${base}/${row.id}/quiz-attempts`).auth(teacherToken, { type: 'bearer' }).expect(200);
        expect(history.body.items).toEqual([]);
        expect(history.body.meta.total).toBe(0);
      }
      const list = await request(app.getHttpServer()).get(base).auth(teacherToken, { type: 'bearer' }).expect(200);
      for (const row of [first, second]) expect(list.body.items.find((item: { id: string }) => item.id === row.id).latestScore).toBeNull();
    };
    await assertRetired();
    await prisma.quizAttempt.create({ data: { studentId: student, quizId: lessonQuizId, score: 100, correctAnswers: 1, totalQuestions: 1, review: [] } });
    const before = await prisma.quizAttempt.findMany({ where: { studentId: student, quizId: lessonQuizId } });
    await assertRetired();
    expect(await prisma.quizAttempt.findMany({ where: { studentId: student, quizId: lessonQuizId } })).toEqual(before);
  });

  it('rejects lesson authoring and requires explicit conversion of a legacy READY draft', async () => {
    for (const patch of [{ quizMode: 'LESSON' }, { lessonId }, { selectedQuizId: lessonQuizId }]) {
      await request(app.getHttpServer()).post(base).auth(teacherToken, { type: 'bearer' })
        .send({ ...body(), ...patch }).expect(400);
    }
    const fresh = await request(app.getHttpServer()).post(base).auth(teacherToken, { type: 'bearer' })
      .send(body()).expect(201);
    const ready = await request(app.getHttpServer()).patch(`${base}/${fresh.body.id}`)
      .auth(teacherToken, { type: 'bearer' }).send({ version: fresh.body.version, status: 'READY' }).expect(200);
    await prisma.practiceRecommendation.update({ where: { id: ready.body.id }, data: { quizMode: 'LESSON', lessonId, selectedQuizId: lessonQuizId } });
    await request(app.getHttpServer()).post(`${base}/${ready.body.id}/publish`)
      .auth(teacherToken, { type: 'bearer' }).send({ version: ready.body.version }).expect(400);
    const draft = await request(app.getHttpServer()).patch(`${base}/${ready.body.id}`)
      .auth(teacherToken, { type: 'bearer' }).send({ version: ready.body.version, status: 'DRAFT' }).expect(200);
    expect(draft.body).toMatchObject({ quizMode: 'LESSON', lessonId, selectedQuizId: lessonQuizId });
    await request(app.getHttpServer()).patch(`${base}/${ready.body.id}`)
      .auth(teacherToken, { type: 'bearer' }).send({ version: draft.body.version, status: 'READY' }).expect(400);
    const converted = await request(app.getHttpServer()).patch(`${base}/${ready.body.id}`)
      .auth(teacherToken, { type: 'bearer' }).send({ version: draft.body.version, quizMode: 'NONE', lessonId: null, selectedQuizId: null }).expect(200);
    expect(converted.body).toMatchObject({ quizMode: 'NONE', lessonId: null, selectedQuizId: null });
    const cleanReady = await request(app.getHttpServer()).patch(`${base}/${ready.body.id}`)
      .auth(teacherToken, { type: 'bearer' }).send({ version: converted.body.version, status: 'READY' }).expect(200);
    await request(app.getHttpServer()).post(`${base}/${ready.body.id}/publish`)
      .auth(teacherToken, { type: 'bearer' }).send({ version: cleanReady.body.version }).expect(200);
  });

  it.each(['NONE', 'CUSTOM'])('clears stale lesson references on an explicit %s draft save', async (quizMode) => {
    const created = await request(app.getHttpServer()).post(base).auth(teacherToken, { type: 'bearer' })
      .send({ ...body(), quizMode }).expect(201);
    await prisma.practiceRecommendation.update({ where: { id: created.body.id }, data: { lessonId, selectedQuizId: lessonQuizId } });
    const stale = await request(app.getHttpServer()).get(`${base}/${created.body.id}`)
      .auth(teacherToken, { type: 'bearer' }).expect(200);
    expect(stale.body).toMatchObject({ quizMode, lessonId, selectedQuizId: lessonQuizId });
    const saved = await request(app.getHttpServer()).patch(`${base}/${created.body.id}`)
      .auth(teacherToken, { type: 'bearer' }).send({ version: stale.body.version, lessonId: null, selectedQuizId: null }).expect(200);
    expect(saved.body).toMatchObject({ quizMode, lessonId: null, selectedQuizId: null });
  });

  it('keeps custom attempts and completion isolated from populated mastery, then updates mastery through the lesson quiz', async () => {
    const isolatedTopic = randomUUID();
    const isolatedLesson = randomUUID();
    const isolatedQuiz = randomUUID();
    const questionId = randomUUID();
    const planId = randomUUID();
    const taskId = randomUUID();
    const existingCourse = await prisma.course.findUnique({ where: { id: MVP_COURSE_ID } });
    try {
      if (!existingCourse) await prisma.course.create({ data: { id: MVP_COURSE_ID, name: 'MVP isolation course' } });
      await prisma.topic.create({ data: { id: isolatedTopic, courseId: MVP_COURSE_ID, name: `Isolation ${isolatedTopic}` } });
      await prisma.lesson.create({ data: {
        id: isolatedLesson, topicId: isolatedTopic, title: 'Mastery lesson', description: '', theoryContent: '', exampleContent: '',
        quiz: { create: { id: isolatedQuiz, title: 'Mastery quiz', questions: { create: {
          id: questionId, prompt: 'Correct option?', options: [{ id: 'A', label: 'A' }, { id: 'B', label: 'B' }], correctOptionId: 'A', explanation: '', position: 1,
        } } } },
      } });
      await prisma.assessmentResult.create({ data: { studentId: student, topicId: isolatedTopic, score: 40, evaluatedAt: new Date() } });
      await prisma.quizAttempt.create({ data: { studentId: student, quizId: isolatedQuiz, score: 0, correctAnswers: 0, totalQuestions: 1, review: [] } });
      await prisma.studyPlan.create({ data: {
        id: planId, studentId: student, title: 'Isolation plan', goal: 'Review', availableMinutesPerWeek: 60,
        startDate: new Date('2026-12-01'), endDate: new Date('2027-02-01'), status: 'ACTIVE',
      } });
      await prisma.studyTask.create({ data: {
        id: taskId, studyPlanId: planId, topicId: isolatedTopic, title: 'Review topic', goal: 'Master topic', expectedMinutes: 30,
        dueDate: new Date('2027-01-10'), priority: 'MEDIUM', status: 'TODO',
      } });
      const row = await publish({ topicId: isolatedTopic });
      const beforeMastery = (await getStudentTopicMasterySnapshot(prisma, student)).find((item) => item.topic.id === isolatedTopic);
      const beforeAssessment = await prisma.assessmentResult.findMany({ where: { studentId: student, topicId: isolatedTopic } });
      const beforeLessonAttempts = await prisma.quizAttempt.findMany({ where: { studentId: student, quizId: isolatedQuiz } });
      const beforeTask = await prisma.studyTask.findUniqueOrThrow({ where: { id: taskId } });
      const submission = { requestId: randomUUID(), answers: [
        { questionId: 'q1', optionIds: ['A', 'B'] }, { questionId: 'q2', optionIds: ['C'] },
      ] };
      const first = await request(app.getHttpServer()).post(`${sbase}/${row.id}/quiz-attempts`)
        .auth(studentToken, { type: 'bearer' }).send(submission).expect(201);
      expect(first.body.score).toBe(100);
      const retry = await request(app.getHttpServer()).post(`${sbase}/${row.id}/quiz-attempts`)
        .auth(studentToken, { type: 'bearer' }).send(submission).expect(201);
      expect(retry.body.id).toBe(first.body.id);
      await request(app.getHttpServer()).post(`${sbase}/${row.id}/quiz-attempts`)
        .auth(studentToken, { type: 'bearer' }).send({ ...submission, requestId: randomUUID() }).expect(201);
      const history = await request(app.getHttpServer()).get(`${base}/${row.id}/quiz-attempts`)
        .auth(teacherToken, { type: 'bearer' }).expect(200);
      expect(history.body.meta.total).toBe(2);
      await request(app.getHttpServer()).post(`${sbase}/${row.id}/complete`).auth(studentToken, { type: 'bearer' }).expect(200);
      expect((await getStudentTopicMasterySnapshot(prisma, student)).find((item) => item.topic.id === isolatedTopic)).toEqual(beforeMastery);
      expect(await prisma.assessmentResult.findMany({ where: { studentId: student, topicId: isolatedTopic } })).toEqual(beforeAssessment);
      expect(await prisma.quizAttempt.findMany({ where: { studentId: student, quizId: isolatedQuiz } })).toEqual(beforeLessonAttempts);
      expect(await prisma.studyTask.findUniqueOrThrow({ where: { id: taskId } })).toEqual(beforeTask);
      const actual = await request(app.getHttpServer()).post(`/api/v1/student/quizzes/${isolatedQuiz}/attempts`)
        .auth(studentToken, { type: 'bearer' }).send({ answers: [{ questionId, optionId: 'A' }] }).expect(201);
      expect(actual.body.topicMastery.score).toBe(82);
      expect(await prisma.quizAttempt.count({ where: { studentId: student, quizId: isolatedQuiz } })).toBe(2);
      expect((await prisma.studyTask.findUniqueOrThrow({ where: { id: taskId } })).status).toBe('COMPLETED');
      expect(await prisma.assessmentResult.findMany({ where: { studentId: student, topicId: isolatedTopic } })).toEqual(beforeAssessment);
    } finally {
      await prisma.practiceRecommendation.deleteMany({ where: { topicId: isolatedTopic, teacherId: teacher } });
      await prisma.studyTask.deleteMany({ where: { studyPlanId: planId } });
      await prisma.studyPlan.deleteMany({ where: { id: planId } });
      await prisma.quizAttempt.deleteMany({ where: { studentId: student, quizId: isolatedQuiz } });
      await prisma.assessmentResult.deleteMany({ where: { studentId: student, topicId: isolatedTopic } });
      await prisma.quizQuestion.deleteMany({ where: { quizId: isolatedQuiz } });
      await prisma.quiz.deleteMany({ where: { id: isolatedQuiz } });
      await prisma.lesson.deleteMany({ where: { id: isolatedLesson } });
      await prisma.topic.deleteMany({ where: { id: isolatedTopic } });
      if (!existingCourse) await prisma.course.delete({ where: { id: MVP_COURSE_ID } });
    }
  });

  it('protects Teacher history by author and current class assignment while retaining historical access after departure', async () => {
    const row = await publish();
    const historyPath = `${base}/${row.id}/quiz-attempts`;
    const draft = await request(app.getHttpServer()).post(base).auth(teacherToken, { type: 'bearer' }).send(body()).expect(201);
    await request(app.getHttpServer()).get(`${base}/${randomUUID()}/quiz-attempts`).auth(studentToken, { type: 'bearer' }).expect(403);
    const draftHistory = await request(app.getHttpServer()).get(`${base}/${draft.body.id}/quiz-attempts`).auth(teacherToken, { type: 'bearer' }).expect(200);
    expect(draftHistory.body.items).toEqual([]);
    const ready = await request(app.getHttpServer()).patch(`${base}/${draft.body.id}`).auth(teacherToken, { type: 'bearer' }).send({ version: draft.body.version, status: 'READY' }).expect(200);
    const none = await publish({ quizMode: 'NONE' });
    for (const id of [ready.body.id, none.id]) {
      const empty = await request(app.getHttpServer()).get(`${base}/${id}/quiz-attempts`).auth(teacherToken, { type: 'bearer' }).expect(200);
      expect(empty.body.items).toEqual([]);
      expect(empty.body.meta.total).toBe(0);
    }
    await request(app.getHttpServer()).post(`${sbase}/${row.id}/quiz-attempts`).auth(studentToken, { type: 'bearer' })
      .send({ requestId: randomUUID(), answers: [{ questionId: 'q1', optionIds: ['A', 'B'] }, { questionId: 'q2', optionIds: ['C'] }] }).expect(201);
    const otherClass = randomUUID();
    await prisma.class.create({ data: { id: otherClass, name: 'Other owned class', teacherId: teacher } });
    try {
      await request(app.getHttpServer()).get(`/api/v1/teacher/classes/${otherClass}/practice-recommendations/${row.id}/quiz-attempts`).auth(teacherToken, { type: 'bearer' }).expect(403);
    } finally { await prisma.class.delete({ where: { id: otherClass } }); }
    await request(app.getHttpServer()).get(`${base}/${randomUUID()}/quiz-attempts`).auth(teacherToken, { type: 'bearer' }).expect(404);
    try {
      await prisma.classMember.delete({ where: { classId_studentId: { classId, studentId: student } } });
      const retained = await request(app.getHttpServer()).get(historyPath).auth(teacherToken, { type: 'bearer' }).expect(200);
      expect(retained.body.meta.total).toBe(1);
      expect(retained.body.items[0].score).toBe(100);
    } finally { await prisma.classMember.create({ data: { classId, studentId: student } }); }
    try {
      await prisma.user.update({ where: { id: other }, data: { role: 'TEACHER' } });
      await request(app.getHttpServer()).get(historyPath).auth(otherToken, { type: 'bearer' }).expect(403);
      await prisma.class.update({ where: { id: classId }, data: { teacherId: other } });
      await request(app.getHttpServer()).get(historyPath).auth(teacherToken, { type: 'bearer' }).expect(403);
      await request(app.getHttpServer()).get(historyPath).auth(otherToken, { type: 'bearer' }).expect(403);
    } finally {
      await prisma.class.update({ where: { id: classId }, data: { teacherId: teacher } });
      await prisma.user.update({ where: { id: other }, data: { role: 'STUDENT' } });
    }
    try {
      await prisma.user.update({ where: { id: teacher }, data: { status: 'DISABLED' } });
      await request(app.getHttpServer()).get(historyPath).auth(teacherToken, { type: 'bearer' }).expect(403);
    } finally { await prisma.user.update({ where: { id: teacher }, data: { status: 'ACTIVE' } }); }
  });

  it('supports private authoring, publication, idempotent quiz submission and self-confirmation', async () => {
    const input = body();
    const created = await request(app.getHttpServer())
      .post(base)
      .auth(teacherToken, { type: 'bearer' })
      .send(input)
      .expect(201);
    const id = created.body.id;
    const replay = await request(app.getHttpServer())
      .post(base)
      .auth(teacherToken, { type: 'bearer' })
      .send(input)
      .expect(201);
    expect(replay.body.id).toBe(id);
    await request(app.getHttpServer())
      .post(base)
      .auth(teacherToken, { type: 'bearer' })
      .send({ ...input, title: 'changed' })
      .expect(409);
    await request(app.getHttpServer())
      .get(`${sbase}/${id}`)
      .auth(studentToken, { type: 'bearer' })
      .expect(403);
    const pdf = Buffer.from('%PDF-1.4\npractice\n%%EOF');
    await request(app.getHttpServer())
      .put(`${base}/${id}/attachment`)
      .auth(teacherToken, { type: 'bearer' })
      .attach('file', pdf, 'practice.pdf')
      .expect(200);
    const draft = await request(app.getHttpServer())
      .get(`${base}/${id}`)
      .auth(teacherToken, { type: 'bearer' })
      .expect(200);
    const ready = await request(app.getHttpServer())
      .patch(`${base}/${id}`)
      .auth(teacherToken, { type: 'bearer' })
      .send({ version: draft.body.version, status: 'READY' })
      .expect(200);
    await request(app.getHttpServer())
      .post(`${base}/${id}/publish`)
      .auth(teacherToken, { type: 'bearer' })
      .send({ version: ready.body.version })
      .expect(200);
    const received = await request(app.getHttpServer())
      .get(`${sbase}/${id}`)
      .auth(studentToken, { type: 'bearer' })
      .expect(200);
    expect(JSON.stringify(received.body)).not.toContain('correctOptionIds');
    expect(JSON.stringify(received.body)).not.toContain('explanation');
    expect(received.body).not.toHaveProperty('sourceReportId');
    expect(received.body.lessonId).toBeNull();
    expect(received.body.attachment.filename).toBe('practice.pdf');
    expect(received.body.instructions).toBe('Read, practice and quiz');
    await request(app.getHttpServer())
      .get(`${sbase}/${id}`)
      .auth(otherToken, { type: 'bearer' })
      .expect(403);
    await request(app.getHttpServer())
      .get(`${sbase}/${id}/attachment`)
      .auth(otherToken, { type: 'bearer' })
      .expect(403);
    const downloaded = await request(app.getHttpServer())
      .get(`${sbase}/${id}/attachment`)
      .auth(studentToken, { type: 'bearer' })
      .expect(200);
    expect(downloaded.headers['content-type']).toContain('application/pdf');
    const submission = {
      requestId: randomUUID(),
      answers: [
        { questionId: 'q1', optionIds: ['B', 'A'] },
        { questionId: 'q2', optionIds: ['D'] },
      ],
    };
    const scored = await request(app.getHttpServer())
      .post(`${sbase}/${id}/quiz-attempts`)
      .auth(studentToken, { type: 'bearer' })
      .send(submission)
      .expect(201);
    expect(scored.body.score).toBe(50);
    const retry = await request(app.getHttpServer())
      .post(`${sbase}/${id}/quiz-attempts`)
      .auth(studentToken, { type: 'bearer' })
      .send(submission)
      .expect(201);
    expect(retry.body.id).toBe(scored.body.id);
    await request(app.getHttpServer())
      .post(`${sbase}/${id}/quiz-attempts`)
      .auth(studentToken, { type: 'bearer' })
      .send({
        ...submission,
        answers: [
          { questionId: 'q1', optionIds: ['A'] },
          { questionId: 'q2', optionIds: ['C'] },
        ],
      })
      .expect(409);
    await request(app.getHttpServer())
      .get(`${sbase}/${id}/quiz-attempts/${scored.body.id}`)
      .auth(otherToken, { type: 'bearer' })
      .expect(403);
    const completions = await Promise.all(
      [1, 2].map(() =>
        request(app.getHttpServer())
          .post(`${sbase}/${id}/complete`)
          .auth(studentToken, { type: 'bearer' })
          .expect(200),
      ),
    );
    expect(completions[0].body.completedAt).toBe(completions[1].body.completedAt);
    expect(await prisma.studyPlan.count({ where: { studentId: student } })).toBe(0);
    expect(await prisma.assessmentResult.count({ where: { studentId: student } })).toBe(0);
  });
  it('rejects wrong roles, departed recipients, malformed dates and PDFs', async () => {
    await request(app.getHttpServer())
      .post(base)
      .auth(studentToken, { type: 'bearer' })
      .send(body())
      .expect(403);
    await request(app.getHttpServer())
      .post(base)
      .auth(teacherToken, { type: 'bearer' })
      .send({ ...body(), studentId: other })
      .expect(403);
    await request(app.getHttpServer())
      .post(base)
      .auth(teacherToken, { type: 'bearer' })
      .send({ ...body(), targetDate: '2027-02-30' })
      .expect(400);
    const draft = await request(app.getHttpServer())
      .post(base)
      .auth(teacherToken, { type: 'bearer' })
      .send(body())
      .expect(201);
    await request(app.getHttpServer())
      .put(`${base}/${draft.body.id}/attachment`)
      .auth(teacherToken, { type: 'bearer' })
      .attach('file', Buffer.from('not pdf'), 'fake.pdf')
      .expect(400);
    await request(app.getHttpServer())
      .put(`${base}/${draft.body.id}/attachment`)
      .auth(teacherToken, { type: 'bearer' })
      .attach('file', Buffer.alloc(10 * 1024 * 1024 + 1), 'large.pdf')
      .expect(413);
    await request(app.getHttpServer())
      .patch(`${base}/${draft.body.id}`)
      .auth(teacherToken, { type: 'bearer' })
      .send({ version: draft.body.version, expectedMinutes: null })
      .expect(400);
  });

  async function publish(input: Record<string, unknown> = {}) {
    const draft = await request(app.getHttpServer())
      .post(base)
      .auth(teacherToken, { type: 'bearer' })
      .send({ ...body(), ...input })
      .expect(201);
    const ready = await request(app.getHttpServer())
      .patch(`${base}/${draft.body.id}`)
      .auth(teacherToken, { type: 'bearer' })
      .send({ version: draft.body.version, status: 'READY' })
      .expect(200);
    return (
      await request(app.getHttpServer())
        .post(`${base}/${draft.body.id}/publish`)
        .auth(teacherToken, { type: 'bearer' })
        .send({ version: ready.body.version })
        .expect(200)
    ).body;
  }

  it('finds resources and previews a quiz without persisting an attempt or exposing quiz keys', async () => {
    const resources = await request(app.getHttpServer())
      .get(
        `/api/v1/teacher/classes/${classId}/practice-resources?topicId=${topic}&q=JOIN&hasQuiz=true`,
      )
      .auth(teacherToken, { type: 'bearer' })
      .expect(200);
    expect(resources.body.items[0].quiz.questionCount).toBe(1);
    expect(JSON.stringify(resources.body)).not.toContain('correctOptionId');
    const preview = await request(app.getHttpServer())
      .get(`/api/v1/teacher/classes/${classId}/practice-resources/lessons/${lessonId}`)
      .auth(teacherToken, { type: 'bearer' })
      .expect(200);
    expect(preview.body.theoryContent).toBe('Theory');
    const before = await prisma.practiceQuizAttempt.count();
    const grade = await request(app.getHttpServer())
      .post(`/api/v1/teacher/classes/${classId}/practice-quiz-preview`)
      .auth(teacherToken, { type: 'bearer' })
      .send({
        customQuiz: quiz,
        answers: [
          { questionId: 'q1', optionIds: ['A', 'B'] },
          { questionId: 'q2', optionIds: ['C'] },
        ],
      })
      .expect(200);
    expect(grade.body.score).toBe(100);
    expect(await prisma.practiceQuizAttempt.count()).toBe(before);
    await request(app.getHttpServer())
      .get(`/api/v1/teacher/classes/${classId}/practice-resources`)
      .auth(studentToken, { type: 'bearer' })
      .expect(403);
  });

  it('serializes concurrent create, publication, edits and schedule/complete races', async () => {
    const input = body();
    const created = await Promise.all(
      [1, 2].map(() =>
        request(app.getHttpServer())
          .post(base)
          .auth(teacherToken, { type: 'bearer' })
          .send(input)
          .expect(201),
      ),
    );
    expect(created[0].body.id).toBe(created[1].body.id);
    const id = created[0].body.id;
    const edits = await Promise.all(
      ['First', 'Second'].map((title) =>
        request(app.getHttpServer())
          .patch(`${base}/${id}`)
          .auth(teacherToken, { type: 'bearer' })
          .send({ version: created[0].body.version, title }),
      ),
    );
    expect(edits.map((r) => r.status).sort()).toEqual([200, 409]);
    const latest = await request(app.getHttpServer())
      .get(`${base}/${id}`)
      .auth(teacherToken, { type: 'bearer' });
    const ready = await request(app.getHttpServer())
      .patch(`${base}/${id}`)
      .auth(teacherToken, { type: 'bearer' })
      .send({ version: latest.body.version, status: 'READY' });
    const published = await Promise.all(
      [1, 2].map(() =>
        request(app.getHttpServer())
          .post(`${base}/${id}/publish`)
          .auth(teacherToken, { type: 'bearer' })
          .send({ version: ready.body.version })
          .expect(200),
      ),
    );
    expect(published[0].body.publishedAt).toBe(published[1].body.publishedAt);
    const racing = await Promise.all([
      request(app.getHttpServer())
        .post(`${sbase}/${id}/complete`)
        .auth(studentToken, { type: 'bearer' }),
      request(app.getHttpServer())
        .patch(`${base}/${id}/schedule`)
        .auth(teacherToken, { type: 'bearer' })
        .send({
          version: published[0].body.version,
          expectedMinutes: 45,
          targetDate: '2027-01-15',
        }),
    ]);
    expect(racing[0].status).toBe(200);
    expect([200, 409]).toContain(racing[1].status);
    await request(app.getHttpServer())
      .patch(`${base}/${id}`)
      .auth(teacherToken, { type: 'bearer' })
      .send({ version: published[0].body.version, title: 'Rewrite sent content' })
      .expect(409);
    await request(app.getHttpServer())
      .put(`${base}/${id}/attachment`)
      .auth(teacherToken, { type: 'bearer' })
      .attach('file', Buffer.from('%PDF-1.4\n%%EOF'), 'sent.pdf')
      .expect(409);
  });

  it('immediately revokes Student access when class membership or teacher assignment changes', async () => {
    const row = await publish();
    try {
      await prisma.classMember.delete({
        where: { classId_studentId: { classId, studentId: student } },
      });
      await request(app.getHttpServer())
        .get(`${sbase}/${row.id}`)
        .auth(studentToken, { type: 'bearer' })
        .expect(403);
      await request(app.getHttpServer())
        .post(`${base}/${row.id}/publish`)
        .auth(teacherToken, { type: 'bearer' })
        .send({ version: row.version })
        .expect(403);
    } finally {
      await prisma.classMember.upsert({
        where: { classId_studentId: { classId, studentId: student } },
        create: { classId, studentId: student },
        update: {},
      });
    }
    try {
      await prisma.user.update({ where: { id: other }, data: { role: 'TEACHER' } });
      await prisma.class.update({ where: { id: classId }, data: { teacherId: other } });
      await request(app.getHttpServer())
        .get(`${sbase}/${row.id}`)
        .auth(studentToken, { type: 'bearer' })
        .expect(403);
      const visible = await request(app.getHttpServer())
        .get(sbase)
        .auth(studentToken, { type: 'bearer' })
        .expect(200);
      expect(visible.body.items).toHaveLength(0);
      await request(app.getHttpServer())
        .get(`${base}/${row.id}`)
        .auth(teacherToken, { type: 'bearer' })
        .expect(403);
      await request(app.getHttpServer())
        .get(`${base}/${row.id}`)
        .auth(otherToken, { type: 'bearer' })
        .expect(403);
    } finally {
      await prisma.class.update({ where: { id: classId }, data: { teacherId: teacher } });
      await prisma.user.update({ where: { id: other }, data: { role: 'STUDENT' } });
    }
  });

  it('retains inactive CUSTOM authoring only for Teacher and rejects incomplete publication', async () => {
    const row = await publish({ quizMode: 'NONE' });
    const studentView = await request(app.getHttpServer())
      .get(`${sbase}/${row.id}`)
      .auth(studentToken, { type: 'bearer' })
      .expect(200);
    expect(studentView.body.customQuiz).toBeNull();
    const teacherView = await request(app.getHttpServer())
      .get(`${base}/${row.id}`)
      .auth(teacherToken, { type: 'bearer' })
      .expect(200);
    expect(teacherView.body.customQuiz.questions).toHaveLength(2);
    const incomplete = await request(app.getHttpServer())
      .post(base)
      .auth(teacherToken, { type: 'bearer' })
      .send({ ...body(), customQuiz: { title: '', questions: [] } })
      .expect(201);
    await request(app.getHttpServer())
      .patch(`${base}/${incomplete.body.id}`)
      .auth(teacherToken, { type: 'bearer' })
      .send({ version: incomplete.body.version, status: 'READY' })
      .expect(400);
    await request(app.getHttpServer())
      .post(base)
      .auth(teacherToken, { type: 'bearer' })
      .send({ ...body(), quizMode: 'LESSON', selectedQuizId: randomUUID() })
      .expect(400);
  });

  it('supports full quiz authoring payloads within the documented field limits', async () => {
    const questions = Array.from({ length: 25 }, (_, i) => ({
      ...quiz.questions[1],
      id: `large-${i}`,
      prompt: 'p'.repeat(2000),
      explanation: 'e'.repeat(3000),
    }));
    await request(app.getHttpServer())
      .post(base)
      .auth(teacherToken, { type: 'bearer' })
      .send({ ...body(), customQuiz: { title: 'Long practice', questions } })
      .expect(201);
  });

  it('accepts the maximum 50-question Unicode authoring payload', async () => {
    const questions = Array.from({ length: 50 }, (_, i) => ({
      ...quiz.questions[1],
      id: `unicode-${i}`,
      prompt: '界'.repeat(2000),
      explanation: '界'.repeat(3000),
      options: ['A', 'B', 'C', 'D'].map((id) => ({ id, text: '界'.repeat(1000) })),
    }));
    await request(app.getHttpServer())
      .post(base)
      .auth(teacherToken, { type: 'bearer' })
      .send({ ...body(), customQuiz: { title: 'Unicode practice', questions } })
      .expect(201);
  });

  it('links persisted AI report recommendations and preserves the original snapshot', async () => {
    const analysisRef = randomUUID();
    const inputSnapshot = {
      classId,
      studentCount: 1,
      topicAverageScores: [],
      needsAttentionStudents: [],
      progressWarnings: [],
    };
    const analysisResult = {
      summary: 'Review',
      weakTopics: [],
      progressIssues: [],
      attentionGroups: [],
      recommendations: [{ title: 'Review SQL', description: 'Practice JOIN' }],
    };
    await prisma.temporaryContext.create({
      data: {
        opaqueRef: analysisRef,
        contextType: 'TEACHER_CLASS_ANALYSIS',
        ownerUserId: teacher,
        resourceKey: `class:${classId}`,
        payload: { inputSnapshot, analysisResult },
        expiresAt: new Date(Date.now() + 60000),
        retentionUntil: new Date(Date.now() + 120000),
      },
    });
    const saved = await request(app.getHttpServer())
      .post(`/api/v1/teacher/classes/${classId}/analysis-reports`)
      .auth(teacherToken, { type: 'bearer' })
      .send({ analysisRef })
      .expect(201);
    const row = await publish({ sourceReportId: saved.body.id, recommendationIndex: 0 });
    expect(row.sourceReportId).toBe(saved.body.id);
    await request(app.getHttpServer())
      .post(base)
      .auth(teacherToken, { type: 'bearer' })
      .send({ ...body(), sourceReportId: saved.body.id, recommendationIndex: 1 })
      .expect(400);
    const report = await prisma.classAnalysisReport.findUniqueOrThrow({
      where: { id: saved.body.id },
    });
    expect(report.inputSnapshot).toEqual(inputSnapshot);
    expect(report.analysisResult).toEqual(analysisResult);
    const expiredRef = randomUUID();
    await prisma.temporaryContext.create({
      data: {
        opaqueRef: expiredRef,
        contextType: 'TEACHER_CLASS_ANALYSIS',
        ownerUserId: teacher,
        resourceKey: `class:${classId}`,
        payload: { inputSnapshot, analysisResult },
        expiresAt: new Date(Date.now() - 1000),
        retentionUntil: new Date(Date.now() + 60000),
      },
    });
    await request(app.getHttpServer())
      .post(`/api/v1/teacher/classes/${classId}/analysis-reports`)
      .auth(teacherToken, { type: 'bearer' })
      .send({ analysisRef: expiredRef })
      .expect(409);
    const detail = await request(app.getHttpServer())
      .get(`/api/v1/teacher/classes/${classId}/analysis-reports/${saved.body.id}`)
      .auth(teacherToken, { type: 'bearer' }).expect(200);
    expect(detail.body.analysisResult.recommendations[0]).toEqual(analysisResult.recommendations[0]);
    const logCount = await prisma.aIRequestLog.count();
    const historicalInput = { ...body(), requestId: randomUUID(), title: 'From saved history', sourceReportId: saved.body.id, recommendationIndex: 0 };
    const historical = await request(app.getHttpServer()).post(base).auth(teacherToken, { type: 'bearer' })
      .send(historicalInput).expect(201);
    const replay = await request(app.getHttpServer()).post(base).auth(teacherToken, { type: 'bearer' })
      .send(historicalInput).expect(201);
    expect(replay.body.id).toBe(historical.body.id);
    const ready = await request(app.getHttpServer()).patch(`${base}/${historical.body.id}`)
      .auth(teacherToken, { type: 'bearer' }).send({ version: historical.body.version, status: 'READY' }).expect(200);
    await request(app.getHttpServer()).post(`${base}/${historical.body.id}/publish`)
      .auth(teacherToken, { type: 'bearer' }).send({ version: ready.body.version }).expect(200);
    const studentView = await request(app.getHttpServer()).get(`${sbase}/${historical.body.id}`)
      .auth(studentToken, { type: 'bearer' }).expect(200);
    expect(studentView.body).not.toHaveProperty('sourceReportId');
    expect(studentView.body).not.toHaveProperty('recommendationIndex');
    expect(await prisma.aIRequestLog.count()).toBe(logCount);
    expect(await prisma.classAnalysisReport.findUniqueOrThrow({ where: { id: saved.body.id } })).toEqual(report);
  });
});
