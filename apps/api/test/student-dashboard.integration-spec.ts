import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { MVP_COURSE_ID } from '../src/common/mvp-course';

const ids = {
  student: '92000000-0000-4000-8000-000000000001',
  otherStudent: '92000000-0000-4000-8000-000000000002',
  administrator: '92000000-0000-4000-8000-000000000003',
  disabledStudent: '92000000-0000-4000-8000-000000000004',
  emptyStudent: '92000000-0000-4000-8000-000000000005',
  course: MVP_COURSE_ID,
  otherCourse: '92000000-0000-4000-8000-000000000030',
  topicAlgorithms: '92000000-0000-4000-8000-000000000011',
  topicDatabases: '92000000-0000-4000-8000-000000000012',
  topicOtherCourse: '92000000-0000-4000-8000-000000000031',
  plan: '92000000-0000-4000-8000-000000000020',
  taskOverdue: '92000000-0000-4000-8000-000000000021',
  taskNearDue: '92000000-0000-4000-8000-000000000022',
  taskCompleted: '92000000-0000-4000-8000-000000000023',
  emptyPlan: '92000000-0000-4000-8000-000000000024',
  lessonAlgorithms: '92000000-0000-4000-8000-000000000040',
  quizAlgorithms: '92000000-0000-4000-8000-000000000041',
  questionAlgorithms: '92000000-0000-4000-8000-000000000042',
  attemptOld: '92000000-0000-4000-8000-000000000043',
  attemptOther: '92000000-0000-4000-8000-000000000044',
};

