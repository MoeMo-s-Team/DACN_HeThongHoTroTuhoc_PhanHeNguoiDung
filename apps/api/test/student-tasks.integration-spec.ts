import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { MVP_COURSE_ID } from '../src/common/mvp-course';
import { PrismaService } from '../src/prisma/prisma.service';

const ids = {
  student: '93000000-0000-4000-8000-000000000001',
  otherStudent: '93000000-0000-4000-8000-000000000002',
  administrator: '93000000-0000-4000-8000-000000000003',
  disabledStudent: '93000000-0000-4000-8000-000000000004',
  emptyStudent: '93000000-0000-4000-8000-000000000005',
  topic: '93000000-0000-4000-8000-000000000010',
  ownPlan: '93000000-0000-4000-8000-000000000020',
  otherPlan: '93000000-0000-4000-8000-000000000021',
  overdueTask: '93000000-0000-4000-8000-000000000030',
  nearDueTask: '93000000-0000-4000-8000-000000000031',
  dueNowTask: '93000000-0000-4000-8000-000000000032',
  otherTask: '93000000-0000-4000-8000-000000000033',
  otherTopic: '93000000-0000-4000-8000-000000000011',
  otherTopicTask: '93000000-0000-4000-8000-000000000034',
  lesson: '93000000-0000-4000-8000-000000000040',
  quiz: '93000000-0000-4000-8000-000000000050',
};
const questionIds = Array.from({ length: 5 }, (_, index) => `93000000-0000-4000-8000-${String(60 + index).padStart(12, '0')}`);

