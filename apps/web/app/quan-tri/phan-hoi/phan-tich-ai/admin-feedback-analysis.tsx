'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import { useSearchParams } from 'next/navigation';
import { useMutation, useQuery } from '@tanstack/react-query';
import type { components } from '@dacn/contracts';
import { ApiError, apiRequest } from '../../../auth/api';
import { AdminError, AdminHeading, AdminSkeleton, adminButton, localDateTime, tagLabels } from '../../admin-ui';
import { parseFeedbackSearch } from '../feedback-filters';

function analysisErrorMessage(error: unknown) {
  if (!(error instanceof ApiError)) return 'Không thể phân tích phản hồi. Vui lòng thử lại.';
  if (error.code === 'AI_INPUT_TOO_LARGE') return 'Dữ liệu hiện vượt khả năng xử lý của AI cho yêu cầu này. Hãy thu hẹp phạm vi dữ liệu khi có thể và thử lại.';
  if (error.code === 'AI_TIMEOUT') return 'AI chưa phản hồi kịp thời. Hãy thử lại.';
  if (error.code === 'AI_CONNECTION_FAILURE' || error.code === 'AI_RUNTIME_FAILURE') return 'Không thể kết nối hoặc xử lý yêu cầu tại AI runtime. Hãy thử lại sau.';
  if (error.code === 'AI_INVALID_STRUCTURE' || error.code === 'AI_INCOMPLETE_DATA') return 'AI chưa trả về kết quả hợp lệ. Hãy thử phân tích lại.';
  return 'Không thể phân tích phản hồi. Vui lòng thử lại.';
}