describe('Student dashboard API (PostgreSQL)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let jwt: JwtService;
  const now = new Date();

  async function token(userId: string) {
    return jwt.signAsync({ sub: userId }, { algorithm: 'HS256', expiresIn: '2h' });
  }

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
    prisma = app.get(PrismaService);
    jwt = app.get(JwtService);

    await prisma.studyTask.deleteMany({ where: { studyPlanId: ids.plan } });
    await prisma.studyPlan.deleteMany({ where: { id: ids.plan } });
    await prisma.quizAttempt.deleteMany({ where: { quizId: ids.quizAlgorithms } });
    await prisma.quiz.deleteMany({ where: { id: ids.quizAlgorithms } });
    await prisma.lesson.deleteMany({ where: { id: ids.lessonAlgorithms } });
    await prisma.assessmentResult.deleteMany({ where: { studentId: { in: [ids.student, ids.otherStudent] } } });
    await prisma.topic.deleteMany({ where: { id: { in: [ids.topicAlgorithms, ids.topicDatabases, ids.topicOtherCourse] } } });
    await prisma.course.deleteMany({ where: { id: ids.otherCourse } });
    await prisma.user.deleteMany({ where: { id: { in: [ids.student, ids.otherStudent, ids.administrator, ids.disabledStudent, ids.emptyStudent] } } });

    await prisma.user.createMany({ data: [
      { id: ids.student, fullName: 'Dashboard Student', email: 'dashboard.student@example.test', passwordHash: 'unused', role: 'STUDENT' },
      { id: ids.otherStudent, fullName: 'Other Student', email: 'dashboard.other@example.test', passwordHash: 'unused', role: 'STUDENT' },
      { id: ids.administrator, fullName: 'Dashboard Admin', email: 'dashboard.admin@example.test', passwordHash: 'unused', role: 'ADMINISTRATOR' },
      { id: ids.disabledStudent, fullName: 'Disabled Student', email: 'dashboard.disabled@example.test', passwordHash: 'unused', role: 'STUDENT', status: 'DISABLED' },
      { id: ids.emptyStudent, fullName: 'Empty Student', email: 'dashboard.empty@example.test', passwordHash: 'unused', role: 'STUDENT' },
    ] });
    await prisma.course.upsert({ where: { id: ids.course }, update: {}, create: {
      id: ids.course,
      name: 'Dashboard Test Course',
    } });
    await prisma.topic.createMany({ data: [
      { id: ids.topicAlgorithms, courseId: ids.course, name: 'Algorithms' },
      { id: ids.topicDatabases, courseId: ids.course, name: 'Databases' },
    ] });
    await prisma.lesson.create({ data: {
      id: ids.lessonAlgorithms, topicId: ids.topicAlgorithms, title: 'Algorithm test lesson', description: 'Integration test lesson',
      theoryContent: 'Theory', exampleContent: 'Example', isPublished: true,
      quiz: { create: { id: ids.quizAlgorithms, title: 'Algorithm test quiz', questions: { create: [
        { id: ids.questionAlgorithms, prompt: 'Choose the correct option', options: [{ id: 'a', label: 'Correct' }, { id: 'b', label: 'Wrong' }], correctOptionId: 'a', explanation: 'Test explanation', position: 1 },
      ] } } },
    } });
    await prisma.course.create({ data: {
      id: ids.otherCourse,
      name: 'Out of Scope Course',
      topics: { create: [{ id: ids.topicOtherCourse, name: 'Other course topic' }] },
    } });
    await prisma.assessmentResult.createMany({ data: [
      { studentId: ids.student, topicId: ids.topicAlgorithms, score: 59, evaluatedAt: new Date(now.getTime() - 2 * 60 * 60 * 1000) },
      { studentId: ids.student, topicId: ids.topicAlgorithms, score: 80, evaluatedAt: new Date(now.getTime() - 30 * 60 * 1000) },
      { studentId: ids.student, topicId: ids.topicDatabases, score: 60, evaluatedAt: new Date(now.getTime() - 15 * 60 * 1000) },
      { studentId: ids.otherStudent, topicId: ids.topicAlgorithms, score: 100, evaluatedAt: new Date(now.getTime() - 5 * 60 * 1000) },
      { studentId: ids.student, topicId: ids.topicOtherCourse, score: 100, evaluatedAt: new Date(now.getTime() - 1 * 60 * 1000) },
    ] });
    await prisma.quizAttempt.createMany({ data: [
      { id: ids.attemptOld, studentId: ids.student, quizId: ids.quizAlgorithms, correctAnswers: 0, totalQuestions: 1, score: 40,
        review: [], submittedAt: new Date(now.getTime() - 2 * 60 * 1000) },
      { id: ids.attemptOther, studentId: ids.otherStudent, quizId: ids.quizAlgorithms, correctAnswers: 1, totalQuestions: 1, score: 100,
        review: [], submittedAt: new Date(now.getTime() - 2 * 60 * 1000) },
    ] });
    await prisma.studyPlan.create({ data: {
      id: ids.plan,
      studentId: ids.student,
      title: 'Current plan',
      goal: 'Learn algorithms',
      availableMinutesPerWeek: 120,
      startDate: new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000),
      endDate: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000),
      tasks: { create: [
        { id: ids.taskOverdue, topicId: ids.topicAlgorithms, title: 'Overdue', goal: 'Review', expectedMinutes: 30, dueDate: new Date(now.getTime() - 60 * 60 * 1000), priority: 'HIGH' },
        { id: ids.taskNearDue, topicId: ids.topicDatabases, title: 'Near due', goal: 'Practice', expectedMinutes: 45, dueDate: new Date(now.getTime() + 24 * 60 * 60 * 1000), priority: 'MEDIUM' },
        { id: ids.taskCompleted, topicId: ids.topicAlgorithms, title: 'Completed', goal: 'Recall', expectedMinutes: 30, dueDate: now, priority: 'LOW', status: 'COMPLETED', completedAt: now },
      ] },
    } });
  });

  afterAll(async () => {
    if (prisma) {
      await prisma.studyTask.deleteMany({ where: { studyPlanId: ids.plan } });
      await prisma.studyPlan.deleteMany({ where: { id: ids.plan } });
      await prisma.quizAttempt.deleteMany({ where: { quizId: ids.quizAlgorithms } });
      await prisma.quiz.deleteMany({ where: { id: ids.quizAlgorithms } });
      await prisma.lesson.deleteMany({ where: { id: ids.lessonAlgorithms } });
      await prisma.assessmentResult.deleteMany({ where: { studentId: { in: [ids.student, ids.otherStudent] } } });
      await prisma.topic.deleteMany({ where: { id: { in: [ids.topicAlgorithms, ids.topicDatabases, ids.topicOtherCourse] } } });
      await prisma.course.deleteMany({ where: { id: ids.otherCourse } });
      await prisma.user.deleteMany({ where: { id: { in: [ids.student, ids.otherStudent, ids.administrator, ids.disabledStudent, ids.emptyStudent] } } });
    }
    await app?.close();
  });

  it('requires an authenticated active Student and denies other roles', async () => {
    const unauthenticated = await request(app.getHttpServer()).get('/api/v1/student/dashboard').expect(401);
    expect(unauthenticated.body.code).toBe('AUTH_REQUIRED');

    const adminToken = await token(ids.administrator);
    const forbidden = await request(app.getHttpServer()).get('/api/v1/student/dashboard')
      .set('Authorization', `Bearer ${adminToken}`).expect(403);
    expect(forbidden.body.code).toBe('FORBIDDEN_RESOURCE');

    const disabledToken = await token(ids.disabledStudent);
    const disabled = await request(app.getHttpServer()).get('/api/v1/student/dashboard')
      .set('Authorization', `Bearer ${disabledToken}`).expect(403);
    expect(disabled.body.code).toBe('ACCOUNT_DISABLED');

    await request(app.getHttpServer()).get('/api/v1/student/progress').expect(401);
    await request(app.getHttpServer()).get('/api/v1/student/progress')
      .set('Authorization', `Bearer ${adminToken}`).expect(403);
    await request(app.getHttpServer()).get('/api/v1/student/progress')
      .set('Authorization', `Bearer ${disabledToken}`).expect(403);
  });

  it('returns only latest own results from the MVP Course and supports empty results', async () => {
    const unauthenticated = await request(app.getHttpServer()).get('/api/v1/student/assessment-results').expect(401);
    expect(unauthenticated.body.code).toBe('AUTH_REQUIRED');

    const adminToken = await token(ids.administrator);
    await request(app.getHttpServer()).get('/api/v1/student/assessment-results')
      .set('Authorization', `Bearer ${adminToken}`).expect(403);
    const disabledToken = await token(ids.disabledStudent);
    await request(app.getHttpServer()).get('/api/v1/student/assessment-results')
      .set('Authorization', `Bearer ${disabledToken}`).expect(403);

    const studentToken = await token(ids.student);
    const response = await request(app.getHttpServer()).get('/api/v1/student/assessment-results')
      .set('Authorization', `Bearer ${studentToken}`).expect(200);
    expect(response.body).toEqual({ items: expect.arrayContaining([
      expect.objectContaining({ topic: { id: ids.topicAlgorithms, name: 'Algorithms' }, score: 52, assessmentScore: 80, quizAverageScore: 40,
        quizzedLessons: 1, totalLessons: 1, classification: 'PRIORITY', evaluatedAt: expect.any(String) }),
      expect.objectContaining({ topic: { id: ids.topicDatabases, name: 'Databases' }, score: 60, assessmentScore: 60, quizAverageScore: null,
        quizzedLessons: null, totalLessons: null, classification: 'NEEDS_REINFORCEMENT', evaluatedAt: expect.any(String) }),
    ]) });
    expect(response.body.items).toHaveLength(2);
    expect(JSON.stringify(response.body)).not.toContain('Other course topic');

    const emptyToken = await token(ids.emptyStudent);
    await request(app.getHttpServer()).get('/api/v1/student/assessment-results')
      .set('Authorization', `Bearer ${emptyToken}`).expect(200).expect(({ body }) => expect(body).toEqual({ items: [] }));
    await request(app.getHttpServer()).get('/api/v1/student/progress')
      .set('Authorization', `Bearer ${emptyToken}`).expect(200).expect(({ body }) => expect(body).toEqual({
        hasCurrentPlan: false,
        planId: null,
        metrics: null,
      }));
  });

  it('returns latest own-topic results, complete task views, and backend metrics', async () => {
    const studentToken = await token(ids.student);
    const response = await request(app.getHttpServer()).get(`/api/v1/student/dashboard?studentId=${ids.otherStudent}`)
      .set('Authorization', `Bearer ${studentToken}`).expect(200);

    expect(response.body.assessmentResults).toEqual(expect.arrayContaining([
      expect.objectContaining({ topic: { id: ids.topicAlgorithms, name: 'Algorithms' }, score: 52, assessmentScore: 80, quizAverageScore: 40,
        quizzedLessons: 1, totalLessons: 1, classification: 'PRIORITY', evaluatedAt: expect.any(String) }),
      expect.objectContaining({ topic: { id: ids.topicDatabases, name: 'Databases' }, score: 60, assessmentScore: 60, quizAverageScore: null,
        quizzedLessons: null, totalLessons: null, classification: 'NEEDS_REINFORCEMENT', evaluatedAt: expect.any(String) }),
    ]));
    expect(response.body.assessmentResults).toHaveLength(2);
    expect(response.body.currentPlan).toMatchObject({
      id: ids.plan,
      title: 'Current plan',
      goal: 'Learn algorithms',
      status: 'ACTIVE',
      startDate: expect.any(String),
      endDate: expect.any(String),
    });
    expect(response.body.progress).toMatchObject({
      completedTasks: 1,
      totalTasks: 3,
      overdueTasks: 1,
      slowProgress: true,
    });
    expect(response.body.progress.actualProgress).toBeCloseTo(100 / 3);
    expect(response.body.progress.expectedProgress).toBeCloseTo(200 / 3);
    expect(response.body.progress.completionPercentage).toBe(response.body.progress.actualProgress);
    const progressResponse = await request(app.getHttpServer()).get(`/api/v1/student/progress?studentId=${ids.otherStudent}`)
      .set('Authorization', `Bearer ${studentToken}`).expect(200);
    expect(progressResponse.body).toMatchObject({
      hasCurrentPlan: true,
      planId: ids.plan,
      metrics: {
        completedTasks: 1,
        totalTasks: 3,
        overdueTasks: 1,
        slowProgress: true,
      },
    });
    expect(progressResponse.body.metrics.actualProgress).toBeCloseTo(100 / 3);
    expect(progressResponse.body.metrics.expectedProgress).toBeCloseTo(200 / 3);
    expect(response.body.nearDueTasks).toEqual([{
      id: ids.taskNearDue,
      topic: { id: ids.topicDatabases, name: 'Databases' },
      lessonId: null,
      lessonTitle: null,
      title: 'Near due',
      goal: 'Practice',
      expectedMinutes: 45,
      dueDate: new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString(),
      priority: 'MEDIUM',
      status: 'TODO',
      completedAt: null,
    }]);
    expect(response.body.overdueTaskItems).toEqual([{
      id: ids.taskOverdue,
      topic: { id: ids.topicAlgorithms, name: 'Algorithms' },
      lessonId: null,
      lessonTitle: null,
      title: 'Overdue',
      goal: 'Review',
      expectedMinutes: 30,
      dueDate: new Date(now.getTime() - 60 * 60 * 1000).toISOString(),
      priority: 'HIGH',
      status: 'TODO',
      completedAt: null,
    }]);
    expect(JSON.stringify(response.body)).not.toContain('Other Student');
  });

  it('treats ACTIVE and COMPLETED plans as current but excludes ARCHIVED plans', async () => {
    const studentToken = await token(ids.student);
    await prisma.studyPlan.update({ where: { id: ids.plan }, data: { endDate: new Date(now.getTime() - 1) } });
    const expiredProgress = await request(app.getHttpServer()).get('/api/v1/student/progress')
      .set('Authorization', `Bearer ${studentToken}`).expect(200);
    expect(expiredProgress.body.hasCurrentPlan).toBe(true);
    expect(expiredProgress.body.metrics.overdueTasks).toBe(1);
    expect(await prisma.studyPlan.findUnique({ where: { id: ids.plan }, select: { status: true } })).toEqual({ status: 'ACTIVE' });
    await prisma.studyPlan.update({ where: { id: ids.plan }, data: { endDate: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000) } });
    await request(app.getHttpServer()).get('/api/v1/student/dashboard')
      .set('Authorization', `Bearer ${studentToken}`).expect(200).expect(({ body }) => expect(body.currentPlan.status).toBe('ACTIVE'));

    await prisma.studyTask.updateMany({ where: { studyPlanId: ids.plan }, data: { status: 'COMPLETED', completedAt: now } });
    await prisma.studyPlan.update({ where: { id: ids.plan }, data: { status: 'COMPLETED' } });
    await request(app.getHttpServer()).get('/api/v1/student/dashboard')
      .set('Authorization', `Bearer ${studentToken}`).expect(200).expect(({ body }) => expect(body.currentPlan.status).toBe('COMPLETED'));

    await prisma.studyPlan.update({ where: { id: ids.plan }, data: { status: 'ARCHIVED' } });
    await request(app.getHttpServer()).get('/api/v1/student/dashboard')
      .set('Authorization', `Bearer ${studentToken}`).expect(200).expect(({ body }) => {
        expect(body.currentPlan).toBeNull();
        expect(body.progress).toBeNull();
        expect(body.assessmentResults).toHaveLength(2);
      });
    await request(app.getHttpServer()).get('/api/v1/student/progress')
      .set('Authorization', `Bearer ${studentToken}`).expect(200).expect(({ body }) => expect(body).toEqual({
        hasCurrentPlan: false,
        planId: null,
        metrics: null,
      }));
  });

  it('returns zero metrics when the current plan has no tasks', async () => {
    await prisma.studyPlan.create({ data: {
      id: ids.emptyPlan,
      studentId: ids.emptyStudent,
      title: 'Empty current plan',
      goal: 'No tasks',
      availableMinutesPerWeek: 60,
      startDate: now,
      endDate: new Date(now.getTime() + 24 * 60 * 60 * 1000),
      status: 'ACTIVE',
    } });
    try {
      const studentToken = await token(ids.emptyStudent);
      await request(app.getHttpServer()).get('/api/v1/student/progress')
        .set('Authorization', `Bearer ${studentToken}`).expect(200).expect(({ body }) => expect(body).toEqual({
          hasCurrentPlan: true,
          planId: ids.emptyPlan,
          metrics: {
            completedTasks: 0,
            totalTasks: 0,
            completionPercentage: 0,
            actualProgress: 0,
            expectedProgress: 0,
            overdueTasks: 0,
            slowProgress: false,
          },
        }));
    } finally {
      await prisma.studyPlan.delete({ where: { id: ids.emptyPlan } });
    }
  });

  it('includes legacy attempts, recomputes retries without accumulation, and scopes mastery by Student', async () => {
    const studentToken = await token(ids.student);
    const submit = (optionId: string) => request(app.getHttpServer()).post(`/api/v1/student/quizzes/${ids.quizAlgorithms}/attempts`)
      .set('Authorization', `Bearer ${studentToken}`).send({ answers: [{ questionId: ids.questionAlgorithms, optionId }] });

    const first = await submit('a').expect(201);
    expect(first.body).toMatchObject({ score: 100, topicMastery: { score: 94, assessmentScore: 80, quizAverageScore: 100 } });
    const afterReload = await request(app.getHttpServer()).get('/api/v1/student/assessment-results')
      .set('Authorization', `Bearer ${studentToken}`).expect(200);
    expect(afterReload.body.items.find((item: { topic: { id: string } }) => item.topic.id === ids.topicAlgorithms).score).toBe(94);

    const retry = await submit('b').expect(201);
    expect(retry.body).toMatchObject({ score: 0, topicMastery: { score: 24, assessmentScore: 80, quizAverageScore: 0 } });
    expect(await prisma.quizAttempt.count({ where: { studentId: ids.student, quizId: ids.quizAlgorithms } })).toBe(3);
    await prisma.assessmentResult.create({ data: { studentId: ids.student, topicId: ids.topicAlgorithms, score: 20,
      evaluatedAt: new Date(now.getTime() + 60 * 1000) } });
    const afterAssessment = await request(app.getHttpServer()).get('/api/v1/student/assessment-results')
      .set('Authorization', `Bearer ${studentToken}`).expect(200);
    expect(afterAssessment.body.items.find((item: { topic: { id: string } }) => item.topic.id === ids.topicAlgorithms))
      .toMatchObject({ score: 6, assessmentScore: 20, quizAverageScore: 0 });
    expect(await prisma.quizAttempt.count({ where: { studentId: ids.student, quizId: ids.quizAlgorithms } })).toBe(3);
    const otherResults = await request(app.getHttpServer()).get('/api/v1/student/assessment-results')
      .set('Authorization', `Bearer ${await token(ids.otherStudent)}`).expect(200);
    expect(otherResults.body.items.find((item: { topic: { id: string } }) => item.topic.id === ids.topicAlgorithms).score).toBe(100);
    expect(retry.body.topicMastery.score).not.toBe(first.body.topicMastery.score);

    await Promise.all([submit('a').expect(201), submit('b').expect(201)]);
    const latestAttempt = await prisma.quizAttempt.findFirst({ where: { studentId: ids.student, quizId: ids.quizAlgorithms },
      orderBy: [{ submittedAt: 'desc' }, { id: 'desc' }] });
    if (!latestAttempt) throw new Error('Concurrent quiz attempts were not persisted.');
    const afterConcurrentSubmissions = await request(app.getHttpServer()).get('/api/v1/student/assessment-results')
      .set('Authorization', `Bearer ${studentToken}`).expect(200);
    const effective = afterConcurrentSubmissions.body.items.find((item: { topic: { id: string } }) => item.topic.id === ids.topicAlgorithms);
    expect(effective.quizAverageScore).toBe(Number(latestAttempt.score));
    expect(effective.score).toBeCloseTo(20 * 0.3 + Number(latestAttempt.score) * 0.7);
  });
});
