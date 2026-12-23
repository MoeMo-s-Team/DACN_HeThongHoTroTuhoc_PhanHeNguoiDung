import { readAnalysisContext } from './admin-analysis-context';
import { applyAdminEdits } from './admin-edit';
import { BadRequestException, ConflictException, Injectable, UnprocessableEntityException } from '@nestjs/common';
import { ContextStatus, ContextType, FeedbackTag, Prisma } from '@prisma/client';
import { createHash, randomUUID } from 'node:crypto';
import { AuthUser } from '../auth/auth.service';
import { AiService } from '../ai/ai.service';
import { PrismaService } from '../prisma/prisma.service';
import { assertAdministrator } from './admin.service';
import { paginationMeta } from './admin.dto';
import { AdminFeedbackAnalysisFilterDto, AdminFeedbackAnalysisRequestDto, AdminFeedbackQueryDto, AdminFeedbackResponseDto, SaveAdminFeedbackAnalysisDto } from './admin-feedback.dto';
import { AdminFeedbackAnalysisResponseDto, FeedbackAnalysisInputSnapshotDto, FeedbackAnalysisResultDto, SaveAdminFeedbackAnalysisResponseDto } from './admin-history.dto';

const analysisLifetimeMs = 60 * 60 * 1000;
const tags = ['AI_PERFORMANCE', 'STUDY_PLAN', 'UI_UX', 'LEARNING_ANALYTICS', 'OTHER'] as const;
type StoredAnalysis = { inputSnapshot: FeedbackAnalysisInputSnapshotDto; analysisResult: FeedbackAnalysisResultDto };

function analysisContextInvalid() {
  return new ConflictException({ code: 'CONTEXT_INVALID_OR_EXPIRED', message: 'Kết quả phân tích không còn hợp lệ hoặc đã hết hạn.', details: null });
}

function contextConsumed() {
  return new ConflictException({ code: 'CONTEXT_ALREADY_CONSUMED', message: 'Kết quả phân tích đã được lưu với yêu cầu khác.', details: null });
}

function fingerprint(value: unknown) {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex');
}

@Injectable()
export class AdminFeedbackService {
  constructor(private readonly prisma: PrismaService, private readonly ai: AiService) {}

