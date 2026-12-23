'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { components } from '@dacn/contracts';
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
type TaskEdit = { title?: string; goal?: string; expectedMinutes?: number; dueDate?: string; priority?: string };
type Lesson = components['schemas']['StudentLessonsResponseDto']['items'][number];

const priorities = ['LOW', 'MEDIUM', 'HIGH'] as const;
const ignoredWords = new Set(['and', 'the', 'for', 'with', 'from', 'into', 'practice', 'review', 'learn', 'study', 'bai', 'hoc', 'tap', 've', 'va', 'cho', 'cua', 'cac', 'mot']);

function words(value: string): Set<string> {
  return new Set(value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .split(/[^a-z0-9]+/).filter((word) => word.length > 2 && !ignoredWords.has(word))
    .map((word) => word.length > 4 && word.endsWith('s') ? word.slice(0, -1) : word));
}

function linkedLesson(task: PreviewTask, title: string, goal: string, lessons: readonly Lesson[]): Lesson | null {
  const taskWords = words(`${title} ${goal}`);
  return lessons.flatMap((lesson) => {
    if (lesson.topic.id !== task.topic.id) return [];
    const titleWords = words(lesson.title);
    const descriptionWords = words(lesson.description);
    const score = [...titleWords].filter((word) => taskWords.has(word)).length * 3
      + [...descriptionWords].filter((word) => taskWords.has(word)).length;
    return score >= 2 ? [{ lesson, score }] : [];
  }).sort((left, right) => right.score - left.score || left.lesson.id.localeCompare(right.lesson.id))[0]?.lesson ?? null;
}

function dateInputValue(value: string) {
  const date = new Date(value);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function localDateEnd(value: string): Date | null {
  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!parts) return null;
  const [year, month, day] = parts.slice(1).map(Number);
  const date = new Date(year, month - 1, day, 23, 59, 59, 999);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? date : null;
}

function applyDateValue(value: string) {
  const date = localDateEnd(value);
  if (!date) throw new Error('Invalid task due date');
  return date.toISOString();
}

function errorText(error: unknown) {
  return error instanceof ApiError ? error.message : 'Không thể xử lý yêu cầu. Kiểm tra kết nối rồi thử lại.';
}

