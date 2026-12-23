import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { Prisma } from '@prisma/client';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { AiService } from '../src/ai/ai.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { TeacherReportService } from '../src/teacher/teacher-report.service';
import { AuthUser } from '../src/auth/auth.service';

const ids = {
  teacher1: '81000000-0000-4000-8000-000000000001',
  teacher2: '81000000-0000-4000-8000-000000000002',
  student1: '81000000-0000-4000-8000-000000000003',
  student2: '81000000-0000-4000-8000-000000000004',
  otherStudent: '81000000-0000-4000-8000-000000000005',
  course1: '82000000-0000-4000-8000-000000000001',
  class1: '83000000-0000-4000-8000-000000000001',
  class2: '83000000-0000-4000-8000-000000000002',
  topic1: '84000000-0000-4000-8000-000000000001',
  studyPlan1: '85000000-0000-4000-8000-000000000001',
  report1: '86000000-0000-4000-8000-000000000001',
};

describe('Teacher Phase 1 API (PostgreSQL)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let jwt: JwtService;
  let teacher1Token: string;
  let teacher2Token: string;
  let studentToken: string;

  function token(id: string) {
    return jwt.signAsync({ sub: id }, { algorithm: 'HS256', expiresIn: '2h' });
  }

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
    prisma = app.get(PrismaService);
    jwt = app.get(JwtService);

    // Clean up any test records
    await prisma.temporaryContext.deleteMany({ where: { ownerUserId: { in: [ids.teacher1, ids.teacher2] } } });
    await prisma.classAnalysisReport.deleteMany({ where: { classId: { in: [ids.class1, ids.class2] } } });
    await prisma.studyTask.deleteMany({ where: { studyPlanId: ids.studyPlan1 } });
    await prisma.studyPlan.deleteMany({ where: { id: ids.studyPlan1 } });
    await prisma.assessmentResult.deleteMany({ where: { studentId: { in: [ids.student1, ids.student2, ids.otherStudent] } } });
    await prisma.classMember.deleteMany({ where: { classId: { in: [ids.class1, ids.class2] } } });
    await prisma.class.deleteMany({ where: { id: { in: [ids.class1, ids.class2] } } });
    await prisma.topic.deleteMany({ where: { id: ids.topic1 } });
    await prisma.course.deleteMany({ where: { id: ids.course1 } });
    await prisma.user.deleteMany({ where: { id: { in: Object.values(ids).slice(0, 5) } } });

    // Seed test users
    await prisma.user.createMany({
      data: [
        { id: ids.teacher1, fullName: 'Teacher One', email: 'teacher1.test@example.test', role: 'TEACHER', passwordHash: 'unused' },
        { id: ids.teacher2, fullName: 'Teacher Two', email: 'teacher2.test@example.test', role: 'TEACHER', passwordHash: 'unused' },
        { id: ids.student1, fullName: 'Student One', email: 'student1.test@example.test', role: 'STUDENT', passwordHash: 'unused' },
        { id: ids.student2, fullName: 'Student Two', email: 'student2.test@example.test', role: 'STUDENT', passwordHash: 'unused' },
        { id: ids.otherStudent, fullName: 'Other Student', email: 'otherstudent.test@example.test', role: 'STUDENT', passwordHash: 'unused' },
      ],
    });

    // Seed course & topic
    await prisma.course.create({
      data: { id: ids.course1, name: 'Toán Cao Cấp' },
    });
    await prisma.topic.create({
      data: { id: ids.topic1, courseId: ids.course1, name: 'Toán Rời Rạc' },
    });

    // Seed classes
    await prisma.class.createMany({
      data: [
        { id: ids.class1, name: 'Lớp Kiểm Thử 1', teacherId: ids.teacher1 },
        { id: ids.class2, name: 'Lớp Kiểm Thử 2', teacherId: ids.teacher2 },
      ],
    });

    // Enroll students in Class 1
    await prisma.classMember.createMany({
      data: [
        { classId: ids.class1, studentId: ids.student1 },
        { classId: ids.class1, studentId: ids.student2 },
      ],
    });

    // Assessment result for student1 on topic1 (score = 55 -> weak topic & needs attention)
    await prisma.assessmentResult.create({
      data: {
        studentId: ids.student1,
        topicId: ids.topic1,
        score: 55,
        evaluatedAt: new Date(),
      },
    });

    // Study plan and overdue tasks for student1
    await prisma.studyPlan.create({
      data: {
        id: ids.studyPlan1,
        studentId: ids.student1,
        title: 'Kế hoạch học tập kiểm thử',
        goal: 'Ôn tập toán rời rạc',
        availableMinutesPerWeek: 300,
        startDate: new Date('2026-10-01T00:00:00.000Z'),
        endDate: new Date('2026-12-31T00:00:00.000Z'),
        status: 'ACTIVE',
      },
    });

    await prisma.studyTask.createMany({
      data: [
        {
          studyPlanId: ids.studyPlan1,
          topicId: ids.topic1,
          title: 'Bài tập 1 quá hạn',
          goal: 'Luyện tập bài tập 1',
          expectedMinutes: 60,
          priority: 'HIGH',
          status: 'TODO',
          dueDate: new Date(Date.now() - 86400000 * 2), // 2 days ago
        },
        {
          studyPlanId: ids.studyPlan1,
          topicId: ids.topic1,
          title: 'Bài tập 2 quá hạn',
          goal: 'Luyện tập bài tập 2',
          expectedMinutes: 60,
          priority: 'MEDIUM',
          status: 'TODO',
          dueDate: new Date(Date.now() - 86400000 * 3), // 3 days ago
        },
      ],
    });

    // Stored analysis report for class1
    await prisma.classAnalysisReport.create({
      data: {
        id: ids.report1,
        classId: ids.class1,
        inputSnapshot: { totalStudents: 2, enrolledCount: 2 },
        analysisResult: {
          summary: 'Báo cáo mẫu lớp 1',
          weakTopics: ['Toán Rời Rạc'],
          recommendations: [{ title: 'Cần phụ đạo', description: 'Ôn tập lý thuyết đồ thị' }],
        },
      },
    });

    teacher1Token = await token(ids.teacher1);
    teacher2Token = await token(ids.teacher2);
    studentToken = await token(ids.student1);
  });

  afterAll(async () => {
    if (prisma) {
      await prisma.temporaryContext.deleteMany({ where: { ownerUserId: { in: [ids.teacher1, ids.teacher2] } } });
      await prisma.classAnalysisReport.deleteMany({ where: { classId: { in: [ids.class1, ids.class2] } } });
      await prisma.studyTask.deleteMany({ where: { studyPlanId: ids.studyPlan1 } });
      await prisma.studyPlan.deleteMany({ where: { id: ids.studyPlan1 } });
      await prisma.assessmentResult.deleteMany({ where: { studentId: { in: [ids.student1, ids.student2, ids.otherStudent] } } });
      await prisma.classMember.deleteMany({ where: { classId: { in: [ids.class1, ids.class2] } } });
      await prisma.class.deleteMany({ where: { id: { in: [ids.class1, ids.class2] } } });
      await prisma.topic.deleteMany({ where: { id: ids.topic1 } });
      await prisma.course.deleteMany({ where: { id: ids.course1 } });
      await prisma.user.deleteMany({ where: { id: { in: Object.values(ids).slice(0, 5) } } });
    }
    if (app) await app.close();
  });

  describe('GET /api/v1/teacher/classes (SCR-TEA-001)', () => {
    it('returns 401 when unauthenticated', async () => {
      await request(app.getHttpServer()).get('/api/v1/teacher/classes').expect(401);
    });

    it('returns 403 when user is not a teacher', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/teacher/classes')
        .set('Authorization', `Bearer ${studentToken}`)
        .expect(403);
      expect(res.body.code).toBe('FORBIDDEN_RESOURCE');
    });

    it('returns only classes taught by the requesting teacher', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/teacher/classes')
        .set('Authorization', `Bearer ${teacher1Token}`)
        .expect(200);

      expect(res.body.items).toHaveLength(1);
      expect(res.body.items[0].id).toBe(ids.class1);
      expect(res.body.items[0].name).toBe('Lớp Kiểm Thử 1');
    });
  });

  describe('GET /api/v1/teacher/classes/:classId/dashboard (SCR-TEA-002)', () => {
    it('returns 403 when teacher does not teach this class (BR-002)', async () => {
      const res = await request(app.getHttpServer())
        .get(`/api/v1/teacher/classes/${ids.class2}/dashboard`)
        .set('Authorization', `Bearer ${teacher1Token}`)
        .expect(403);
      expect(res.body.code).toBe('FORBIDDEN_RESOURCE');
    });

    it('returns 404 for nonexistent class', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/teacher/classes/99000000-0000-4000-8000-000000000099/dashboard')
        .set('Authorization', `Bearer ${teacher1Token}`)
        .expect(404);
      expect(res.body.code).toBe('RESOURCE_NOT_FOUND');
    });

    it('returns dashboard metrics and detects weak topics and students needing attention (FR-TEA-004)', async () => {
      const res = await request(app.getHttpServer())
        .get(`/api/v1/teacher/classes/${ids.class1}/dashboard`)
        .set('Authorization', `Bearer ${teacher1Token}`)
        .expect(200);

      expect(res.body.class.id).toBe(ids.class1);
      expect(res.body.class.name).toBe('Lớp Kiểm Thử 1');
      expect(res.body.studentCount).toBe(2);
      expect(res.body.overdueTaskCount).toBe(2);
      expect(res.body.dataCoverage).toEqual({
        assessedStudentCount: 1,
        latestAssessmentResultCount: 1,
        currentPlanStudentCount: 1,
        currentPlanWithTasksStudentCount: 1,
        completedTaskCount: 0,
        totalTaskCount: 2,
      });

      // Weak topics rule: score < 60
      expect(res.body.topicAverageScores).toEqual([
        { topic: { id: ids.topic1, name: 'Toán Rời Rạc' }, averageScore: 55, weakTopic: true, assessedStudentCount: 1 },
      ]);

      // Needs attention: score < 60 and overdueTaskCount >= 2
      expect(res.body.needsAttentionStudents).toHaveLength(1);
      expect(res.body.needsAttentionStudents[0].studentId).toBe(ids.student1);
      expect(res.body.needsAttentionStudents[0].reasons).toEqual(
        expect.arrayContaining(['AVERAGE_SCORE_BELOW_60', 'OVERDUE_TASKS_AT_LEAST_2']),
      );
    });
  });

  describe('GET /api/v1/teacher/classes/:classId/students (SCR-TEA-003)', () => {
    it('returns 403 when accessing another teacher\'s class', async () => {
      await request(app.getHttpServer())
        .get(`/api/v1/teacher/classes/${ids.class1}/students`)
        .set('Authorization', `Bearer ${teacher2Token}`)
        .expect(403);
    });

    it('returns student roster for own class', async () => {
      const res = await request(app.getHttpServer())
        .get(`/api/v1/teacher/classes/${ids.class1}/students`)
        .set('Authorization', `Bearer ${teacher1Token}`)
        .expect(200);

      expect(res.body.class.id).toBe(ids.class1);
      expect(res.body.items).toHaveLength(2);
      const s1 = res.body.items.find((item: { student: { id: string } }) => item.student.id === ids.student1);
      expect(s1).toBeDefined();
      expect(s1.needsAttention).toBe(true);
      expect(s1.averageScore).toBe(55);
    });

    it('returns complete identities and preserves null metrics for students without data (CP-009)', async () => {
      const res = await request(app.getHttpServer())
        .get(`/api/v1/teacher/classes/${ids.class1}/students`)
        .set('Authorization', `Bearer ${teacher1Token}`).expect(200);
      expect(res.body.items).toEqual(expect.arrayContaining([
        {
          student: { id: ids.student1, fullName: 'Student One' },
          averageScore: 55, completionRate: 0, overdueTaskCount: 2, needsAttention: true,
        },
        {
          student: { id: ids.student2, fullName: 'Student Two' },
          averageScore: null, completionRate: null, overdueTaskCount: 0, needsAttention: false,
        },
      ]));
      expect(res.body.items).toHaveLength(2);
      for (const item of res.body.items as Array<{ student: { id: string; fullName: string } }>) {
        const detail = await request(app.getHttpServer())
          .get(`/api/v1/teacher/classes/${ids.class1}/students/${item.student.id}`)
          .set('Authorization', `Bearer ${teacher1Token}`).expect(200);
        expect(detail.body.student).toEqual(item.student);
      }
    });

    it('distinguishes one overdue task from needs-attention and applies score thresholds before rounding (CP-009)', async () => {
      const assessment = await prisma.assessmentResult.findFirstOrThrow({ where: { studentId: ids.student1 } });
      const task = await prisma.studyTask.findFirstOrThrow({ where: { studyPlanId: ids.studyPlan1 } });
      try {
        await prisma.studyTask.update({ where: { id: task.id }, data: { status: 'COMPLETED', completedAt: new Date() } });
        await prisma.assessmentResult.update({ where: { id: assessment.id }, data: { score: 60 } });
        const readRoster = () => request(app.getHttpServer())
          .get(`/api/v1/teacher/classes/${ids.class1}/students`)
          .set('Authorization', `Bearer ${teacher1Token}`).expect(200);
        const atBoundary = await readRoster();
        expect(atBoundary.body.items.find((item: { student: { id: string } }) => item.student.id === ids.student1)).toMatchObject({
          averageScore: 60, completionRate: 50, overdueTaskCount: 1, needsAttention: false,
        });
        await prisma.assessmentResult.update({ where: { id: assessment.id }, data: { score: 59.99 } });
        const belowBoundary = await readRoster();
        expect(belowBoundary.body.items.find((item: { student: { id: string } }) => item.student.id === ids.student1)).toMatchObject({
          averageScore: 60, completionRate: 50, overdueTaskCount: 1, needsAttention: true,
        });
      } finally {
        await prisma.assessmentResult.update({ where: { id: assessment.id }, data: { score: assessment.score } });
        await prisma.studyTask.update({ where: { id: task.id }, data: { status: task.status, completedAt: task.completedAt } });
      }
    });
  });

  describe('Roster and analysis detail-link security regression (CP-009)', () => {
    it.each(['students', `students/${ids.student1}`])('requires authentication, Teacher role and class assignment for %s', async (suffix) => {
      const path = `/api/v1/teacher/classes/${ids.class1}/${suffix}`;
      await request(app.getHttpServer()).get(path).expect(401);
      for (const bearer of [studentToken, teacher2Token]) {
        const denied = await request(app.getHttpServer()).get(path)
          .set('Authorization', `Bearer ${bearer}`).expect(403);
        expect(denied.body.code).toBe('FORBIDDEN_RESOURCE');
        expect(denied.body.student).toBeUndefined();
        expect(denied.body.items).toBeUndefined();
      }
    });

    it('rechecks ACTIVE status on roster and detail even for an already-issued Teacher token', async () => {
      await prisma.user.update({ where: { id: ids.teacher1 }, data: { status: 'DISABLED' } });
      try {
        for (const suffix of ['students', `students/${ids.student1}`]) {
          const denied = await request(app.getHttpServer())
            .get(`/api/v1/teacher/classes/${ids.class1}/${suffix}`)
            .set('Authorization', `Bearer ${teacher1Token}`).expect(403);
          expect(denied.body.code).toBe('ACCOUNT_DISABLED');
          expect(denied.body.student).toBeUndefined();
          expect(denied.body.items).toBeUndefined();
        }
      } finally {
        await prisma.user.update({ where: { id: ids.teacher1 }, data: { status: 'ACTIVE' } });
      }
    });
  });

  describe('GET /api/v1/teacher/classes/:classId/students/:studentId (SCR-TEA-004)', () => {
    it('returns 404 when student is not in the class', async () => {
      const res = await request(app.getHttpServer())
        .get(`/api/v1/teacher/classes/${ids.class1}/students/${ids.otherStudent}`)
        .set('Authorization', `Bearer ${teacher1Token}`)
        .expect(404);
      expect(res.body.code).toBe('RESOURCE_NOT_FOUND');
    });

    it('returns read-only student details with topic scores', async () => {
      const res = await request(app.getHttpServer())
        .get(`/api/v1/teacher/classes/${ids.class1}/students/${ids.student1}`)
        .set('Authorization', `Bearer ${teacher1Token}`)
        .expect(200);

      expect(res.body.student).toEqual({ id: ids.student1, fullName: 'Student One' });
      expect(res.body.assessmentResults).toHaveLength(1);
      expect(res.body.assessmentResults[0].topic.name).toBe('Toán Rời Rạc');
      expect(res.body.assessmentResults[0].score).toBe(55);
      expect(res.body.metrics.overdueTaskCount).toBe(2);
    });
  });

  describe('GET /api/v1/teacher/classes/:classId/analysis-reports (SCR-TEA-006)', () => {
    it('returns 403 when accessing another teacher\'s class', async () => {
      await request(app.getHttpServer())
        .get(`/api/v1/teacher/classes/${ids.class1}/analysis-reports`)
        .set('Authorization', `Bearer ${teacher2Token}`)
        .expect(403);
    });

    it('returns history of reports for own class', async () => {
      const res = await request(app.getHttpServer())
        .get(`/api/v1/teacher/classes/${ids.class1}/analysis-reports`)
        .set('Authorization', `Bearer ${teacher1Token}`)
        .expect(200);

      expect(res.body.items).toHaveLength(1);
      expect(res.body.items[0].id).toBe(ids.report1);
      expect(res.body.items[0].summary).toBe('Báo cáo mẫu lớp 1');
    });

    it('returns report detail by reportId', async () => {
      const res = await request(app.getHttpServer())
        .get(`/api/v1/teacher/classes/${ids.class1}/analysis-reports/${ids.report1}`)
        .set('Authorization', `Bearer ${teacher1Token}`)
        .expect(200);

      expect(res.body.id).toBe(ids.report1);
      expect(res.body.analysisResult.summary).toBe('Báo cáo mẫu lớp 1');
      expect(res.body.analysisResult.weakTopics).toEqual(['Toán Rời Rạc']);
      expect(res.body.inputSnapshot).toBeDefined();
    });

    it('returns 404 when report does not belong to the class', async () => {
      await request(app.getHttpServer())
        .get(`/api/v1/teacher/classes/${ids.class2}/analysis-reports/${ids.report1}`)
        .set('Authorization', `Bearer ${teacher2Token}`)
        .expect(404);
    });
  });

  describe('POST analysis (SCR-TEA-005)', () => {
    it('returns an analysis reference and saves the same snapshot through the report endpoint', async () => {
      const infer = jest.spyOn(app.get(AiService), 'infer').mockImplementation(async (_user, _task, input) => {
        const evidenceCatalog = (input as { evidenceCatalog: Array<{ evidenceId: string; kind: string; topicId?: string }> }).evidenceCatalog;
        const topic = evidenceCatalog.find(({ kind, topicId }) => kind === 'WEAK_TOPIC' && topicId === ids.topic1);
        const classContext = evidenceCatalog.find(({ kind }) => kind === 'CLASS_CONTEXT');
        if (!topic || !classContext) throw new Error('Teacher integration fixture is missing expected evidence');
        return {
          taskContractVersion: 'structured-evidence-v1',
          highlights: [topic.evidenceId],
          attentionGroups: [],
          recommendations: [
            { action: 'REVIEW_WEAK_TOPIC', evidenceIds: [topic.evidenceId] },
            { action: 'CHECK_CLASS_NEEDS', evidenceIds: [classContext.evidenceId] },
          ],
        };
      });
      const classPath = `/api/v1/teacher/classes/${ids.class1}`;
      const auth = `Bearer ${teacher1Token}`;
      try {
        const analysis = await request(app.getHttpServer()).post(`${classPath}/analysis`)
          .set('Authorization', auth).expect(200);
        expect(infer).toHaveBeenCalledTimes(1);
        expect(analysis.body.result.weakTopics).toEqual([
          { topicId: ids.topic1, topicName: 'Toán Rời Rạc', reason: expect.stringMatching(/^Điểm trung bình chủ đề “Toán Rời Rạc” là .+\/100\.$/) },
        ]);
        const saved = await request(app.getHttpServer()).post(`${classPath}/analysis-reports`)
          .set('Authorization', auth).send({ analysisRef: analysis.body.analysisRef }).expect(201);
        const report = await request(app.getHttpServer()).get(saved.headers.location)
          .set('Authorization', auth).expect(200);
        expect(report.body.inputSnapshot).toMatchObject({ classId: ids.class1, studentCount: 2 });
        expect(report.body.inputSnapshot.needsAttentionStudents).toEqual(expect.arrayContaining([
          expect.objectContaining({ studentId: ids.student1, fullName: 'Student One' }),
        ]));
        expect(report.body.analysisResult).toEqual(analysis.body.result);
        expect(infer).toHaveBeenCalledTimes(1);
      } finally {
        infer.mockRestore();
      }
    });

    it('rejects a class outside the teachers assignment before inference', async () => {
      const infer = jest.spyOn(app.get(AiService), 'infer');
      try {
        await request(app.getHttpServer()).post(`/api/v1/teacher/classes/${ids.class1}/analysis`)
          .set('Authorization', `Bearer ${teacher2Token}`).expect(403);
        expect(infer).not.toHaveBeenCalled();
      } finally {
        infer.mockRestore();
      }
    });
  });

  describe('POST analysis-reports (SCR-TEA-005)', () => {
    const opaqueRef = 'teacher-save-integration-ref';
    const path = `/api/v1/teacher/classes/${ids.class1}/analysis-reports`;
    const inputSnapshot = {
      classId: ids.class1, studentCount: 2, classAverageScore: 55, classCompletionRate: 0, overdueTaskCount: 2,
      topicAverageScores: [], needsAttentionStudents: [], progressWarnings: [],
    };
    const analysisResult = {
      summary: 'Báo cáo đã lưu từ snapshot', weakTopics: [], progressIssues: [],
      attentionGroups: [], recommendations: [{ title: 'Ôn tập', description: 'Ôn lại chủ đề đã học.' }],
    };

    beforeEach(async () => {
      const expiresAt = new Date(Date.now() + 60_000);
      await prisma.temporaryContext.create({
        data: {
          opaqueRef,
          contextType: 'TEACHER_CLASS_ANALYSIS',
          ownerUserId: ids.teacher1,
          resourceKey: `class:${ids.class1}`,
          payload: { inputSnapshot, analysisResult },
          expiresAt,
          retentionUntil: expiresAt,
        },
      });
    });

    afterEach(async () => {
      await prisma.temporaryContext.deleteMany({ where: { opaqueRef } });
    });

    function save(tokenValue = teacher1Token) {
      return request(app.getHttpServer()).post(path)
        .set('Authorization', `Bearer ${tokenValue}`).send({ analysisRef: opaqueRef });
    }

    it('saves once and replays the same report for concurrent requests', async () => {
      const before = await prisma.classAnalysisReport.count({ where: { classId: ids.class1 } });
      const responses = await Promise.all([save(), save()]);
      expect(responses.map((response) => response.status).sort()).toEqual([200, 201]);
      const created = responses.find((response) => response.status === 201)!;
      const replay = responses.find((response) => response.status === 200)!;
      expect(created.body.replayed).toBe(false);
      expect(replay.body).toEqual({ ...created.body, replayed: true });
      expect(created.headers.location).toBe(`${path}/${created.body.id}`);
      expect(await prisma.classAnalysisReport.count({ where: { classId: ids.class1 } })).toBe(before + 1);
      const detail = await request(app.getHttpServer()).get(created.headers.location)
        .set('Authorization', `Bearer ${teacher1Token}`).expect(200);
      expect(detail.body).toMatchObject({ inputSnapshot, analysisResult });
    });

    it('rejects a teacher who does not teach the class', async () => {
      await save(teacher2Token).expect(403);
    });

    it.each([
      { expiresAt: new Date(0) },
      { ownerUserId: ids.teacher2 },
      { resourceKey: `class:${ids.class2}` },
      { contextType: 'ADMIN_FEEDBACK_ANALYSIS' as const },
      { payload: { inputSnapshot, analysisResult: { summary: 'Incomplete' } } },
    ])('rejects an invalid context %j', async (data) => {
      await prisma.temporaryContext.update({ where: { opaqueRef }, data });
      await save().expect(409).expect(({ body }) => expect(body.code).toBe('CONTEXT_INVALID_OR_EXPIRED'));
    });

    it('replays within retention after the original expiry', async () => {
      const created = await save().expect(201);
      await prisma.temporaryContext.update({ where: { opaqueRef }, data: { expiresAt: new Date(0) } });
      const replay = await save().expect(200);
      expect(replay.body).toEqual({ ...created.body, replayed: true });
    });

    it('rolls back the report if consuming its context fails', async () => {
      const before = await prisma.classAnalysisReport.count({ where: { classId: ids.class1 } });
      const failingPrisma = {
        $transaction: (run: (tx: Prisma.TransactionClient) => Promise<unknown>) => prisma.$transaction((tx) => {
          const failingTransaction = {
            ...tx,
            $queryRaw: tx.$queryRaw.bind(tx),
            classAnalysisReport: tx.classAnalysisReport,
            temporaryContext: {
              findUnique: tx.temporaryContext.findUnique.bind(tx.temporaryContext),
              update: () => { throw new Error('Injected context update failure'); },
            },
          };
          return run(failingTransaction as unknown as Prisma.TransactionClient);
        }),
      };
      const reportService = new TeacherReportService(failingPrisma as unknown as PrismaService);
      const teacher = { id: ids.teacher1, role: 'TEACHER' } as AuthUser;
      await expect(reportService.save(teacher, ids.class1, opaqueRef)).rejects.toThrow('Injected context update failure');
      expect(await prisma.classAnalysisReport.count({ where: { classId: ids.class1 } })).toBe(before);
      expect(await prisma.temporaryContext.findUnique({ where: { opaqueRef } })).toMatchObject({
        status: 'OPEN', consumedAt: null,
      });
      await save().expect(201);
    });
  });
});
