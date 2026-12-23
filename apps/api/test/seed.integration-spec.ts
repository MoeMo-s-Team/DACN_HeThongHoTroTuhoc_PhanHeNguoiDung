import { createHash, randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { PrismaClient } from '@prisma/client';
import { MVP_COURSE_ID } from '../src/common/mvp-course';
import { requireTestDatabaseUrl } from '../prisma/test-database-url';

const ids = {
  studentOne: '10000000-0000-4000-8000-000000000001',
  studentTwo: '10000000-0000-4000-8000-000000000002',
  teacher: '10000000-0000-4000-8000-000000000003',
  admin: '10000000-0000-4000-8000-000000000004',
  disabled: '10000000-0000-4000-8000-000000000005',
  newTeacher: '10000000-0000-4000-8000-000000000014',
  students: Array.from({ length: 8 }, (_, index) => `10000000-0000-4000-8000-${String(index + 6).padStart(12, '0')}`),
  classOne: '30000000-0000-4000-8000-000000000001',
  classTwo: '30000000-0000-4000-8000-000000000002',
  classThree: '30000000-0000-4000-8000-000000000003',
  activePlan: '40000000-0000-4000-8000-000000000001',
  emptyTasksPlan: '40000000-0000-4000-8000-000000000009',
  dataStructures: '20000000-0000-4000-8000-000000000005',
  algorithms: '20000000-0000-4000-8000-000000000002',
} as const;

type Snapshot = Record<string, Record<string, string>>;

function run(command: string, args: string[], databaseUrl: string) {
  const result = spawnSync(command, args, {
    cwd: process.cwd(),
    encoding: 'utf8',
    env: { ...process.env, DATABASE_URL: databaseUrl },
    shell: process.platform === 'win32',
  });
  return { status: result.status, error: result.error?.message, output: `${result.stdout ?? ''}${result.stderr ?? ''}`.slice(-1200) };
}

async function withIsolatedDatabase<T>(test: (prisma: PrismaClient, databaseUrl: string) => Promise<T>): Promise<T> {
  const baseUrl = requireTestDatabaseUrl();
  const schema = `seed_test_${randomUUID().replaceAll('-', '')}`;
  const admin = new PrismaClient({ datasourceUrl: baseUrl });
  const schemaUrl = new URL(baseUrl);
  schemaUrl.searchParams.set('schema', schema);
  await admin.$executeRawUnsafe(`CREATE SCHEMA "${schema}"`);

  try {
    const migration = run('pnpm', ['exec', 'prisma', 'migrate', 'deploy'], schemaUrl.toString());
    if (migration.status !== 0) throw new Error(`Temporary schema migration failed: ${migration.error ?? migration.status}`);
    const prisma = new PrismaClient({ datasourceUrl: schemaUrl.toString() });
    try {
      return await test(prisma, schemaUrl.toString());
    } finally {
      await prisma.$disconnect();
    }
  } finally {
    await admin.$executeRawUnsafe(`DROP SCHEMA "${schema}" CASCADE`);
    await admin.$disconnect();
  }
}

async function snapshot(prisma: PrismaClient): Promise<Snapshot> {
  const [users, courses, topics, classes, members, results, plans, tasks, feedback] = await Promise.all([
    prisma.user.findMany({ orderBy: { id: 'asc' } }),
    prisma.course.findMany({ orderBy: { id: 'asc' } }),
    prisma.topic.findMany({ orderBy: { id: 'asc' } }),
    prisma.class.findMany({ orderBy: { id: 'asc' } }),
    prisma.classMember.findMany({ orderBy: [{ classId: 'asc' }, { studentId: 'asc' }] }),
    prisma.assessmentResult.findMany({ orderBy: { id: 'asc' } }),
    prisma.studyPlan.findMany({ orderBy: { id: 'asc' } }),
    prisma.studyTask.findMany({ orderBy: { id: 'asc' } }),
    prisma.feedback.findMany({ orderBy: { id: 'asc' } }),
  ]);
  const keyedRows = (rows: Array<{ id?: string; classId?: string; studentId?: string } & object>) => Object.fromEntries(
    rows.map((row) => {
      const key = 'id' in row ? row.id : `${row.classId}:${row.studentId}`;
      return [key, createHash('sha256').update(JSON.stringify(row)).digest('hex')];
    }),
  );
  return {
    users: keyedRows(users),
    courses: keyedRows(courses),
    topics: keyedRows(topics),
    classes: keyedRows(classes),
    members: keyedRows(members),
    results: keyedRows(results),
    plans: keyedRows(plans),
    tasks: keyedRows(tasks),
    feedback: keyedRows(feedback),
  };
}

async function createExistingDemoRows(prisma: PrismaClient) {
  const now = new Date();
  await prisma.user.createMany({ data: [
    { id: ids.studentOne, fullName: 'Preserved Student One', email: 'student.one@example.test', passwordHash: 'sentinel-hash-1', role: 'STUDENT' },
    { id: ids.studentTwo, fullName: 'Preserved Student Two', email: 'student.two@example.test', passwordHash: 'sentinel-hash-2', role: 'STUDENT' },
    { id: ids.teacher, fullName: 'Preserved Teacher', email: 'teacher@example.test', passwordHash: 'sentinel-hash-3', role: 'TEACHER' },
    { id: ids.admin, fullName: 'Preserved Admin', email: 'admin@example.test', passwordHash: 'sentinel-hash-4', role: 'ADMINISTRATOR' },
    { id: ids.disabled, fullName: 'Preserved Disabled', email: 'disabled.student@example.test', passwordHash: 'sentinel-hash-5', role: 'STUDENT', status: 'DISABLED' },
  ] });
  await prisma.course.create({ data: { id: MVP_COURSE_ID, name: 'Preserved Course', description: 'sentinel' } });
  const topics = [
    [ids.algorithms, 'Algorithms'],
    ['20000000-0000-4000-8000-000000000003', 'Databases'],
    ['20000000-0000-4000-8000-000000000004', 'Networking'],
    [ids.dataStructures, 'Cấu trúc dữ liệu'],
    ['20000000-0000-4000-8000-000000000006', 'JavaScript'],
    ['20000000-0000-4000-8000-000000000007', 'Database'],
    ['20000000-0000-4000-8000-000000000008', 'Testing'],
    ['20000000-0000-4000-8000-000000000009', 'API'],
    ['20000000-0000-4000-8000-000000000010', 'Git'],
  ] as const;
  await prisma.topic.createMany({ data: topics.map(([id, name]) => ({ id, courseId: MVP_COURSE_ID, name })) });
  await prisma.class.createMany({ data: [
    { id: ids.classOne, name: 'Preserved Class A', teacherId: ids.teacher },
    { id: ids.classTwo, name: 'Preserved Class B', teacherId: ids.teacher },
  ] });
  await prisma.classMember.createMany({ data: [
    { classId: ids.classOne, studentId: ids.studentOne },
    { classId: ids.classOne, studentId: ids.studentTwo },
    { classId: ids.classTwo, studentId: ids.studentOne },
  ] });
  await prisma.assessmentResult.create({ data: {
    id: '50000000-0000-4000-8000-000000000001', studentId: ids.studentOne, topicId: ids.dataStructures,
    score: 41, evaluatedAt: new Date(now.getTime() - 35 * 24 * 60 * 60 * 1000),
  } });
  await prisma.studyPlan.createMany({ data: [
    { id: ids.activePlan, studentId: ids.studentOne, title: 'Preserved active plan', goal: 'sentinel',
      availableMinutesPerWeek: 99, startDate: new Date('2026-10-01T00:00:00.000Z'),
      endDate: new Date('2026-12-31T23:59:59.000Z'), status: 'ACTIVE' },
    { id: '40000000-0000-4000-8000-000000000002', studentId: ids.studentTwo, title: 'Preserved completed plan', goal: 'sentinel',
      availableMinutesPerWeek: 99, startDate: new Date(now.getTime() - 40 * 24 * 60 * 60 * 1000),
      endDate: new Date(now.getTime() + 40 * 24 * 60 * 60 * 1000), status: 'COMPLETED' },
  ] });
  await prisma.studyTask.create({ data: {
    id: '60000000-0000-4000-8000-000000000001', studyPlanId: ids.activePlan, topicId: ids.algorithms,
    title: 'Preserved task', goal: 'sentinel', expectedMinutes: 99, dueDate: new Date(now.getTime() - 24 * 60 * 60 * 1000),
    priority: 'LOW', status: 'COMPLETED', completedAt: now,
  } });
  await prisma.feedback.create({ data: {
    id: '70000000-0000-4000-8000-000000000001', userId: ids.studentOne, tag: 'UI_UX', rating: 5, content: 'sentinel',
  } });
}

async function verifyScenarios(prisma: PrismaClient) {
  const activeStudents = await prisma.user.count({ where: { role: 'STUDENT', status: 'ACTIVE' } });
  const teachers = await prisma.user.count({ where: { role: 'TEACHER' } });
  const classes = await prisma.class.count();
  expect(activeStudents).toBe(10);
  expect(teachers).toBe(2);
  expect(classes).toBe(3);

  const newStudentIds = ids.students;
  const results = await prisma.assessmentResult.findMany({
    where: { studentId: { in: [ids.studentOne, ids.studentTwo, ...newStudentIds] }, topic: { courseId: MVP_COURSE_ID } },
    orderBy: { evaluatedAt: 'desc' },
    select: { studentId: true, topicId: true, score: true },
  });
  const latest = new Map<string, { studentId: string; topicId: string; score: number }>();
  for (const result of results) {
    const key = `${result.studentId}:${result.topicId}`;
    if (!latest.has(key)) latest.set(key, { ...result, score: Number(result.score) });
  }

  const classMembers = await prisma.classMember.findMany({
    where: { classId: { in: [ids.classOne, ids.classTwo, ids.classThree] } },
  });
  const topicAverages = (classId: string) => {
    const memberIds = new Set(classMembers.filter((member) => member.classId === classId).map((member) => member.studentId));
    const byTopic = new Map<string, number[]>();
    for (const result of latest.values()) {
      if (!memberIds.has(result.studentId)) continue;
      byTopic.set(result.topicId, [...(byTopic.get(result.topicId) ?? []), result.score]);
    }
    return [...byTopic.values()].map((scores) => scores.reduce((sum, score) => sum + score, 0) / scores.length);
  };
  expect(topicAverages(ids.classOne).every((average) => average >= 60)).toBe(true);
  expect(topicAverages(ids.classTwo).some((average) => average < 60)).toBe(true);

  const studentSevenId = newStudentIds[4];
  const studentSevenScores = [...latest.values()].filter((result) => result.studentId === studentSevenId).map((result) => result.score);
  expect(studentSevenScores.length).toBeGreaterThan(0);
  expect(studentSevenScores.reduce((sum, score) => sum + score, 0) / studentSevenScores.length).toBeLessThan(60);
  const currentPlan = await prisma.studyPlan.findFirst({
    where: { studentId: studentSevenId, status: { in: ['ACTIVE', 'COMPLETED'] } },
    include: { tasks: true },
  });
  expect(currentPlan).not.toBeNull();
  const tasks = currentPlan!.tasks;
  const now = new Date();
  const completed = tasks.filter((task) => task.status === 'COMPLETED').length;
  const actualProgress = completed / tasks.length * 100;
  const dueByNow = tasks.filter((task) => task.dueDate <= now).length;
  const expectedProgress = dueByNow / tasks.length * 100;
  expect(tasks.filter((task) => task.status === 'TODO' && task.dueDate < now).length).toBeGreaterThanOrEqual(2);
  expect(tasks.some((task) => task.status === 'TODO' && task.dueDate > now && task.dueDate <= new Date(now.getTime() + 48 * 60 * 60 * 1000))).toBe(true);
  expect(actualProgress).toBeLessThan(expectedProgress - 20);

  const classThreeStudents = classMembers.filter((member) => member.classId === ids.classThree).map((member) => member.studentId);
  expect(classThreeStudents).toEqual(newStudentIds.slice(6));
  expect(await prisma.assessmentResult.count({ where: { studentId: { in: classThreeStudents } } })).toBe(0);
  expect(await prisma.studyPlan.count({ where: { studentId: { in: classThreeStudents }, status: { in: ['ACTIVE', 'COMPLETED'] }, tasks: { some: {} } } })).toBe(0);

  const emptyTasksPlan = await prisma.studyPlan.findUnique({ where: { id: ids.emptyTasksPlan }, include: { tasks: true } });
  expect(emptyTasksPlan).toMatchObject({ studentId: newStudentIds[6], status: 'ACTIVE', tasks: [] });

  const historyCounts = await prisma.assessmentResult.groupBy({ by: ['studentId', 'topicId'], where: { studentId: { in: newStudentIds.slice(0, 6) } }, _count: { _all: true } });
  expect(historyCounts.every(({ _count }) => _count._all >= 2 && _count._all <= 4)).toBe(true);
}

describe('development seed (PostgreSQL)', () => {
  jest.setTimeout(120_000);

  it('preserves existing rows and is idempotent across two runs', async () => {
    await withIsolatedDatabase(async (prisma, databaseUrl) => {
      await createExistingDemoRows(prisma);
      const before = await snapshot(prisma);
      const firstRun = run('pnpm', ['exec', 'tsx', 'prisma/seed.ts'], databaseUrl);
      expect(firstRun.error).toBeUndefined();
      if (firstRun.status !== 0) throw new Error(`First seed run failed: ${firstRun.output}`);
      expect(firstRun.status).toBe(0);
      const afterFirstRun = await snapshot(prisma);
      for (const [table, rows] of Object.entries(before)) {
        if (table === 'topics') continue;
        for (const [key, digest] of Object.entries(rows)) expect(afterFirstRun[table][key]).toBe(digest);
      }
      expect(await prisma.topic.count({ where: { courseId: MVP_COURSE_ID } })).toBe(9);
      expect(await prisma.topic.findFirst({ where: { courseId: MVP_COURSE_ID, name: 'Databases' } })).toBeNull();
      await verifyScenarios(prisma);

      const secondRun = run('pnpm', ['exec', 'tsx', 'prisma/seed.ts'], databaseUrl);
      expect(secondRun.error).toBeUndefined();
      if (secondRun.status !== 0) throw new Error(`Second seed run failed: ${secondRun.output}`);
      expect(secondRun.status).toBe(0);
      expect(await snapshot(prisma)).toEqual(afterFirstRun);
    });
  });

  it('merges legacy Database references without changing learning history and keeps seed idempotent', async () => {
    await withIsolatedDatabase(async (prisma, databaseUrl) => {
      const initialSeed = run('pnpm', ['exec', 'tsx', 'prisma/seed.ts'], databaseUrl);
      if (initialSeed.status !== 0) throw new Error(`Initial seed failed: ${initialSeed.output}`);

      const preservedLessonId = '21000000-0000-4000-8000-000000000001';
      const preservedContent = 'Student-authored lesson content';
      await prisma.lesson.update({ where: { id: preservedLessonId }, data: { theoryContent: preservedContent } });
      const legacyTopicId = '20000000-0000-4000-8000-000000000003';
      const keeperTopicId = '20000000-0000-4000-8000-000000000007';
      const lessonId = '21000000-0000-4000-8000-000000000099';
      const quizId = '22000000-0000-4000-8000-000000000099';
      const questionId = '23000000-0000-4000-8000-000000000099';
      const attemptId = '24000000-0000-4000-8000-000000000099';
      const assessmentId = '80000000-0000-4000-8000-000000000099';
      const taskId = '60000000-0000-4000-8000-000000000099';
      const existingClassResultId = '80000000-0000-4000-8000-000000000098';
      await prisma.assessmentResult.create({ data: {
        id: existingClassResultId, studentId: ids.students[6], topicId: ids.algorithms,
        score: 51, evaluatedAt: new Date('2026-12-02T00:00:00.000Z'),
      } });
      await prisma.topic.create({ data: { id: legacyTopicId, courseId: MVP_COURSE_ID, name: 'Databases' } });
      await prisma.lesson.create({ data: {
        id: lessonId, topicId: legacyTopicId, title: 'Legacy database lesson', description: 'preserve',
        theoryContent: 'preserve', exampleContent: 'preserve',
      } });
      await prisma.quiz.create({ data: { id: quizId, lessonId, title: 'Legacy quiz' } });
      await prisma.quizQuestion.create({ data: {
        id: questionId, quizId, prompt: 'Legacy question', options: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }],
        correctOptionId: 'a', explanation: 'preserve', position: 0,
      } });
      await prisma.quizAttempt.create({ data: {
        id: attemptId, studentId: ids.studentOne, quizId, correctAnswers: 1, totalQuestions: 1,
        score: 100, review: [], submittedAt: new Date('2026-12-01T00:00:00.000Z'),
      } });
      await prisma.assessmentResult.create({ data: {
        id: assessmentId, studentId: ids.studentOne, topicId: legacyTopicId,
        score: 42, evaluatedAt: new Date('2026-12-02T00:00:00.000Z'),
      } });
      await prisma.studyTask.create({ data: {
        id: taskId, studyPlanId: ids.activePlan, topicId: legacyTopicId, lessonId, title: 'Legacy task',
        goal: 'preserve', expectedMinutes: 25, dueDate: new Date('2026-12-15T00:00:00.000Z'),
        priority: 'MEDIUM', status: 'COMPLETED', completedAt: new Date('2026-12-10T00:00:00.000Z'),
      } });
      const contextId = '90000000-0000-4000-8000-000000000099';
      await prisma.temporaryContext.create({ data: {
        id: contextId, opaqueRef: 'legacy-topic-preview-test', contextType: 'STUDY_PLAN_PREVIEW',
        ownerUserId: ids.studentOne, resourceKey: ids.activePlan,
        payload: { preview: { tasks: [{ topic: { id: legacyTopicId, name: 'Databases' } }] } },
        expiresAt: new Date('2027-01-01T00:00:00.000Z'), retentionUntil: new Date('2027-01-02T00:00:00.000Z'),
      } });
      const teacherReport = await prisma.classAnalysisReport.create({ data: {
        classId: ids.classOne,
        inputSnapshot: { topicAverageScores: [{ topicId: legacyTopicId, topicName: 'Databases', averageScore: 42 }] },
        analysisResult: { summary: 'Historical analysis', weakTopics: [{ topicId: legacyTopicId, topicName: 'Databases', reason: 'Original reason' }] },
      } });
      const adminReport = await prisma.feedbackAnalysis.create({ data: {
        inputSnapshot: { filter: { topicId: legacyTopicId }, feedbackIds: [], totalFeedback: 0, tagStatistics: [] },
        analysisResult: { summary: 'Historical feedback', issueGroups: [{ description: `Review ${legacyTopicId}` }], priorityAreas: [] },
      } });
      const before = {
        attempts: await prisma.quizAttempt.count(),
        assessments: await prisma.assessmentResult.count(),
        plans: await prisma.studyPlan.count(),
        tasks: await prisma.studyTask.count(),
        questions: await prisma.quizQuestion.count(),
      };

      for (let runIndex = 0; runIndex < 2; runIndex++) {
        const mergedSeed = run('pnpm', ['exec', 'tsx', 'prisma/seed.ts'], databaseUrl);
        if (mergedSeed.status !== 0) throw new Error(`Merge seed failed: ${mergedSeed.output}`);
        expect(mergedSeed.status).toBe(0);
        expect(await prisma.classAnalysisReport.findUnique({ where: { id: teacherReport.id } })).toEqual(teacherReport);
        expect(await prisma.feedbackAnalysis.findUnique({ where: { id: adminReport.id } })).toEqual(adminReport);
      }

      expect(await prisma.topic.count({ where: { courseId: MVP_COURSE_ID } })).toBe(9);
      expect(await prisma.topic.findUnique({ where: { id: legacyTopicId } })).toBeNull();
      expect(await prisma.lesson.findUnique({ where: { id: lessonId }, select: { topicId: true } })).toEqual({ topicId: keeperTopicId });
      expect(await prisma.lesson.findUnique({ where: { id: preservedLessonId }, select: { theoryContent: true } }))
        .toEqual({ theoryContent: preservedContent });
      expect(await prisma.quiz.findUnique({ where: { id: quizId }, select: { lessonId: true } })).toEqual({ lessonId });
      expect(await prisma.quizQuestion.findUnique({ where: { id: questionId }, select: { quizId: true } })).toEqual({ quizId });
      const preservedAttempt = await prisma.quizAttempt.findUnique({ where: { id: attemptId }, select: { id: true, quizId: true, score: true } });
      expect(preservedAttempt?.id).toBe(attemptId);
      expect(preservedAttempt?.quizId).toBe(quizId);
      expect(Number(preservedAttempt?.score)).toBe(100);
      const preservedAssessment = await prisma.assessmentResult.findUnique({ where: { id: assessmentId }, select: { topicId: true, score: true } });
      expect(preservedAssessment?.topicId).toBe(keeperTopicId);
      expect(Number(preservedAssessment?.score)).toBe(42);
      expect(await prisma.studyTask.findUnique({ where: { id: taskId }, select: { topicId: true, lessonId: true, status: true } }))
        .toEqual({ topicId: keeperTopicId, lessonId, status: 'COMPLETED' });
      expect(await prisma.temporaryContext.findUnique({ where: { id: contextId }, select: { payload: true } }))
        .toEqual({ payload: { preview: { tasks: [{ topic: { id: keeperTopicId, name: 'Database' } }] } } });
      expect(await prisma.quizAttempt.count()).toBe(before.attempts);
      expect(await prisma.assessmentResult.count()).toBe(before.assessments);
      expect(Number((await prisma.assessmentResult.findUnique({ where: { id: existingClassResultId }, select: { score: true } }))?.score)).toBe(51);
      expect(await prisma.studyPlan.count()).toBe(before.plans);
      expect(await prisma.studyTask.count()).toBe(before.tasks);
      expect(await prisma.quizQuestion.count()).toBe(before.questions);
      expect(await prisma.lesson.count({ where: { topicId: keeperTopicId } })).toBe(5);
      const operatingSystemsId = '20000000-0000-4000-8000-000000000011';
      expect(await prisma.lesson.count({ where: { topicId: operatingSystemsId } })).toBe(3);
      expect(await prisma.quiz.count({ where: { lesson: { topicId: operatingSystemsId } } })).toBe(3);
      const operatingSystemsQuestions = await prisma.quizQuestion.findMany({
        where: { quiz: { lesson: { topicId: operatingSystemsId } } },
      });
      expect(operatingSystemsQuestions).toHaveLength(15);
      for (const question of operatingSystemsQuestions) {
        expect(Array.isArray(question.options) ? question.options : []).toHaveLength(4);
        const options = Array.isArray(question.options) ? question.options as Array<{ id: string }> : [];
        expect(options.filter(({ id }) => id === question.correctOptionId)).toHaveLength(1);
        expect(question.explanation.length).toBeGreaterThan(0);
      }
      expect(await prisma.lesson.findUnique({ where: { id: '21000000-0000-4000-8000-000000000012' }, select: { theoryContent: true } }))
        .toMatchObject({ theoryContent: expect.stringContaining('Chủ đề cung cấp kiến thức nền tảng') });
    });
  });

  it('rejects unexpected duplicate Database names without partially consolidating live references', async () => {
    await withIsolatedDatabase(async (prisma, databaseUrl) => {
      const initialSeed = run('pnpm', ['exec', 'tsx', 'prisma/seed.ts'], databaseUrl);
      if (initialSeed.status !== 0) throw new Error(`Initial seed failed: ${initialSeed.output}`);
      const legacyTopicId = '20000000-0000-4000-8000-000000000003';
      await prisma.topic.createMany({ data: [
        { id: legacyTopicId, courseId: MVP_COURSE_ID, name: 'Databases' },
        { id: '20000000-0000-4000-8000-000000000099', courseId: MVP_COURSE_ID, name: 'Database' },
      ] });
      await prisma.assessmentResult.create({ data: {
        id: '80000000-0000-4000-8000-000000000099', studentId: ids.studentOne,
        topicId: legacyTopicId, score: 42, evaluatedAt: new Date('2026-12-01T00:00:00.000Z'),
      } });
      const before = await snapshot(prisma);
      const rejectedSeed = run('pnpm', ['exec', 'tsx', 'prisma/seed.ts'], databaseUrl);
      expect(rejectedSeed.error).toBeUndefined();
      expect(rejectedSeed.status).not.toBe(0);
      expect(rejectedSeed.output).toContain('Topic merge stopped');
      expect(await snapshot(prisma)).toEqual(before);
    });
  });

  it('adds the empty-plan fixture without changing existing task state or accepting a conflicting Student 09 plan', async () => {
    await withIsolatedDatabase(async (prisma, databaseUrl) => {
      const initialSeed = run('pnpm', ['exec', 'tsx', 'prisma/seed.ts'], databaseUrl);
      expect(initialSeed.status).toBe(0);

      const studentSevenPlanId = '40000000-0000-4000-8000-000000000007';
      const overdueTasks = await prisma.studyTask.findMany({
        where: { studyPlanId: studentSevenPlanId, status: 'TODO', dueDate: { lt: new Date() } },
        orderBy: { dueDate: 'asc' },
        take: 2,
        select: { id: true },
      });
      expect(overdueTasks).toHaveLength(2);
      const completedAt = new Date();
      await prisma.studyTask.updateMany({
        where: { id: { in: overdueTasks.map(({ id }) => id) } },
        data: { status: 'COMPLETED', completedAt },
      });
      await prisma.studyPlan.delete({ where: { id: ids.emptyTasksPlan } });
      const preservedTasks = await prisma.studyTask.findMany({ where: { studyPlanId: studentSevenPlanId }, orderBy: { id: 'asc' } });

      const additiveSeed = run('pnpm', ['exec', 'tsx', 'prisma/seed.ts'], databaseUrl);
      if (additiveSeed.status !== 0) throw new Error(`Additive seed failed: ${additiveSeed.output}`);
      expect(await prisma.studyTask.findMany({ where: { studyPlanId: studentSevenPlanId }, orderBy: { id: 'asc' } })).toEqual(preservedTasks);
      expect(await prisma.studyPlan.findUnique({ where: { id: ids.emptyTasksPlan }, include: { tasks: true } }))
        .toMatchObject({ studentId: ids.students[6], status: 'ACTIVE', tasks: [] });

      await prisma.studyPlan.delete({ where: { id: ids.emptyTasksPlan } });
      const otherCurrentPlanId = '40000000-0000-4000-8000-000000000099';
      await prisma.studyPlan.create({ data: {
        id: otherCurrentPlanId,
        studentId: ids.students[6],
        title: 'Existing Student 09 plan',
        goal: 'sentinel',
        availableMinutesPerWeek: 120,
        startDate: new Date(),
        endDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        status: 'ACTIVE',
      } });
      const conflictingPlanSeed = run('pnpm', ['exec', 'tsx', 'prisma/seed.ts'], databaseUrl);
      expect(conflictingPlanSeed.status).not.toBe(0);
      expect(conflictingPlanSeed.output).toContain('Student 09 already has a current StudyPlan');
      expect(await prisma.studyPlan.findUnique({ where: { id: ids.emptyTasksPlan } })).toBeNull();
      expect(await prisma.studyPlan.findUnique({ where: { id: otherCurrentPlanId } })).not.toBeNull();

      await prisma.studyPlan.delete({ where: { id: otherCurrentPlanId } });
      await prisma.user.update({ where: { id: ids.students[6] }, data: { status: 'DISABLED' } });
      const disabledStudentSeed = run('pnpm', ['exec', 'tsx', 'prisma/seed.ts'], databaseUrl);
      expect(disabledStudentSeed.status).not.toBe(0);
      expect(disabledStudentSeed.output).toContain('the empty-plan fixture requires an ACTIVE Student');
      expect(await prisma.studyPlan.findUnique({ where: { id: ids.emptyTasksPlan } })).toBeNull();
    });
  });

  it('rejects fixed user ID or email conflicts before inserting other fixtures', async () => {
    await withIsolatedDatabase(async (prisma, databaseUrl) => {
      await prisma.user.createMany({ data: [
        { id: ids.students[0], fullName: 'Conflicting ID', email: 'conflict.id@example.test', passwordHash: 'sentinel', role: 'STUDENT' },
        { id: '10000000-0000-4000-8000-000000000099', fullName: 'Conflicting email', email: 'student.04@example.test', passwordHash: 'sentinel', role: 'STUDENT' },
      ] });
      const failedRun = run('pnpm', ['exec', 'tsx', 'prisma/seed.ts'], databaseUrl);
      expect(failedRun.error).toBeUndefined();
      expect(failedRun.status).not.toBe(0);
      expect(await prisma.user.count()).toBe(2);
      expect(await prisma.course.count()).toBe(0);
      expect(await prisma.class.count()).toBe(0);
      expect(await prisma.assessmentResult.count()).toBe(0);
    });
  });

  it('rejects an existing Class C member with results before inserting fixtures', async () => {
    await withIsolatedDatabase(async (prisma, databaseUrl) => {
      const extraStudentId = '10000000-0000-4000-8000-000000000099';
      await prisma.user.createMany({ data: [
        { id: ids.newTeacher, fullName: 'Teacher Two', email: 'teacher.two@example.test', passwordHash: 'sentinel', role: 'TEACHER' },
        { id: extraStudentId, fullName: 'Existing Class C Student', email: 'extra.class.c@example.test', passwordHash: 'sentinel', role: 'STUDENT' },
      ] });
      await prisma.course.create({ data: { id: MVP_COURSE_ID, name: 'Existing Course' } });
      await prisma.topic.create({ data: { id: ids.dataStructures, courseId: MVP_COURSE_ID, name: 'Cấu trúc dữ liệu' } });
      await prisma.class.create({ data: { id: ids.classThree, name: 'Existing Class C', teacherId: ids.newTeacher } });
      await prisma.classMember.create({ data: { classId: ids.classThree, studentId: extraStudentId } });
      await prisma.assessmentResult.create({ data: {
        id: '80000000-0000-4000-8000-000000000001', studentId: extraStudentId, topicId: ids.dataStructures,
        score: 45, evaluatedAt: new Date(),
      } });
      const failedRun = run('pnpm', ['exec', 'tsx', 'prisma/seed.ts'], databaseUrl);
      expect(failedRun.error).toBeUndefined();
      expect(failedRun.status).not.toBe(0);
      expect(await prisma.user.count()).toBe(2);
      expect(await prisma.class.count()).toBe(1);
      expect(await prisma.classMember.count()).toBe(1);
      expect(await prisma.assessmentResult.count()).toBe(1);
    });
  });

  it.each(['COMPLETED', 'ARCHIVED'] as const)('rejects a %s fixture plan that would receive missing TODO tasks', async (status) => {
    await withIsolatedDatabase(async (prisma, databaseUrl) => {
      const studentId = ids.students[0];
      const now = new Date();
      await prisma.user.create({ data: {
        id: studentId, fullName: 'Existing Student 03', email: 'student.03@example.test',
        passwordHash: 'sentinel', role: 'STUDENT',
      } });
      await prisma.studyPlan.create({ data: {
        id: '40000000-0000-4000-8000-000000000003', studentId, title: 'Completed existing plan', goal: 'sentinel',
        availableMinutesPerWeek: 120, startDate: new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000),
        endDate: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000), status,
      } });

      const failedRun = run('pnpm', ['exec', 'tsx', 'prisma/seed.ts'], databaseUrl);
      expect(failedRun.error).toBeUndefined();
      expect(failedRun.status).not.toBe(0);
      expect(await prisma.user.count()).toBe(1);
      expect(await prisma.studyPlan.count()).toBe(1);
      expect(await prisma.studyTask.count()).toBe(0);
    });
  });

  it('resumes Student 7 progress checks when only part of the task fixture exists', async () => {
    await withIsolatedDatabase(async (prisma, databaseUrl) => {
      const studentId = ids.students[4];
      const planId = '40000000-0000-4000-8000-000000000007';
      const now = new Date();
      await prisma.user.create({ data: {
        id: studentId, fullName: 'Existing Student 07', email: 'student.07@example.test',
        passwordHash: 'sentinel', role: 'STUDENT',
      } });
      await prisma.studyPlan.create({ data: {
        id: planId, studentId, title: 'Existing recovery plan', goal: 'sentinel',
        availableMinutesPerWeek: 240, startDate: new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000),
        endDate: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000), status: 'ACTIVE',
      } });
      await prisma.course.create({ data: { id: MVP_COURSE_ID, name: 'Existing Course' } });
      await prisma.topic.createMany({ data: [
        { id: '20000000-0000-4000-8000-000000000005', courseId: MVP_COURSE_ID, name: 'Cấu trúc dữ liệu' },
        { id: '20000000-0000-4000-8000-000000000006', courseId: MVP_COURSE_ID, name: 'JavaScript' },
      ] });
      await prisma.studyTask.createMany({ data: [
        { id: '60000000-0000-4000-8000-000000000018', studyPlanId: planId, topicId: '20000000-0000-4000-8000-000000000005',
          title: 'Existing completed task 1', goal: 'sentinel', expectedMinutes: 30, dueDate: new Date(now.getTime() - 16 * 24 * 60 * 60 * 1000),
          priority: 'HIGH', status: 'COMPLETED', completedAt: new Date(now.getTime() - 15 * 24 * 60 * 60 * 1000) },
        { id: '60000000-0000-4000-8000-000000000019', studyPlanId: planId, topicId: '20000000-0000-4000-8000-000000000006',
          title: 'Existing completed task 2', goal: 'sentinel', expectedMinutes: 45, dueDate: new Date(now.getTime() - 13 * 24 * 60 * 60 * 1000),
          priority: 'MEDIUM', status: 'COMPLETED', completedAt: new Date(now.getTime() - 12 * 24 * 60 * 60 * 1000) },
      ] });

      const seedRun = run('pnpm', ['exec', 'tsx', 'prisma/seed.ts'], databaseUrl);
      expect(seedRun.error).toBeUndefined();
      if (seedRun.status !== 0) throw new Error(`Partial seed recovery failed: ${seedRun.output}`);
      expect(seedRun.status).toBe(0);
      expect(await prisma.studyTask.count({ where: { studyPlanId: planId } })).toBe(7);
      await verifyScenarios(prisma);
    });
  });
});