export function StudyPlanGeneration({
  currentPlan,
  draft,
  onApplied,
  onPreviewOpenChange,
}: Readonly<{
  currentPlan: CurrentPlan | null;
  draft: StudyContextDraft | null;
  onApplied: () => void;
  onPreviewOpenChange: (open: boolean) => void;
}>) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [planTitle, setPlanTitle] = useState('');
  const [taskEdits, setTaskEdits] = useState<Record<string, TaskEdit>>({});
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const lessons = useQuery({
    queryKey: ['student', 'study-plan-preview-lessons'],
    queryFn: () => apiRequest<components['schemas']['StudentLessonsResponseDto']>('/student/lessons'),
    enabled: !!preview,
  });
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
    onSuccess: (value) => {
      setPreview(value);
      setPlanTitle(value.preview.planTitle);
      setTaskEdits({});
      setFieldErrors({});
      onPreviewOpenChange(true);
    },
  });
  const apply = useMutation({
    mutationFn: () => {
      if (!preview) throw new Error('Missing plan preview');
      if (preview.textEditsAllowed === false) return apiRequest('/student/study-plans/apply', {
        method: 'POST', body: JSON.stringify({ planPreviewRef: preview.planPreviewRef }),
      });
      const edits = preview.preview.tasks.flatMap((task) => {
        const edit = taskEdits[task.previewTaskId];
        if (!edit) return [];
        const changed = {
          ...(edit.title !== undefined && edit.title.trim() !== task.title ? { title: edit.title.trim() } : {}),
          ...(edit.goal !== undefined && edit.goal.trim() !== task.goal ? { goal: edit.goal.trim() } : {}),
          ...(edit.expectedMinutes !== undefined && edit.expectedMinutes !== task.expectedMinutes ? { expectedMinutes: edit.expectedMinutes } : {}),
          ...(edit.dueDate !== undefined && edit.dueDate !== dateInputValue(task.dueDate) ? { dueDate: applyDateValue(edit.dueDate) } : {}),
          ...(edit.priority !== undefined && edit.priority !== task.priority ? { priority: edit.priority } : {}),
        };
        return Object.keys(changed).length ? [{ previewTaskId: task.previewTaskId, ...changed }] : [];
      });
      return apiRequest('/student/study-plans/apply', {
        method: 'POST',
        body: JSON.stringify({
          planPreviewRef: preview.planPreviewRef,
          ...(planTitle.trim() !== preview.preview.planTitle ? { planTitle: planTitle.trim() } : {}),
          ...(edits.length ? { taskEdits: edits } : {}),
        }),
      });
    },
    onSuccess: async () => {
      setConfirmOpen(false);
      clearStudyContextDraft();
      setPreview(null);
      onPreviewOpenChange(false);
      onApplied();
      await queryClient.invalidateQueries({ queryKey: ['student', 'study-plan-current'] });
      router.push('/sinh-vien/ke-hoach-hoc-tap');
    },
  });

  function closePreview() {
    setConfirmOpen(false);
    setPreview(null);
    setFieldErrors({});
    onPreviewOpenChange(false);
  }

  function setTaskEdit(taskId: string, value: TaskEdit) {
    setTaskEdits((previous) => ({ ...previous, [taskId]: { ...previous[taskId], ...value } }));
    setFieldErrors((previous) => {
      const next = { ...previous };
      for (const field of Object.keys(value)) delete next[`${taskId}.${field}`];
      return next;
    });
  }

  function requestApplyConfirmation() {
    if (!preview || preview.textEditsAllowed === false) {
      setConfirmOpen(true);
      return;
    }
    const nextErrors: Record<string, string> = {};
    if (!planTitle.trim()) nextErrors.planTitle = 'Nhập tên kế hoạch.';
    for (const task of preview.preview.tasks) {
      const edit = taskEdits[task.previewTaskId] ?? {};
      const title = edit.title ?? task.title;
      const goal = edit.goal ?? task.goal;
      const expectedMinutes = edit.expectedMinutes ?? task.expectedMinutes;
      const dueDate = edit.dueDate ?? dateInputValue(task.dueDate);
      const priority = edit.priority ?? task.priority;
      if (!title.trim()) nextErrors[`${task.previewTaskId}.title`] = 'Nhập tên nhiệm vụ.';
      if (!goal.trim()) nextErrors[`${task.previewTaskId}.goal`] = 'Nhập mô tả hoặc mục tiêu.';
      if (!Number.isInteger(expectedMinutes) || expectedMinutes <= 0) nextErrors[`${task.previewTaskId}.expectedMinutes`] = 'Thời lượng phải là số phút nguyên lớn hơn 0.';
      if (!priorities.includes(priority as typeof priorities[number])) nextErrors[`${task.previewTaskId}.priority`] = 'Chọn mức ưu tiên hợp lệ.';
      const dueDateUnchanged = edit.dueDate === undefined || edit.dueDate === dateInputValue(task.dueDate);
      const dueAt = dueDateUnchanged ? new Date(task.dueDate) : localDateEnd(dueDate);
      if (!dueDate || !dueAt || Number.isNaN(dueAt.getTime()) || dueAt < new Date() || dueAt > new Date(preview.preview.targetDeadline)) {
        nextErrors[`${task.previewTaskId}.dueDate`] = 'Chọn hạn hoàn thành hợp lệ, không muộn hơn hạn mục tiêu.';
      }
    }
    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length === 0) setConfirmOpen(true);
  }

  const today = new Date();
  const minDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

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
    {preview && <section aria-labelledby="preview-title" className="mt-6 w-full min-w-0 border border-ink bg-white p-5 md:col-span-2">
      <div className="flex justify-end">
        <button type="button" disabled={apply.isPending} className="min-h-11 border border-ink px-4 py-2 focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-60" onClick={closePreview}>
          Đóng bản xem trước
        </button>
      </div>
      <p className="mt-3 text-sm font-bold uppercase tracking-widest">Bản xem trước do AI đề xuất · Chưa lưu</p>
      <h2 id="preview-title" className="mt-2 text-xl font-bold">Kiểm tra kế hoạch trước khi áp dụng</h2>
      {preview.textEditsAllowed === false ? <>
        <p className="mt-4 font-semibold">Tên kế hoạch</p>
        <p className="mt-1 border border-ink/30 px-3 py-2">{preview.preview.planTitle}</p>
      </> : <>
        <label className="mt-4 block font-semibold" htmlFor="preview-plan-title">Tên kế hoạch</label>
        <input id="preview-plan-title" aria-invalid={!!fieldErrors.planTitle} aria-describedby={fieldErrors.planTitle ? 'preview-plan-title-error' : undefined}
          className="mt-1 min-h-11 w-full border border-ink px-3 focus-visible:outline-2 focus-visible:outline-teal" value={planTitle}
          onChange={(event) => { setPlanTitle(event.target.value); setFieldErrors((previous) => { const next = { ...previous }; delete next.planTitle; return next; }); }} />
        {fieldErrors.planTitle && <p id="preview-plan-title-error" role="alert" className="mt-1 text-sm text-red-800">{fieldErrors.planTitle}</p>}
      </>}
      <p className="mt-2 text-sm">{preview.preview.goal} · {preview.preview.availableMinutesPerWeek} phút / tuần</p>
      {lessons.isError && <p role="alert" className="mt-3 text-sm text-red-800">Không thể tải bài học liên kết.</p>}
      <div className="mt-5 min-w-0">
        <table aria-label="Nhiệm vụ trong bản xem trước" className="w-full table-fixed border-collapse">
          <thead className="hidden border-b-2 border-ink bg-canvas text-left lg:table-header-group">
            <tr>
              <th scope="col" className="w-[18%] p-3">Nhiệm vụ</th>
              <th scope="col" className="w-[24%] p-3">Mô tả / mục tiêu</th>
              <th scope="col" className="w-[11%] p-3">Thời lượng</th>
              <th scope="col" className="w-[15%] p-3">Hạn hoàn thành</th>
              <th scope="col" className="w-[12%] p-3">Mức ưu tiên</th>
              <th scope="col" className="w-[20%] p-3">Bài học liên kết</th>
            </tr>
          </thead>
          <tbody className="block lg:table-row-group">
            {preview.preview.tasks.map((task) => {
              const edit = taskEdits[task.previewTaskId] ?? {};
              const title = edit.title ?? task.title;
              const goal = edit.goal ?? task.goal;
              const lesson = lessons.data?.items ? linkedLesson(task, title, goal, lessons.data.items) : null;
              const staticValues = preview.textEditsAllowed === false;
              const fields: Array<{ key: keyof TaskEdit; label: string; errorKey: string; value: string | number; inputId: string }> = [
                { key: 'title', label: `Nhiệm vụ: ${task.topic.name}`, errorKey: 'title', value: title, inputId: `task-title-${task.previewTaskId}` },
                { key: 'goal', label: `Mô tả / mục tiêu: ${task.topic.name}`, errorKey: 'goal', value: goal, inputId: `task-goal-${task.previewTaskId}` },
                { key: 'expectedMinutes', label: `Thời lượng (phút): ${task.topic.name}`, errorKey: 'expectedMinutes', value: edit.expectedMinutes ?? task.expectedMinutes, inputId: `task-minutes-${task.previewTaskId}` },
                { key: 'dueDate', label: `Hạn hoàn thành: ${task.topic.name}`, errorKey: 'dueDate', value: edit.dueDate ?? dateInputValue(task.dueDate), inputId: `task-date-${task.previewTaskId}` },
                { key: 'priority', label: `Mức ưu tiên: ${task.topic.name}`, errorKey: 'priority', value: edit.priority ?? task.priority, inputId: `task-priority-${task.previewTaskId}` },
              ];
              return <tr key={task.previewTaskId} className="mb-4 block border border-ink/30 p-3 last:mb-0 lg:table-row lg:border-x-0 lg:border-t-0 lg:p-0">
                {fields.map((field) => {
                  const errorKey = `${task.previewTaskId}.${field.errorKey}`;
                  const errorId = `${field.inputId}-error`;
                  return <td key={field.key} className="block border-b border-ink/20 py-3 first:pt-1 last:border-b-0 last:pb-1 lg:table-cell lg:border-b lg:p-3">
                    <span className="mb-1 block text-sm font-semibold lg:hidden">{field.label}</span>
                    {staticValues ? <p className="min-h-11 border border-ink/30 px-3 py-2" aria-label={field.label}>
                      {field.key === 'expectedMinutes' ? `${field.value} phút`
                        : field.key === 'dueDate' ? new Date(task.dueDate).toLocaleDateString('vi-VN')
                          : field.key === 'priority' ? priorityLabel[String(field.value)] : field.value}
                    </p> : <>
                      {field.key === 'title' || field.key === 'goal' ? <>
                        <label className="sr-only" htmlFor={field.inputId}>{field.label}</label>
                        <input id={field.inputId} aria-label={field.label} aria-invalid={!!fieldErrors[errorKey]} aria-describedby={fieldErrors[errorKey] ? errorId : undefined}
                          className="min-h-11 w-full min-w-0 border border-ink px-3 focus-visible:outline-2 focus-visible:outline-teal"
                          value={String(field.value)} onChange={(event) => setTaskEdit(task.previewTaskId, { [field.key]: event.target.value })} />
                      </> : field.key === 'expectedMinutes' ? <>
                        <label className="sr-only" htmlFor={field.inputId}>{field.label}</label>
                        <input id={field.inputId} aria-label={field.label} type="number" inputMode="numeric" step="1" min="1"
                          aria-invalid={!!fieldErrors[errorKey]} aria-describedby={fieldErrors[errorKey] ? errorId : undefined}
                          className="min-h-11 w-full min-w-0 border border-ink px-3 focus-visible:outline-2 focus-visible:outline-teal"
                          value={field.value} onChange={(event) => setTaskEdit(task.previewTaskId, { expectedMinutes: event.target.value === '' ? 0 : Number(event.target.value) })} />
                      </> : field.key === 'dueDate' ? <>
                        <label className="sr-only" htmlFor={field.inputId}>{field.label}</label>
                        <input id={field.inputId} aria-label={field.label} type="date" min={minDate} max={dateInputValue(preview.preview.targetDeadline)}
                          aria-invalid={!!fieldErrors[errorKey]} aria-describedby={fieldErrors[errorKey] ? errorId : undefined}
                          className="min-h-11 w-full min-w-0 border border-ink px-3 focus-visible:outline-2 focus-visible:outline-teal"
                          value={String(field.value)} onChange={(event) => setTaskEdit(task.previewTaskId, { dueDate: event.target.value })} />
                      </> : <>
                        <label className="sr-only" htmlFor={field.inputId}>{field.label}</label>
                        <select id={field.inputId} aria-label={field.label} aria-invalid={!!fieldErrors[errorKey]} aria-describedby={fieldErrors[errorKey] ? errorId : undefined}
                          className="min-h-11 w-full min-w-0 border border-ink bg-white px-3 focus-visible:outline-2 focus-visible:outline-teal"
                          value={String(field.value)} onChange={(event) => setTaskEdit(task.previewTaskId, { priority: event.target.value })}>
                          <option value="">Chọn mức ưu tiên</option>
                          {priorities.map((priority) => <option key={priority} value={priority}>{priorityLabel[priority]}</option>)}
                        </select>
                      </>}
                      {fieldErrors[errorKey] && <p id={errorId} role="alert" className="mt-1 text-sm text-red-800">{fieldErrors[errorKey]}</p>}
                    </>}
                  </td>;
                })}
                <td className="block py-3 last:pb-1 lg:table-cell lg:p-3">
                  <span className="mb-1 block text-sm font-semibold lg:hidden">Bài học liên kết</span>
                  <p aria-label="Bài học liên kết" className="min-h-11 border border-ink/30 px-3 py-2">
                    {lessons.isPending ? 'Đang tải bài học…' : lessons.isError ? 'Không thể tải bài học.' : lesson?.title ?? 'Chưa có bài học phù hợp'}
                  </p>
                  {task.reason && <p className="mt-2 text-sm">{task.reason}</p>}
                </td>
              </tr>;
            })}
          </tbody>
        </table>
      </div>
      {apply.isError && <p role="alert" className="mt-4 border border-ink p-3">{errorText(apply.error)}</p>}
      <div className="mt-5 flex flex-wrap gap-3">
        <button type="button" disabled={apply.isPending} className="min-h-11 border border-ink bg-accent px-4 py-2 font-semibold disabled:opacity-60" onClick={requestApplyConfirmation}>
          Xác nhận áp dụng
        </button>
        <button type="button" disabled={apply.isPending} className="min-h-11 border border-ink px-4 py-2" onClick={closePreview}>Từ chối đề xuất</button>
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