export function AdminFeedbackAnalysis() {
  const search = useSearchParams().toString();
  const parsed = useMemo(() => parseFeedbackSearch(new URLSearchParams(search)), [search]);
  const params = new URLSearchParams({ page: '1', limit: '1', ...parsed.filter });
  const dataset = useQuery({
    queryKey: ['admin', 'feedback-analysis-dataset', parsed.filter], enabled: !parsed.error, retry: false,
    queryFn: () => apiRequest<components['schemas']['AdminFeedbackResponseDto']>(`/admin/feedback?${params}`),
  });
  const analysis = useMutation({
    mutationFn: () => apiRequest<components['schemas']['AdminFeedbackAnalysisResponseDto']>('/admin/feedback/analysis', {
      method: 'POST', body: JSON.stringify({ filter: parsed.filter }),
    }),
  });
  const save = useMutation({
    mutationFn: () => apiRequest<components['schemas']['SaveAdminFeedbackAnalysisResponseDto']>('/admin/feedback/analyses', {
      method: 'POST', body: JSON.stringify({ analysisRef: analysis.data!.analysisRef }),
    }),
  });
  const tags = Object.keys(tagLabels) as (keyof typeof tagLabels)[];
  const result = analysis.data;
  const totalFeedback = result?.dataset.totalFeedback ?? dataset.data?.meta.total ?? 0;
  const tagStatistics = result?.dataset.tagStatistics ?? dataset.data?.tagStatistics;
  const filter = result?.dataset.filter ?? parsed.filter;

  return <>
    <AdminHeading title="Phân tích phản hồi bằng AI" description="AI phân tích nội dung phản hồi theo tag đã lưu. Kết quả là gợi ý để Admin xem xét; hệ thống không tự thay đổi dữ liệu." />
    {parsed.error ? <p role="alert" className="mt-6 border-l-4 border-ink bg-accent p-4">{parsed.error}</p>
      : dataset.isPending ? <AdminSkeleton label="Đang tải tập phản hồi…" />
      : dataset.isError ? <AdminError onRetry={() => void dataset.refetch()} />
      : dataset.data && <div className="mt-6 space-y-6">
        <section className="border border-ink bg-white p-5">
          <h2 className="font-bold">Tập dữ liệu</h2>
          <p className="mt-2 text-sm">{totalFeedback} phản hồi phù hợp với bộ lọc hiện tại.</p>
          <p className="mt-2 text-sm">Bộ lọc: {filter.fromDate ? `Từ ${localDateTime(filter.fromDate)}` : 'Từ đầu'} · {filter.toDate ? `đến ${localDateTime(filter.toDate)}` : 'đến hiện tại'}{filter.rating != null ? ` · ${filter.rating} / 5` : ''}{filter.tag ? ` · ${tagLabels[filter.tag as keyof typeof tagLabels]}` : ''}</p>
          {tagStatistics && <dl className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">{tags.map((tag) => <div key={tag} className="border-l-2 border-teal pl-3"><dt className="text-sm">{tagLabels[tag]}</dt><dd className="mt-1 text-xl font-bold tabular-nums">{tagStatistics[tag]}</dd></div>)}</dl>}
        </section>
        {!result && <>
          {analysis.isError && (analysis.error instanceof ApiError && analysis.error.code === 'INSUFFICIENT_DATA'
            ? <p role="status" className="border-l-4 border-teal bg-white p-4">Chưa có đủ phản hồi phù hợp để phân tích.</p>
            : <AdminError onRetry={() => analysis.mutate()} message={analysisErrorMessage(analysis.error)} />)}
          <button type="button" className={`${adminButton} bg-accent`} disabled={!dataset.data.meta.total || analysis.isPending} onClick={() => analysis.mutate()}>
            {analysis.isPending ? 'Đang phân tích bằng AI…' : 'Bắt đầu phân tích'}
          </button>
          {!dataset.data.meta.total && <p className="text-sm">Không có phản hồi phù hợp với bộ lọc.</p>}
        </>}
        {result && <>
          <section className="space-y-4 border-l-4 border-teal bg-white p-5">
            <h2 className="text-xl font-bold">Nhóm vấn đề</h2>
            {result.issueGroups.length ? <ul className="space-y-3">{result.issueGroups.map((group, index) => <li key={`${group.title}-${index}`} className="border border-ink/30 p-4">
              <div className="flex flex-wrap justify-between gap-2"><h3 className="font-bold">{group.title}</h3><span className="text-sm font-semibold">{group.count} phản hồi</span></div>
              <p className="mt-2 text-sm leading-6">{group.summary}</p>
              <details className="mt-3 text-sm"><summary className="cursor-pointer font-semibold">Xem mã phản hồi</summary><ul className="mt-2 space-y-1 font-mono text-xs">{group.feedbackIds.map((id) => <li key={id}>{id}</li>)}</ul></details>
            </li>)}</ul> : <p>Chưa phát hiện nhóm vấn đề nổi bật.</p>}
          </section>
          <section className="space-y-4 border border-ink bg-white p-5"><h2 className="text-xl font-bold">Tóm tắt</h2><p className="text-sm leading-6 whitespace-pre-wrap">{result.summary}</p></section>
          <section className="border border-ink bg-white p-5"><h2 className="text-xl font-bold">Khu vực ưu tiên</h2>{result.priorityAreas.length ? <ul className="mt-3 list-disc space-y-2 pl-5 text-sm">{result.priorityAreas.map((area, i) => <li key={`${area}-${i}`}>{area}</li>)}</ul> : <p className="mt-3 text-sm">Không có khu vực ưu tiên.</p>}</section>
          <section className="border border-ink bg-white p-5"><h2 className="text-xl font-bold">Đề xuất cải thiện</h2>{result.recommendations.length ? <ul className="mt-3 space-y-4">{result.recommendations.map((item, i) => <li key={`${item.title}-${i}`}><h3 className="font-semibold">{item.title}</h3><p className="mt-1 text-sm leading-6">{item.description}</p></li>)}</ul> : <p className="mt-3 text-sm">Không có đề xuất.</p>}</section>
          {save.isError && <AdminError onRetry={() => save.mutate()} message="Không thể lưu kết quả. Vui lòng thử lại." />}
          {save.data ? <div className="flex flex-wrap items-center gap-3 border border-teal bg-white p-4" role="status"><p>Đã lưu kết quả lúc {localDateTime(save.data.createdAt)}.</p><Link className={adminButton} href="/quan-tri/phan-hoi/lich-su-phan-tich">Xem lịch sử</Link></div>
            : <button type="button" className={`${adminButton} bg-accent`} disabled={save.isPending} onClick={() => save.mutate()}>{save.isPending ? 'Đang lưu…' : 'Lưu kết quả'}</button>}
        </>}
      </div>}
  </>;
}