  async listFeedback(user: AuthUser, query: AdminFeedbackQueryDto): Promise<AdminFeedbackResponseDto> {
    assertAdministrator(user);
    if (query.fromDate && query.toDate && new Date(query.fromDate) > new Date(query.toDate)) {
      throw new BadRequestException({ code: 'VALIDATION_ERROR', message: 'Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.', details: [{ field: 'fromDate', reason: 'must_not_exceed_toDate' }] });
    }
    const where: Prisma.FeedbackWhereInput = {
      ...(query.tag ? { tag: query.tag } : {}),
      ...(query.rating !== undefined ? { rating: query.rating } : {}),
      ...(query.fromDate || query.toDate ? { createdAt: {
        ...(query.fromDate ? { gte: new Date(query.fromDate) } : {}),
        ...(query.toDate ? { lte: new Date(query.toDate) } : {}),
      } } : {}),
    };
    const skip = (query.page - 1) * query.limit;
    return this.prisma.$transaction(async (tx) => {
      const [records, total, groups] = await Promise.all([
        skip > 2_147_483_647 ? Promise.resolve([]) : tx.feedback.findMany({
          where, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip, take: query.limit,
          select: { id: true, tag: true, rating: true, content: true, createdAt: true, user: { select: { id: true, fullName: true, role: true } } },
        }),
        tx.feedback.count({ where }),
        tx.feedback.groupBy({ by: ['tag'], where, _count: { _all: true } }),
      ]);
      const tagStatistics = { AI_PERFORMANCE: 0, STUDY_PLAN: 0, UI_UX: 0, LEARNING_ANALYTICS: 0, OTHER: 0 };
      for (const group of groups) tagStatistics[group.tag] = group._count._all;
      const items = records.map(({ user: sender, ...item }) => ({ ...item, sender }));
      return { items, tagStatistics, meta: paginationMeta(query, total) };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
  }

  async analyze(user: AuthUser, request: AdminFeedbackAnalysisRequestDto): Promise<AdminFeedbackAnalysisResponseDto> {
    assertAdministrator(user);
    const filter = Object.fromEntries(Object.entries(request.filter).filter(([, value]) => value != null)) as AdminFeedbackAnalysisFilterDto;
    if (filter.fromDate && filter.toDate && new Date(filter.fromDate) > new Date(filter.toDate)) {
      throw new BadRequestException({ code: 'VALIDATION_ERROR', message: 'Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.', details: [{ field: 'filter.fromDate', reason: 'must_not_exceed_toDate' }] });
    }
    const where: Prisma.FeedbackWhereInput = {
      ...(filter.tag ? { tag: filter.tag } : {}),
      ...(filter.rating != null ? { rating: filter.rating } : {}),
      ...(filter.fromDate || filter.toDate ? { createdAt: {
        ...(filter.fromDate ? { gte: new Date(filter.fromDate) } : {}),
        ...(filter.toDate ? { lte: new Date(filter.toDate) } : {}),
      } } : {}),
    };
    const dataset = await this.prisma.$transaction(async (tx) => {
      const [rows, totalFeedback, groups] = await Promise.all([
        tx.feedback.findMany({ where, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }], select: { id: true, tag: true, rating: true, content: true } }),
        tx.feedback.count({ where }),
        tx.feedback.groupBy({ by: ['tag'], where, _count: { _all: true } }),
      ]);
      const tagStatistics = Object.fromEntries(tags.map((tag) => [tag, 0])) as Record<FeedbackTag, number>;
      for (const group of groups) tagStatistics[group.tag] = group._count._all;
      return { rows, totalFeedback, tagStatistics };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
    if (dataset.totalFeedback === 0) throw new UnprocessableEntityException({ code: 'INSUFFICIENT_DATA', message: 'Chưa có phản hồi phù hợp để phân tích.', details: null });

    const feedback = dataset.rows.map(({ id: feedbackId, ...item }) => ({ feedbackId, ...item }));
    const grouped = await this.ai.infer(user, 'ADMIN_FEEDBACK_GROUPING_STAGE1', { feedback });
    const seen = new Set<string>();
    const issueGroups = (grouped.issueGroups as Array<{ title: string; summary: string; feedbackIds: string[] }>).flatMap((group) => {
      const feedbackIds = group.feedbackIds.filter((id) => {
        if (seen.has(id)) return false;
        seen.add(id);
        return true;
      });
      return feedbackIds.length ? [{ title: group.title, summary: group.summary, feedbackIds, count: feedbackIds.length }] : [];
    });
    const result = await this.ai.infer(user, 'ADMIN_FEEDBACK_SUMMARY_STAGE2', {
      feedback, totalFeedback: dataset.totalFeedback, tagStatistics: dataset.tagStatistics, issueGroups,
    });
    const inputSnapshot = { filter, feedbackIds: dataset.rows.map((item) => item.id), totalFeedback: dataset.totalFeedback, tagStatistics: dataset.tagStatistics };
    const analysisResult = { issueGroups, summary: result.summary as string, priorityAreas: result.priorityAreas as string[], recommendations: result.recommendations as FeedbackAnalysisResultDto['recommendations'] };
    const now = new Date();
    const expiresAt = new Date(now.getTime() + analysisLifetimeMs);
    const analysisRef = randomUUID();
    await this.prisma.temporaryContext.create({ data: {
      opaqueRef: analysisRef, contextType: ContextType.ADMIN_FEEDBACK_ANALYSIS, ownerUserId: user.id, resourceKey: user.id,
      payload: { inputSnapshot, analysisResult } as unknown as Prisma.InputJsonValue,
      expiresAt, retentionUntil: expiresAt,
    } });
    return { analysisRef, expiresAt: expiresAt.toISOString(), dataset: { filter, totalFeedback: dataset.totalFeedback, tagStatistics: dataset.tagStatistics }, ...analysisResult };
  }

  async saveAnalysis(user: AuthUser, request: SaveAdminFeedbackAnalysisDto): Promise<SaveAdminFeedbackAnalysisResponseDto> {
    assertAdministrator(user);

    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw<Array<{ id: string }>>`SELECT "id" FROM "temporary_contexts" WHERE "opaque_ref" = ${request.analysisRef} FOR UPDATE`;
      const context = await tx.temporaryContext.findUnique({ where: { opaqueRef: request.analysisRef } });
      if (!context || context.ownerUserId !== user.id || context.resourceKey !== user.id
        || context.contextType !== ContextType.ADMIN_FEEDBACK_ANALYSIS) throw analysisContextInvalid();
      const now = new Date();
      const consumed = context.status === ContextStatus.CONSUMED;
      if ((consumed ? context.retentionUntil : context.expiresAt) <= now) throw analysisContextInvalid();
      const payload = context.payload as unknown as StoredAnalysis;
      let requestFingerprint = fingerprint({ analysisRef: request.analysisRef });
      let analysisResult = payload?.analysisResult;
      let editMetadata: Prisma.InputJsonValue | undefined;
      if (!consumed || request.edits) {
        if (!readAnalysisContext(context.payload)) throw analysisContextInvalid();
        const {summary, priorityAreas, recommendations} = analysisResult;
        const original = {summary, priorityAreas, recommendations};
        const final = applyAdminEdits(original, request.edits ?? {});
        if (JSON.stringify(final) !== JSON.stringify(original)) {
          requestFingerprint = fingerprint({analysisRef: request.analysisRef, final});
          analysisResult = {...analysisResult, ...final};
          editMetadata = {source: 'ADMIN', editorId: user.id, editedAt: now.toISOString(), original} as unknown as Prisma.InputJsonValue;
        }
      }
      if (consumed) {
        if (context.retentionUntil <= new Date()) throw analysisContextInvalid();
        if (context.requestFingerprint !== requestFingerprint || !context.replayResult) throw contextConsumed();
        return { ...(context.replayResult as unknown as SaveAdminFeedbackAnalysisResponseDto), replayed: true };
      }

      const analysis = await tx.feedbackAnalysis.create({ data: {
        inputSnapshot: payload.inputSnapshot as unknown as Prisma.InputJsonValue,
        analysisResult: analysisResult as unknown as Prisma.InputJsonValue, editMetadata,
        createdAt: now,
      }, select: { id: true, createdAt: true } });
      const response = { replayed: false, id: analysis.id, createdAt: analysis.createdAt };
      const updated = await tx.temporaryContext.updateMany({
        where: { id: context.id, ownerUserId: user.id, contextType: ContextType.ADMIN_FEEDBACK_ANALYSIS, status: ContextStatus.OPEN },
        data: { status: ContextStatus.CONSUMED, requestFingerprint, replayResult: response, consumedAt: now, retentionUntil: new Date(Math.max(context.expiresAt.getTime(), now.getTime() + 10 * 60 * 1000)) },
      });
      if (updated.count !== 1) throw analysisContextInvalid();
      return response;
    });
  }
}
