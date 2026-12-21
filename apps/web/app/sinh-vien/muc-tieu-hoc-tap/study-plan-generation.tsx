'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ApiError, apiRequest } from '../../auth/api';
import { priorityLabel } from '../student-labels';
import { clearStudyContextDraft, StudyContextDraft } from './study-context-draft';

type PreviewTask = {
  previewTaskId: string; topic: { id: string; name: string }; title: string; goal: string; expectedMinutes: number;
  dueDate: string; priority: 'LOW' | 'MEDIUM' | 'HIGH'; reason: string | null;
};
type PreviewResponse = {
  planPreviewRef: string; expiresAt: string; textEditsAllowed?: boolean;
  preview: { planTitle: string; goal: string; availableMinutesPerWeek: number; targetDeadline: string; tasks: PreviewTask[] };
};
type CurrentPlan = { goal: string; availableMinutesPerWeek: number; endDate: string };
type TaskEdit = { title?: string };

function errorText(error: unknown) {
  return error instanceof ApiError ? error.message : 'Không thể xử lý yêu cầu. Kiểm tra kết nối rồi thử lại.';
}

export function StudyPlanGeneration({
  currentPlan,
  draft,
  onApplied,
}: Readonly<{
  currentPlan: CurrentPlan | null;
  draft: StudyContextDraft | null;
  onApplied: () => void;
}>) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [planTitle, setPlanTitle] = useState('');
  const [taskEdits, setTaskEdits] = useState<Record<string, TaskEdit>>({});
  const currentPlanIsPastDeadline = currentPlan ? Date.parse(currentPlan.endDate) <= Date.now() : false;
  const generationDraft = draft ?? (currentPlan && !currentPlanIsPastDeadline ? {
    goal: currentPlan.goal,
    availableMinutesPerWeek: currentPlan.availableMinutesPerWeek,
    targetDeadline: currentPlan.endDate,
  } : null);
  const generate = useMutation({
    mutationFn: (value: StudyContextDraft) => apiRequest<PreviewResponse>('/student/study-plans/generate', {
      method: 'POST',
      body: JSON.stringify({ goal: value.goal, availableHoursPerWeek: value.availableMinutesPerWeek / 60, targetDeadline: value.targetDeadline }),
    }),
    onSuccess: (value) => { setPreview(value); setPlanTitle(value.preview.planTitle); setTaskEdits({}); },
  });
  const apply = useMutation({
    mutationFn: () => {
      if (!preview) throw new Error('Missing plan preview');
      const edits = Object.entries(taskEdits).map(([previewTaskId, edit]) => {
        const task = preview.preview.tasks.find((item) => item.previewTaskId === previewTaskId)!;
        return edit.title !== undefined && edit.title !== task.title ? { previewTaskId, title: edit.title } : null;
      }).filter((edit): edit is { previewTaskId: string; title: string } => edit !== null);
      return apiRequest('/student/study-plans/apply', {
        method: 'POST',
        body: JSON.stringify(preview.textEditsAllowed === false
          ? { planPreviewRef: preview.planPreviewRef }
          : { planPreviewRef: preview.planPreviewRef, planTitle, taskEdits: edits }),
      });
    },
    onSuccess: async () => {
      setConfirmOpen(false);
      clearStudyContextDraft();
      setPreview(null);
      onApplied();
      await queryClient.invalidateQueries({ queryKey: ['student', 'study-plan-current'] });
      router.push('/sinh-vien/ke-hoach-hoc-tap');
    },
  });

  return <>
    <section aria-labelledby="plan-generation-title" className="min-w-0 border border-ink bg-white p-5">
      {generationDraft ? <>
        <p id="plan-generation-title" className="text-sm font-bold uppercase tracking-widest">
          {currentPlan ? 'Tạo kế hoạch mới từ mục tiêu hiện tại' : 'Tạo kế hoạch từ mục tiêu đã xác nhận'}
        </p>
        <p className="mt-3">{generationDraft.goal}</p>
        <p className="mt-1 text-sm">{generationDraft.availableMinutesPerWeek} phút / tuần · Hạn {new Date(generationDraft.targetDeadline).toLocaleDateString('vi-VN')}</p>
        {!preview && <button type="button" disabled={generate.isPending} className="mt-5 min-h-11 border border-ink bg-accent px-4 py-2 font-semibold disabled:opacity-60" onClick={() => generate.mutate(generationDraft)}>
          {generate.isPending ? 'Đang tạo bản xem trước…' : currentPlan ? 'Tạo kế hoạch mới bằng AI' : 'Tạo kế hoạch bằng AI'}
        </button>}
      </> : <p>{currentPlanIsPastDeadline ? 'Kế hoạch hiện tại đã quá hạn. Cập nhật mục tiêu và hạn mới ở biểu mẫu bên dưới để tạo kế hoạch khác.' : 'Chưa có dữ liệu mục tiêu đã xác nhận.'}</p>}
    </section>

    {generate.isError && <p role="alert" className="mt-4 border border-ink border-l-4 border-l-teal bg-white p-4 md:col-span-2">{errorText(generate.error)}</p>}
    {preview && <section aria-labelledby="preview-title" className="mt-6 max-w-3xl border border-ink bg-white p-5 md:col-span-2">
      <p className="text-sm font-bold uppercase tracking-widest">Bản xem trước do AI đề xuất · Chưa lưu</p>
      <h2 id="preview-title" className="mt-2 text-xl font-bold">Kiểm tra kế hoạch trước khi áp dụng</h2>
      {preview.textEditsAllowed === false ? <>
        <p className="mt-4 font-semibold">Tên kế hoạch</p>
        <p className="mt-1 border border-ink/30 px-3 py-2">{preview.preview.planTitle}</p>
      </> : <>
        <label className="mt-4 block font-semibold" htmlFor="preview-plan-title">Tên kế hoạch</label>
        <input id="preview-plan-title" className="mt-1 min-h-11 w-full border border-ink px-3" value={planTitle} onChange={(event) => setPlanTitle(event.target.value)} />
      </>}
      <p className="mt-2 text-sm">{preview.preview.goal} · {preview.preview.availableMinutesPerWeek} phút / tuần</p>
      <ul className="mt-4 space-y-4">
        {preview.preview.tasks.map((task) => {
          const edit = taskEdits[task.previewTaskId] ?? {};
          const setEdit = (value: TaskEdit) => setTaskEdits((previous) => ({ ...previous, [task.previewTaskId]: { ...previous[task.previewTaskId], ...value } }));
          return <li key={task.previewTaskId} className="border-t border-ink/30 pt-4">
            <p className="font-semibold">{task.topic.name}</p>
            {preview.textEditsAllowed === false ? <>
              <p className="mt-2 block text-sm font-semibold">Nhiệm vụ</p>
              <p className="min-h-11 border border-ink/30 px-3 py-2">{task.title}</p>
            </> : <>
              <label className="mt-2 block text-sm" htmlFor={`task-title-${task.previewTaskId}`}>Nhiệm vụ</label>
              <input id={`task-title-${task.previewTaskId}`} className="min-h-11 w-full border border-ink px-3" value={edit.title ?? task.title} onChange={(event) => setEdit({ title: event.target.value })} />
            </>}
            <p className="mt-1 text-sm">{task.goal}{task.reason ? ` · ${task.reason}` : ''}</p>
            <p className="mt-2 text-sm">{task.expectedMinutes} phút · {new Date(task.dueDate).toLocaleDateString('vi-VN')} · Ưu tiên {priorityLabel[task.priority]}</p>
          </li>;
        })}
      </ul>
      {apply.isError && <p role="alert" className="mt-4 border border-ink p-3">{errorText(apply.error)}</p>}
      <div className="mt-5 flex flex-wrap gap-3">
        <button type="button" disabled={apply.isPending} className="min-h-11 border border-ink bg-accent px-4 py-2 font-semibold disabled:opacity-60" onClick={() => setConfirmOpen(true)}>
          Xác nhận áp dụng
        </button>
        <button type="button" disabled={apply.isPending} className="min-h-11 border border-ink px-4 py-2" onClick={() => setPreview(null)}>Từ chối đề xuất</button>
      </div>
    </section>}
    {confirmOpen && <div role="dialog" aria-modal="true" aria-labelledby="confirm-plan-title" className="fixed inset-0 z-50 grid place-items-center bg-ink/60 p-5">
      <section className="w-full max-w-md border border-ink bg-canvas p-6">
        <h2 id="confirm-plan-title" className="text-xl font-bold">Xác nhận lưu kế hoạch</h2>
        <p className="mt-3">Kế hoạch hiện tại sẽ được lưu và thay thế kế hoạch đang hoạt động (nếu có).</p>
        {apply.isPending && <p role="status" className="mt-3">Đang lưu kế hoạch…</p>}
        {apply.isError && <p role="alert" className="mt-3">{errorText(apply.error)}</p>}
        <div className="mt-5 flex gap-3">
          <button type="button" disabled={apply.isPending} className="min-h-11 border border-ink bg-accent px-4 py-2 font-semibold" onClick={() => apply.mutate()}>Lưu kế hoạch</button>
          <button type="button" disabled={apply.isPending} className="min-h-11 border border-ink px-4 py-2" onClick={() => setConfirmOpen(false)}>Hủy</button>
        </div>
      </section>
    </div>}
    {apply.isSuccess && <p role="status" className="mt-4 border border-ink bg-white p-4 md:col-span-2">Kế hoạch đã được lưu.</p>}
  </>;
}
