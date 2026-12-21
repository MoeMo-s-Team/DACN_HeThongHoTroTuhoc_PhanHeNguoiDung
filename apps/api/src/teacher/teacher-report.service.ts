import { ConflictException, Injectable } from '@nestjs/common';
import { ContextType, Prisma } from '@prisma/client';
import { AuthUser } from '../auth/auth.service';
import { PrismaService } from '../prisma/prisma.service';
import { SaveTeacherReportResponseDto } from './teacher-report.dto';
import { assertStoredResourceId, assertTeacher, forbiddenResource, resourceNotFound } from './teacher.service';

function invalidContext() {
  return new ConflictException({
    code: 'CONTEXT_INVALID_OR_EXPIRED',
    message: 'Kết quả phân tích không còn khả dụng. Vui lòng phân tích lại.',
    details: null,
  });
}

function jsonObject(value: Prisma.JsonValue | null): Prisma.JsonObject | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value : null;
}

@Injectable()
export class TeacherReportService {
  constructor(private readonly prisma: PrismaService) {}

  async save(user: AuthUser, classId: string, analysisRef: string): Promise<SaveTeacherReportResponseDto> {
    assertTeacher(user);
    assertStoredResourceId(classId);

    return this.prisma.$transaction(async (tx) => {
      // Keep the class assignment stable while authorizing and saving the report.
      const [classRow] = await tx.$queryRaw<Array<{ id: string; teacher_id: string }>>`
        SELECT id, teacher_id FROM classes WHERE id = ${classId}::uuid FOR SHARE
      `;
      if (!classRow) throw resourceNotFound();
      if (classRow.teacher_id !== user.id) throw forbiddenResource();

      // Serialize saves of the same opaque reference across requests.
      await tx.$queryRaw`SELECT opaque_ref FROM temporary_contexts WHERE opaque_ref = ${analysisRef} FOR UPDATE`;
      const context = await tx.temporaryContext.findUnique({ where: { opaqueRef: analysisRef } });
      if (!context || context.contextType !== ContextType.TEACHER_CLASS_ANALYSIS
        || context.ownerUserId !== user.id || context.resourceKey !== `class:${classRow.id}`) {
        throw invalidContext();
      }

      const now = new Date();
      if (context.status === 'CONSUMED') {
        const replay = jsonObject(context.replayResult);
        if (context.retentionUntil <= now || typeof replay?.id !== 'string'
          || replay.classId !== classRow.id || typeof replay.createdAt !== 'string') {
          throw invalidContext();
        }
        return { replayed: true, id: replay.id, classId: classRow.id, createdAt: replay.createdAt };
      }
      if (context.status !== 'OPEN' || context.expiresAt <= now) throw invalidContext();

      const payload = jsonObject(context.payload);
      const inputSnapshot = jsonObject(payload?.inputSnapshot ?? null);
      const analysisResult = jsonObject(payload?.analysisResult ?? null);
      // The analysis producer owns full schema and reference validation. Reject
      // incomplete stored payloads before turning a context into a report.
      if (!inputSnapshot || inputSnapshot.classId !== classRow.id || typeof inputSnapshot.studentCount !== 'number'
        || !Array.isArray(inputSnapshot.topicAverageScores) || !Array.isArray(inputSnapshot.needsAttentionStudents)
        || !Array.isArray(inputSnapshot.progressWarnings) || typeof analysisResult?.summary !== 'string'
        || !Array.isArray(analysisResult.weakTopics) || !Array.isArray(analysisResult.progressIssues)
        || !Array.isArray(analysisResult.attentionGroups) || !Array.isArray(analysisResult.recommendations)) {
        throw invalidContext();
      }

      const report = await tx.classAnalysisReport.create({ data: { classId: classRow.id, inputSnapshot, analysisResult } });
      const replayResult = { id: report.id, classId: report.classId, createdAt: report.createdAt.toISOString() };
      const consumedAt = new Date();
      await tx.temporaryContext.update({
        where: { id: context.id },
        data: {
          status: 'CONSUMED',
          replayResult,
          consumedAt,
          retentionUntil: new Date(Math.max(context.expiresAt.getTime(), consumedAt.getTime() + 10 * 60_000)),
        },
      });
      return { replayed: false, ...replayResult };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
  }
}
