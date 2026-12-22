'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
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
  const result = analysis.data;
  const [draft, setDraft] = useState<typeof result>();
  const activeDraft = draft && draft.analysisRef === result?.analysisRef ? draft : undefined;
  function editPayload() {
    if (!activeDraft || !result) return undefined;
    const summary = activeDraft.summary !== result.summary ? activeDraft.summary : undefined;
    const priorityAreas = activeDraft.priorityAreas.flatMap((text, index) => text === result.priorityAreas[index] ? [] : [{index, text}]);
    const recommendations = activeDraft.recommendations.flatMap((item, index) => {
      const previous = result.recommendations[index];
      const title = item.title !== previous.title ? item.title : undefined;
      const description = item.description !== previous.description ? item.description : undefined;
      return title !== undefined || description !== undefined ? [{index, title, description}] : [];
    });
    if (summary === undefined && !priorityAreas.length && !recommendations.length) return undefined;
    return {summary, priorityAreas, recommendations};
  }
  const save = useMutation({
    mutationFn: () => apiRequest<components['schemas']['SaveAdminFeedbackAnalysisResponseDto']>('/admin/feedback/analyses', {
      method: 'POST', body: JSON.stringify({ analysisRef: analysis.data!.analysisRef, edits: editPayload() }),
    }),
  });
  const tags = Object.keys(tagLabels) as (keyof typeof tagLabels)[];

  const totalFeedback = result?.dataset.totalFeedback ?? dataset.data?.meta.total ?? 0;
  const tagStatistics = result?.dataset.tagStatistics ?? dataset.data?.tagStatistics;
  const filter = result?.dataset.filter ?? parsed.filter;
  const displayed = save.data && activeDraft ? activeDraft : result;
  const emptyDataset = !result && dataset.data?.meta.total === 0;

  return <>
    <AdminHeading title="Phân tích phản hồi bằng AI" description="AI phân tích nội dung phản hồi theo tag đã lưu. Kết quả là gợi ý để Admin xem xét; hệ thống không tự thay đổi dữ liệu." />
    {parsed.error ? <p role="alert" className="mt-6 border-l-4 border-ink bg-accent p-4">{parsed.error}</p>
      : dataset.isPending ? <AdminSkeleton label="Đang tải tập phản hồi…" />
      : dataset.isError ? <AdminError onRetry={() => void dataset.refetch()} />
      : dataset.data && <div className="mt-6 space-y-6">
        <section className="border border-ink bg-white p-5">
          <h2 className="font-bold">Tập dữ liệu</h2>
          <p className="mt-2 text-sm">{totalFeedback} phản hồi phù hợp với bộ lọc hiện tại.</p>
          {emptyDataset && <p className="mt-1 text-sm font-semibold">Không có phản hồi phù hợp với bộ lọc.</p>}
          <p className="mt-2 text-sm">Bộ lọc: {filter.fromDate ? `Từ ${localDateTime(filter.fromDate)}` : 'Từ đầu'} · {filter.toDate ? `đến ${localDateTime(filter.toDate)}` : 'đến hiện tại'}{filter.rating != null ? ` · ${filter.rating} / 5` : ''}{filter.tag ? ` · ${tagLabels[filter.tag as keyof typeof tagLabels]}` : ''}</p>
          {tagStatistics && <dl className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">{tags.map((tag) => <div key={tag} className="border-l-2 border-teal pl-3"><dt className="text-sm">{tagLabels[tag]}</dt><dd className="mt-1 text-xl font-bold tabular-nums">{tagStatistics[tag]}</dd></div>)}</dl>}
        </section>
        {!result && <>
          {!emptyDataset && analysis.isError && (analysis.error instanceof ApiError && analysis.error.code === 'INSUFFICIENT_DATA'
            ? <p role="status" className="border-l-4 border-teal bg-white p-4">Chưa có đủ phản hồi phù hợp để phân tích.</p>
            : <AdminError onRetry={() => analysis.mutate()} message={analysisErrorMessage(analysis.error)} />)}
          <button type="button" className={`${adminButton} bg-accent`} disabled={!dataset.data.meta.total || analysis.isPending} onClick={() => analysis.mutate()}>
            {analysis.isPending ? 'Đang phân tích bằng AI…' : 'Bắt đầu phân tích'}
          </button>
        </>}
        {result && <>
          <nav aria-label="Đọc nhanh kết quả" className="flex flex-wrap gap-x-5 gap-y-2 text-sm font-semibold text-teal [&_a]:inline-flex [&_a]:min-h-8 [&_a]:items-center [&_a]:underline [&_a]:underline-offset-4 [&_a:focus-visible]:outline-2 [&_a:focus-visible]:outline-offset-2">
            <a href="#tom-tat-phan-hoi">Tóm tắt</a>
            <a href="#khu-vuc-uu-tien">Khu vực ưu tiên</a>
            <a href="#de-xuat-cai-thien">Đề xuất cải thiện</a>
          </nav>
          <section className="space-y-4 border-l-4 border-teal bg-white p-5 wrap-anywhere">
            <h2 className="text-xl font-bold">Nhóm vấn đề</h2>
            {result.issueGroups.length ? <ul className="space-y-3">{result.issueGroups.map((group, index) => <li key={`${group.title}-${index}`} className="border border-ink/30 p-4">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <h3 className="min-w-0 font-bold">{group.title}</h3>
                <span className="shrink-0 whitespace-nowrap text-sm font-semibold tabular-nums text-teal">{group.count} phản hồi</span>
              </div>
              <p className="mt-2 text-sm leading-6">{group.summary}</p>
              <details className="mt-3 text-sm"><summary className="cursor-pointer font-semibold">Xem mã phản hồi</summary><ul className="mt-2 space-y-1 font-mono text-xs">{group.feedbackIds.map((id) => <li key={id}>{id}</li>)}</ul></details>
            </li>)}</ul> : <p>Chưa phát hiện nhóm vấn đề nổi bật.</p>}
          </section>
          <section className="space-y-4 border border-ink bg-white p-5 wrap-anywhere">
            <h2 id="tom-tat-phan-hoi" tabIndex={-1} className="scroll-mt-4 text-xl font-bold">Tóm tắt</h2>
            <p className="text-sm leading-6 whitespace-pre-wrap">{displayed?.summary}</p>
          </section>
          <section className="border border-ink bg-white p-5 wrap-anywhere">
            <h2 id="khu-vuc-uu-tien" tabIndex={-1} className="scroll-mt-4 text-xl font-bold">Khu vực ưu tiên</h2>
            {displayed?.priorityAreas.length ? <ul className="mt-3 list-disc space-y-2 pl-5 text-sm">{displayed.priorityAreas.map((area, i) => <li key={`${area}-${i}`}>{area}</li>)}</ul> : <p className="mt-3 text-sm">Không có khu vực ưu tiên.</p>}
          </section>
          <section className="border border-ink bg-white p-5 wrap-anywhere">
            <h2 id="de-xuat-cai-thien" tabIndex={-1} className="scroll-mt-4 text-xl font-bold">Đề xuất cải thiện</h2>
            {displayed?.recommendations.length ? <ul className="mt-3 space-y-4">{displayed.recommendations.map((item, i) => (
              <li key={`${item.title}-${i}`}>
                <h3 className="font-semibold">{item.title}</h3>
                <p className="mt-1 text-sm leading-6 whitespace-pre-wrap">{item.description}</p>
              </li>
            ))}</ul> : <p className="mt-3 text-sm">Không có đề xuất.</p>}
          </section>
          {!save.data && (activeDraft ? <fieldset disabled={save.isPending} className="space-y-4 border border-ink bg-white p-5">
            <legend className="font-bold">Chỉnh nội dung trước khi lưu</legend>
            <label className="block">Tóm tắt<textarea aria-label="Tóm tắt" className="block w-full border p-2" value={activeDraft.summary}
              onChange={event => setDraft({...activeDraft, summary: event.target.value})} /></label>
            {activeDraft.priorityAreas.map((text, index) => <label key={index} className="block">Khu vực ưu tiên {index + 1}
              <input className="block w-full border p-2" value={text} onChange={event => setDraft({...activeDraft,
                priorityAreas: activeDraft.priorityAreas.map((value, i) => i === index ? event.target.value : value)})} /></label>)}
            {activeDraft.recommendations.map((item, index) => <div key={index} className="space-y-2">
              {(['title', 'description'] as const).map(field => <label key={field} className="block">{field === 'title' ? 'Tiêu đề' : 'Mô tả'} đề xuất {index + 1}
                <textarea className="block w-full border p-2" value={item[field]} onChange={event => setDraft({...activeDraft,
                  recommendations: activeDraft.recommendations.map((value, i) => i === index ? {...value, [field]: event.target.value} : value)})} /></label>)}
            </div>)}
            <button type="button" className={adminButton} onClick={() => setDraft(undefined)}>Hủy chỉnh sửa</button>
          </fieldset> : <button type="button" disabled={save.isPending} className={adminButton} onClick={() => setDraft(result)}>Chỉnh sửa nội dung</button>)}
          {save.isError && <AdminError onRetry={() => save.mutate()} message={save.error instanceof ApiError ? save.error.message : "Không thể lưu kết quả. Vui lòng thử lại."} />}
          {save.data ? <div className="flex flex-wrap items-center gap-3 border border-teal bg-white p-4" role="status"><p>Đã lưu kết quả lúc {localDateTime(save.data.createdAt)}.</p><Link className={adminButton} href="/quan-tri/phan-hoi/lich-su-phan-tich">Xem lịch sử</Link></div>
            : <button type="button" className={`${adminButton} bg-accent`} disabled={save.isPending} onClick={() => save.mutate()}>{save.isPending ? 'Đang lưu…' : 'Lưu kết quả'}</button>}
        </>}
      </div>}
  </>;
}