describe('Student tasks API (PostgreSQL)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let jwt: JwtService;
  let studentToken: string;
  let otherStudentToken: string;
  const now = new Date();
  const isoOffset = (milliseconds: number) => new Date(now.getTime() + milliseconds);

  async function token(userId: string) {
    return jwt.signAsync({ sub: userId }, { algorithm: 'HS256', expiresIn: '2h' });
  }

  function patchStatus(taskId: string, status: string, accessToken = studentToken) {
    return request(app.getHttpServer()).patch(`/api/v1/student/study-tasks/${taskId}/status`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ status });
  }

  function submitQuiz(correctAnswers: number, accessToken = studentToken) {
    return request(app.getHttpServer()).post(`/api/v1/student/quizzes/${ids.quiz}/attempts`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ answers: questionIds.map((questionId, index) => ({ questionId, optionId: index < correctAnswers ? 'correct' : 'wrong' })) });
  }

  function quizHistory(filters: Record<string, string> = {}, accessToken = studentToken) {
    const query = new URLSearchParams(filters).toString();
    return request(app.getHttpServer()).get('/api/v1/student/quiz-attempts' + (query ? `?${query}` : ''))
      .set('Authorization', `Bearer ${accessToken}`);
  }

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
    prisma = app.get(PrismaService);
    jwt = app.get(JwtService);
    studentToken = await token(ids.student);
    otherStudentToken = await token(ids.otherStudent);

    await prisma.quizAttempt.deleteMany({ where: { quizId: ids.quiz } });
    await prisma.quiz.deleteMany({ where: { id: ids.quiz } });
    await prisma.studyTask.deleteMany({ where: { studyPlanId: { in: [ids.ownPlan, ids.otherPlan] } } });
    await prisma.studyPlan.deleteMany({ where: { id: { in: [ids.ownPlan, ids.otherPlan] } } });
    await prisma.lesson.deleteMany({ where: { id: ids.lesson } });
    await prisma.assessmentResult.deleteMany({ where: { topicId: { in: [ids.topic, ids.otherTopic] } } });
    await prisma.topic.deleteMany({ where: { id: { in: [ids.topic, ids.otherTopic] } } });
    await prisma.user.deleteMany({ where: { id: { in: [ids.student, ids.otherStudent, ids.administrator, ids.disabledStudent, ids.emptyStudent] } } });
    await prisma.user.createMany({ data: [
      { id: ids.student, fullName: 'Tasks Student', email: 'tasks.student@example.test', passwordHash: 'unused', role: 'STUDENT' },
      { id: ids.otherStudent, fullName: 'Other Tasks Student', email: 'tasks.other@example.test', passwordHash: 'unused', role: 'STUDENT' },
      { id: ids.administrator, fullName: 'Tasks Admin', email: 'tasks.admin@example.test', passwordHash: 'unused', role: 'ADMINISTRATOR' },
      { id: ids.disabledStudent, fullName: 'Disabled Tasks Student', email: 'tasks.disabled@example.test', passwordHash: 'unused', role: 'STUDENT', status: 'DISABLED' },
      { id: ids.emptyStudent, fullName: 'Empty Tasks Student', email: 'tasks.empty@example.test', passwordHash: 'unused', role: 'STUDENT' },
    ] });
    await prisma.topic.create({ data: { id: ids.topic, courseId: MVP_COURSE_ID, name: 'Task topic' } });
    await prisma.studyPlan.create({ data: {
      id: ids.ownPlan,
      studentId: ids.student,
      title: 'Student current plan',
      goal: 'Practice task management',
      availableMinutesPerWeek: 120,
      startDate: isoOffset(-10 * 86_400_000),
      endDate: isoOffset(30 * 86_400_000),
      tasks: { create: [
        { id: ids.overdueTask, topicId: ids.topic, title: 'Overdue task', goal: 'Review', expectedMinutes: 30, dueDate: isoOffset(-2 * 86_400_000), priority: 'HIGH' },
        { id: ids.nearDueTask, topicId: ids.topic, title: 'Near due task', goal: 'Practice', expectedMinutes: 45, dueDate: isoOffset(24 * 60 * 60_000), priority: 'MEDIUM' },
        { id: ids.dueNowTask, topicId: ids.topic, title: 'Future task', goal: 'Recall', expectedMinutes: 15, dueDate: isoOffset(3 * 86_400_000), priority: 'LOW' },
      ] },
    } });
    await prisma.studyPlan.create({ data: {
      id: ids.otherPlan,
      studentId: ids.otherStudent,
      title: 'Other plan',
      goal: 'Other goal',
      availableMinutesPerWeek: 60,
      startDate: isoOffset(-10 * 86_400_000),
      endDate: isoOffset(30 * 86_400_000),
      tasks: { create: [{
        id: ids.otherTask, topicId: ids.topic, title: 'Private task', goal: 'Private', expectedMinutes: 30,
        dueDate: isoOffset(86_400_000), priority: 'MEDIUM',
      }] },
    } });
    await prisma.lesson.create({ data: {
      id: ids.lesson,
      topicId: ids.topic,
      title: 'Quiz lesson',
      description: 'Quiz integration fixture',
      theoryContent: 'Fixture theory',
      exampleContent: 'Fixture example',
    } });
    await prisma.quiz.create({ data: {
      id: ids.quiz,
      lessonId: ids.lesson,
      title: 'Topic mastery quiz',
      questions: { create: questionIds.map((id, index) => ({
        id,
        prompt: `Question ${index + 1}`,
        options: [{ id: 'correct', label: 'Correct' }, { id: 'wrong', label: 'Wrong' }],
        correctOptionId: 'correct',
        explanation: 'Fixture explanation',
        position: index + 1,
      })) },
    } });
  });

  afterAll(async () => {
    if (prisma) {
      await prisma.quizAttempt.deleteMany({ where: { quizId: ids.quiz } });
      await prisma.quiz.deleteMany({ where: { id: ids.quiz } });
      await prisma.studyTask.deleteMany({ where: { studyPlanId: { in: [ids.ownPlan, ids.otherPlan] } } });
      await prisma.studyPlan.deleteMany({ where: { id: { in: [ids.ownPlan, ids.otherPlan] } } });
      await prisma.lesson.deleteMany({ where: { id: ids.lesson } });
      await prisma.assessmentResult.deleteMany({ where: { topicId: { in: [ids.topic, ids.otherTopic] } } });
      await prisma.topic.deleteMany({ where: { id: { in: [ids.topic, ids.otherTopic] } } });
      await prisma.user.deleteMany({ where: { id: { in: [ids.student, ids.otherStudent, ids.administrator, ids.disabledStudent, ids.emptyStudent] } } });
    }
    await app?.close();
  });

  beforeEach(async () => {
    await prisma.quizAttempt.deleteMany({ where: { quizId: ids.quiz } });
    await prisma.lesson.update({ where: { id: ids.lesson }, data: { isPublished: true } });
    await prisma.assessmentResult.deleteMany({ where: { studentId: ids.student, topicId: ids.topic } });
    await prisma.studyPlan.update({ where: { id: ids.ownPlan }, data: { status: 'ACTIVE', endDate: isoOffset(30 * 86_400_000) } });
    await prisma.studyTask.updateMany({ where: { studyPlanId: ids.ownPlan }, data: { status: 'TODO', completedAt: null } });
  });

  it('lists owned quiz attempts with stable numbering and filter options, including unpublished lessons', async () => {
    const first = await submitQuiz(2).expect(201);
    const second = await submitQuiz(3).expect(201);
    const third = await submitQuiz(5).expect(201);
    await prisma.quizAttempt.update({ where: { id: first.body.id }, data: { submittedAt: new Date('2026-12-20T12:00:00.000Z') } });
    await prisma.quizAttempt.update({ where: { id: second.body.id }, data: { submittedAt: new Date('2026-12-21T12:00:00.000Z') } });
    await prisma.quizAttempt.update({ where: { id: third.body.id }, data: { submittedAt: new Date('2026-12-22T12:00:00.000Z') } });
    const other = await submitQuiz(2, otherStudentToken).expect(201);

    const history = await quizHistory().expect(200);
    expect(history.body.items.map((item: { id: string; attemptNumber: number; classification: string }) => [item.id, item.attemptNumber, item.classification])).toEqual([
      [third.body.id, 3, 'GOOD'], [second.body.id, 2, 'NEEDS_REINFORCEMENT'], [first.body.id, 1, 'PRIORITY'],
    ]);
    expect(history.body.lessons).toEqual([{ id: ids.lesson, title: 'Quiz lesson' }]);

    const byLesson = await quizHistory({ lessonId: ids.lesson }).expect(200);
    expect(byLesson.body.items.map((item: { id: string }) => item.id)).toEqual([third.body.id, second.body.id, first.body.id]);
    const byDate = await quizHistory({ submittedFrom: '2026-12-21T12:00:00.000Z', submittedTo: '2026-12-21T12:00:00.000Z' }).expect(200);
    expect(byDate.body.items.map((item: { id: string; attemptNumber: number }) => [item.id, item.attemptNumber])).toEqual([[second.body.id, 2]]);
    const byClassification = await quizHistory({ classification: 'GOOD' }).expect(200);
    expect(byClassification.body.items.map((item: { id: string; attemptNumber: number }) => [item.id, item.attemptNumber])).toEqual([[third.body.id, 3]]);
    expect(byClassification.body.lessons).toEqual(history.body.lessons);

    const otherHistory = await quizHistory({}, otherStudentToken).expect(200);
    expect(otherHistory.body.items.map((item: { id: string; attemptNumber: number }) => [item.id, item.attemptNumber])).toEqual([[other.body.id, 1]]);
    const emptyHistory = await quizHistory({}, await token(ids.emptyStudent)).expect(200);
    expect(emptyHistory.body).toEqual({ items: [], lessons: [] });

    await prisma.lesson.update({ where: { id: ids.lesson }, data: { isPublished: false } });
    const unpublishedHistory = await quizHistory({ classification: 'GOOD' }).expect(200);
    expect(unpublishedHistory.body.items).toEqual([expect.objectContaining({ id: third.body.id, lessonTitle: 'Quiz lesson' })]);
    expect(unpublishedHistory.body.lessons).toEqual([{ id: ids.lesson, title: 'Quiz lesson' }]);

    await quizHistory({ submittedFrom: '2026-12-22T00:00:00.000Z', submittedTo: '2026-12-21T00:00:00.000Z' }).expect(400);
  });

  it('requires an active Student for listing and updates', async () => {
    await request(app.getHttpServer()).get('/api/v1/student/study-tasks').expect(401);
    await request(app.getHttpServer()).get('/api/v1/student/study-tasks')
      .set('Authorization', `Bearer ${await token(ids.administrator)}`).expect(403);
    await request(app.getHttpServer()).get('/api/v1/student/study-tasks')
      .set('Authorization', `Bearer ${await token(ids.disabledStudent)}`).expect(403);
    await request(app.getHttpServer()).patch(`/api/v1/student/study-tasks/${ids.overdueTask}/status`)
      .set('Authorization', `Bearer ${await token(ids.administrator)}`).send({ status: 'COMPLETED' }).expect(403);
    await request(app.getHttpServer()).patch(`/api/v1/student/study-tasks/${ids.overdueTask}/status`)
      .set('Authorization', `Bearer ${await token(ids.disabledStudent)}`).send({ status: 'COMPLETED' }).expect(403);
  });

  it('returns only own tasks for the current plan and returns empty current-plan values when none exists', async () => {
    const response = await request(app.getHttpServer()).get('/api/v1/student/study-tasks')
      .set('Authorization', `Bearer ${await token(ids.student)}`).expect(200);
    expect(response.body).toMatchObject({ planId: ids.ownPlan, planStatus: 'ACTIVE' });
    expect(response.body.items).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: ids.overdueTask, topic: { id: ids.topic, name: 'Task topic' }, expectedMinutes: 30, status: 'TODO' }),
      expect.objectContaining({ id: ids.nearDueTask, status: 'TODO' }),
      expect.objectContaining({ id: ids.dueNowTask, status: 'TODO' }),
    ]));
    expect(response.body.items).toHaveLength(3);
    expect(response.body.items[0]).not.toHaveProperty('studyPlanId');
    expect(response.body.items[0]).not.toHaveProperty('topicId');

    const empty = await request(app.getHttpServer()).get('/api/v1/student/study-tasks')
      .set('Authorization', `Bearer ${await token(ids.emptyStudent)}`).expect(200);
    expect(empty.body).toEqual({ planId: null, planStatus: null, items: [] });
  });

  it('validates the allowed statuses', async () => {
    const response = await patchStatus(ids.overdueTask, 'ARCHIVED');
    expect(response.status).toBe(400);
    expect(response.body.code).toBe('VALIDATION_ERROR');
    expect(await prisma.studyTask.findUnique({ where: { id: ids.overdueTask } })).toMatchObject({ status: 'TODO', completedAt: null });
  });

  it('completes and undoes tasks while keeping status, completedAt, plan, and progress consistent', async () => {
    const completed = await patchStatus(ids.overdueTask, 'COMPLETED').expect(200);
    expect(completed.body).toMatchObject({
      task: { id: ids.overdueTask, status: 'COMPLETED', completedAt: expect.any(String) },
      planStatus: 'ACTIVE',
      progress: { completedTasks: 1, totalTasks: 3, overdueTasks: 0 },
    });
    expect(completed.body.task.completedAt).not.toBeNull();
    expect(completed.body.progress.actualProgress).toBeCloseTo(100 / 3);

    await patchStatus(ids.nearDueTask, 'COMPLETED').expect(200);
    const last = await patchStatus(ids.dueNowTask, 'COMPLETED').expect(200);
    expect(last.body.planStatus).toBe('COMPLETED');
    const completedList = await request(app.getHttpServer()).get('/api/v1/student/study-tasks')
      .set('Authorization', `Bearer ${studentToken}`).expect(200);
    expect(completedList.body.planStatus).toBe('COMPLETED');
    expect(completedList.body.items.every((item: { status: string }) => item.status === 'COMPLETED')).toBe(true);

    const undone = await patchStatus(ids.nearDueTask, 'TODO').expect(200);
    expect(undone.body).toMatchObject({
      task: { id: ids.nearDueTask, status: 'TODO', completedAt: null },
      planStatus: 'ACTIVE',
      progress: { completedTasks: 2, totalTasks: 3 },
    });
    expect(await prisma.studyTask.findUnique({ where: { id: ids.nearDueTask } })).toMatchObject({ status: 'TODO', completedAt: null });
    expect(await prisma.studyPlan.findUnique({ where: { id: ids.ownPlan } })).toMatchObject({ status: 'ACTIVE' });
  });

  it('completes matching current-plan tasks after a GOOD Topic score and updates derived progress', async () => {
    const result = await submitQuiz(4).expect(201);
    expect(result.body.topicMastery).toMatchObject({ score: 80, classification: 'GOOD' });

    const tasks = await request(app.getHttpServer()).get('/api/v1/student/study-tasks')
      .set('Authorization', `Bearer ${studentToken}`).expect(200);
    expect(tasks.body.planStatus).toBe('COMPLETED');
    expect(tasks.body.items).toHaveLength(3);
    expect(tasks.body.items.every((item: { status: string; completedAt: string | null }) => item.status === 'COMPLETED' && item.completedAt)).toBe(true);
    expect(await prisma.studyTask.findUnique({ where: { id: ids.otherTask } })).toMatchObject({ status: 'TODO', completedAt: null });

    const progress = await request(app.getHttpServer()).get('/api/v1/student/progress')
      .set('Authorization', `Bearer ${studentToken}`).expect(200);
    expect(progress.body).toMatchObject({ hasCurrentPlan: true, planId: ids.ownPlan, metrics: { completedTasks: 3, totalTasks: 3, completionPercentage: 100 } });
  });

  it('leaves task and plan state unchanged when the aggregated Topic score is below GOOD', async () => {
    const result = await submitQuiz(3).expect(201);
    expect(result.body.topicMastery).toMatchObject({ score: 60, classification: 'NEEDS_REINFORCEMENT' });
    expect(await prisma.studyTask.count({ where: { studyPlanId: ids.ownPlan, status: 'TODO' } })).toBe(3);
    expect(await prisma.studyPlan.findUnique({ where: { id: ids.ownPlan } })).toMatchObject({ status: 'ACTIVE' });
  });

  it('keeps completedAt on a non-GOOD retake and completes a later manually undone task after a GOOD retake', async () => {
    await submitQuiz(4).expect(201);
    const initiallyCompletedAt = (await prisma.studyTask.findUnique({ where: { id: ids.overdueTask } }))?.completedAt;
    expect(initiallyCompletedAt).not.toBeNull();

    await submitQuiz(3).expect(201);
    expect(await prisma.studyTask.findUnique({ where: { id: ids.overdueTask } })).toMatchObject({ status: 'COMPLETED', completedAt: initiallyCompletedAt });

    await patchStatus(ids.overdueTask, 'TODO').expect(200);
    expect(await prisma.studyTask.findUnique({ where: { id: ids.overdueTask } })).toMatchObject({ status: 'TODO', completedAt: null });
    await submitQuiz(4).expect(201);
    expect(await prisma.studyTask.findUnique({ where: { id: ids.overdueTask } })).toMatchObject({ status: 'COMPLETED', completedAt: expect.any(Date) });
  });

  it('does not complete tasks from another Topic in the same current plan', async () => {
    await prisma.topic.create({ data: { id: ids.otherTopic, courseId: MVP_COURSE_ID, name: 'Other task topic' } });
    await prisma.studyTask.create({ data: {
      id: ids.otherTopicTask,
      studyPlanId: ids.ownPlan,
      topicId: ids.otherTopic,
      title: 'Other Topic task',
      goal: 'Practice a different Topic',
      expectedMinutes: 30,
      dueDate: isoOffset(5 * 86_400_000),
      priority: 'MEDIUM',
    } });

    try {
      await submitQuiz(4).expect(201);
      expect(await prisma.studyTask.findUnique({ where: { id: ids.otherTopicTask } })).toMatchObject({ status: 'TODO', completedAt: null });
      expect(await prisma.studyPlan.findUnique({ where: { id: ids.ownPlan } })).toMatchObject({ status: 'ACTIVE' });
      const progress = await request(app.getHttpServer()).get('/api/v1/student/progress')
        .set('Authorization', `Bearer ${studentToken}`).expect(200);
      expect(progress.body.metrics).toMatchObject({ completedTasks: 3, totalTasks: 4, completionPercentage: 75 });
    } finally {
      await prisma.studyTask.deleteMany({ where: { id: ids.otherTopicTask } });
      await prisma.topic.deleteMany({ where: { id: ids.otherTopic } });
    }
  });

  it('does not complete tasks in an archived plan or another Student plan', async () => {
    await prisma.studyPlan.update({ where: { id: ids.ownPlan }, data: { status: 'ARCHIVED' } });
    await submitQuiz(4).expect(201);

    expect(await prisma.studyTask.count({ where: { studyPlanId: ids.ownPlan, status: 'TODO' } })).toBe(3);
    expect(await prisma.studyTask.findUnique({ where: { id: ids.otherTask } })).toMatchObject({ status: 'TODO', completedAt: null });
    expect(await prisma.studyPlan.findUnique({ where: { id: ids.ownPlan } })).toMatchObject({ status: 'ARCHIVED' });
  });

  it('rolls the quiz attempt and task changes back when the derived plan update fails', async () => {
    const originalTransaction = (prisma as any).$transaction.bind(prisma);
    const transactionSpy = jest.spyOn(prisma as any, '$transaction').mockImplementation(async (callback: any, options: any) => {
      return originalTransaction(async (tx: any) => {
        tx.studyPlan.update = async () => { throw new Error('forced plan update failure'); };
        return callback(tx);
      }, options);
    });

    try {
      const response = await submitQuiz(4);
      expect(response.status).toBe(500);
      expect(response.body.code).toBe('DATABASE_FAILURE');
      expect(await prisma.quizAttempt.count({ where: { quizId: ids.quiz, studentId: ids.student } })).toBe(0);
      expect(await prisma.studyTask.count({ where: { studyPlanId: ids.ownPlan, status: 'TODO' } })).toBe(3);
      expect(await prisma.studyPlan.findUnique({ where: { id: ids.ownPlan } })).toMatchObject({ status: 'ACTIVE' });
    } finally {
      transactionSpy.mockRestore();
    }
  });

  it('keeps task and plan state consistent when a manual undo races with a GOOD quiz submission', async () => {
    await prisma.studyTask.updateMany({ where: { studyPlanId: ids.ownPlan }, data: { status: 'COMPLETED', completedAt: now } });
    await prisma.studyPlan.update({ where: { id: ids.ownPlan }, data: { status: 'COMPLETED' } });

    const [quizResponse, undoResponse] = await Promise.all([
      submitQuiz(4),
      patchStatus(ids.overdueTask, 'TODO'),
    ]);
    expect(quizResponse.status).toBe(201);
    expect(undoResponse.status).toBe(200);

    const todoCount = await prisma.studyTask.count({ where: { studyPlanId: ids.ownPlan, status: 'TODO' } });
    const plan = await prisma.studyPlan.findUnique({ where: { id: ids.ownPlan } });
    expect(plan?.status).toBe(todoCount === 0 ? 'COMPLETED' : 'ACTIVE');
    const progress = await request(app.getHttpServer()).get('/api/v1/student/progress')
      .set('Authorization', `Bearer ${studentToken}`).expect(200);
    expect(progress.body.metrics.completedTasks).toBe(3 - todoCount);
  });

  it('keeps an expired plan ACTIVE with overdue TODO work', async () => {
    await prisma.studyPlan.update({ where: { id: ids.ownPlan }, data: { endDate: isoOffset(-86_400_000) } });
    const response = await request(app.getHttpServer()).get('/api/v1/student/study-tasks')
      .set('Authorization', `Bearer ${await token(ids.student)}`).expect(200);
    expect(response.body.planStatus).toBe('ACTIVE');
    expect(response.body.items).toContainEqual(expect.objectContaining({ id: ids.overdueTask, status: 'TODO' }));
  });

  it('rolls the task update back when the derived plan update fails', async () => {
    await prisma.studyTask.updateMany({
      where: { id: { in: [ids.nearDueTask, ids.dueNowTask] } },
      data: { status: 'COMPLETED', completedAt: now },
    });
    const originalTransaction = (prisma as any).$transaction.bind(prisma);
    const transactionSpy = jest.spyOn(prisma as any, '$transaction').mockImplementation(async (callback: any, options: any) => {
      return originalTransaction(async (tx: any) => {
        tx.studyPlan.update = async () => { throw new Error('forced plan update failure'); };
        return callback(tx);
      }, options);
    });

    try {
      const response = await patchStatus(ids.overdueTask, 'COMPLETED');
      expect(response.status).toBe(500);
      expect(response.body.code).toBe('DATABASE_FAILURE');
      expect(await prisma.studyTask.findUnique({ where: { id: ids.overdueTask } })).toMatchObject({ status: 'TODO', completedAt: null });
      expect(await prisma.studyPlan.findUnique({ where: { id: ids.ownPlan } })).toMatchObject({ status: 'ACTIVE' });
    } finally {
      transactionSpy.mockRestore();
    }
  });

  it('does not expose or update another Student task and rejects archived-plan updates', async () => {
    const foreign = await patchStatus(ids.otherTask, 'COMPLETED');
    expect(foreign.status).toBe(403);
    expect(foreign.body.code).toBe('FORBIDDEN_RESOURCE');
    expect(await prisma.studyTask.findUnique({ where: { id: ids.otherTask } })).toMatchObject({ status: 'TODO', completedAt: null });

    const missing = await patchStatus('93000000-0000-4000-8000-000000000099', 'COMPLETED');
    expect(missing.status).toBe(404);
    expect(missing.body.code).toBe('RESOURCE_NOT_FOUND');

    await prisma.studyPlan.update({ where: { id: ids.ownPlan }, data: { status: 'ARCHIVED' } });
    const archived = await patchStatus(ids.overdueTask, 'COMPLETED');
    expect(archived.status).toBe(409);
    expect(archived.body.code).toBe('TASK_NOT_IN_CURRENT_PLAN');
    expect(await prisma.studyTask.findUnique({ where: { id: ids.overdueTask } })).toMatchObject({ status: 'TODO', completedAt: null });
    await request(app.getHttpServer()).get('/api/v1/student/study-tasks')
      .set('Authorization', `Bearer ${studentToken}`).expect(200).expect(({ body }) => {
        expect(body).toEqual({ planId: null, planStatus: null, items: [] });
      });
  });

  it('serializes concurrent completion of the last tasks and keeps task-plan state consistent', async () => {
    await prisma.studyTask.updateMany({ where: { studyPlanId: ids.ownPlan }, data: { status: 'COMPLETED', completedAt: now } });
    await prisma.studyPlan.update({ where: { id: ids.ownPlan }, data: { status: 'COMPLETED' } });
    await prisma.studyTask.updateMany({ where: { id: { in: [ids.overdueTask, ids.nearDueTask] } }, data: { status: 'TODO', completedAt: null } });
    await prisma.studyPlan.update({ where: { id: ids.ownPlan }, data: { status: 'ACTIVE' } });
    const [first, second] = await Promise.all([
      patchStatus(ids.overdueTask, 'COMPLETED'),
      patchStatus(ids.nearDueTask, 'COMPLETED'),
    ]);
    expect([first.status, second.status].every((status) => status === 200)).toBe(true);
    expect(await prisma.studyPlan.findUnique({ where: { id: ids.ownPlan } })).toMatchObject({ status: 'COMPLETED' });
    expect(await prisma.studyTask.count({ where: { studyPlanId: ids.ownPlan, status: 'TODO' } })).toBe(0);
  });
});
