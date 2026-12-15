import { Injectable, UnprocessableEntityException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { AuthUser } from '../auth/auth.service';
import { aiAttemptError } from '../ai/ai-errors';
import { AiOutputValidator } from '../ai/ai-output.validator';
import { AiService } from '../ai/ai.service';
import { PrismaService } from '../prisma/prisma.service';
import { TeacherAnalysisResponseDto } from './teacher-analysis.dto';
import { TeacherService } from './teacher.service';
import { buildTeacherAnalysisInput, renderTeacherAnalysisResult, TeacherAnalysisCandidate } from './teacher-analysis-evidence';

const analysisLifetimeMs = 60 * 60 * 1000;

function insufficientData() {
  return new UnprocessableEntityException({ code: 'INSUFFICIENT_DATA', message: 'Chưa có đủ dữ liệu để phân tích lớp.', details: null });
}

@Injectable()
export class TeacherAnalysisService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly teacher: TeacherService,
    private readonly ai: AiService,
    private readonly validator: AiOutputValidator,
  ) {}

  async analyze(user: AuthUser, classId: string): Promise<TeacherAnalysisResponseDto> {
    const classEntity = await this.teacher.validateTeacherClass(user, classId);
    const members = await this.prisma.classMember.findMany({ where: { classId }, select: { studentId: true } });
    const studentIds = members.map(({ studentId }) => studentId);

    const [assessmentCount, planWithTaskCount] = studentIds.length ? await Promise.all([
      this.prisma.assessmentResult.count({ where: { studentId: { in: studentIds }, score: { gte: 0, lte: 100 } } }),
      this.prisma.studyPlan.count({
        where: { studentId: { in: studentIds }, status: { in: ['ACTIVE', 'COMPLETED'] }, tasks: { some: {} } },
      }),
    ]) : [0, 0];
    if (assessmentCount === 0 && planWithTaskCount === 0) throw insufficientData();

    const dashboard = await this.teacher.getDashboard(user, classId);
    const inputSnapshot = {
      classId: classEntity.id,
      studentCount: dashboard.studentCount,
      classAverageScore: dashboard.classAverageScore,
      topicAverageScores: dashboard.topicAverageScores.map(({ topic, averageScore, weakTopic }) => ({
        topic: { id: topic.id, name: topic.name }, averageScore, weakTopic,
      })),
      classCompletionRate: dashboard.classCompletionRate,
      overdueTaskCount: dashboard.overdueTaskCount,
      needsAttentionStudents: dashboard.needsAttentionStudents.map((student) => ({ ...student })),
      progressWarnings: dashboard.progressWarnings.map((student) => ({ ...student })),
    };
    const input = buildTeacherAnalysisInput(inputSnapshot);

    const rawResult = await this.ai.infer(user, 'TEACHER_CLASS_ANALYSIS', input);
    const validation = this.validator.validate('TEACHER_CLASS_ANALYSIS', input, rawResult);
    if (!validation.valid) {
      throw aiAttemptError(validation.code);
    }
    const result = renderTeacherAnalysisResult(input, rawResult as unknown as TeacherAnalysisCandidate);

    const now = new Date();
    const expiresAt = new Date(now.getTime() + analysisLifetimeMs);
    const analysisRef = randomUUID();
    const payload = JSON.parse(JSON.stringify({ inputSnapshot, analysisResult: result })) as Prisma.InputJsonValue;
    await this.prisma.temporaryContext.create({ data: {
      opaqueRef: analysisRef,
      contextType: 'TEACHER_CLASS_ANALYSIS',
      ownerUserId: user.id,
      resourceKey: `class:${classId}`,
      payload,
      expiresAt,
      retentionUntil: expiresAt,
    } });
    return { analysisRef, expiresAt: expiresAt.toISOString(), result };
  }
}
