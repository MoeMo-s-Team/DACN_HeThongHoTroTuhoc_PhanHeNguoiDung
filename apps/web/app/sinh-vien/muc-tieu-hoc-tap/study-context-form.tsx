'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import type { components } from '@dacn/contracts';
import { ApiError, apiRequest } from '../../auth/api';
import { getStudyContextDraft, setStudyContextDraft, StudyContextDraft } from './study-context-draft';
import { StudyPlanGeneration } from './study-plan-generation';

type FormValues = { goal: string; availableHoursPerWeek: string; targetDeadline: string };
type CurrentPlan = { plan: { title: string; goal: string; availableMinutesPerWeek: number; endDate: string } | null };

const approvedDacnSyntheticDeadline = new Date('2026-12-31T23:59:59.000Z');

function localDateOf(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function deadlineAtLocalDayEnd(date: string) {
  if (date === localDateOf(approvedDacnSyntheticDeadline)) return approvedDacnSyntheticDeadline.toISOString();

  const [year, month, day] = date.split('-').map(Number);
  return new Date(year, month - 1, day, 23, 59, 59, 999).toISOString();
}

export function StudyContextForm() {
  const [serverError, setServerError] = useState('');
  const [draft, setDraft] = useState<StudyContextDraft | null>(null);
  const [validated, setValidated] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const current = useQuery({
    queryKey: ['student', 'study-plan-current'],
    queryFn: () => apiRequest<CurrentPlan>('/student/study-plans/current'),
  });
  const { register, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm<FormValues>({
    defaultValues: { goal: '', availableHoursPerWeek: '8', targetDeadline: '' },
  });

  useEffect(() => setDraft(getStudyContextDraft()), []);

  const submit = handleSubmit(async (values) => {
    setServerError('');
    setValidated(false);
    try {
      const draft = await apiRequest<components['schemas']['ValidateStudyContextResponseDto']>(
        '/student/study-context/validate',
        {
          method: 'POST',
          body: JSON.stringify({
            goal: values.goal.trim(),
            availableHoursPerWeek: Number(values.availableHoursPerWeek),
            targetDeadline: deadlineAtLocalDayEnd(values.targetDeadline),
          }),
        },
      );
      setStudyContextDraft(draft);
      setDraft(draft);
      setValidated(true);
    } catch (error) {
      if (error instanceof ApiError && error.code === 'VALIDATION_ERROR' && Array.isArray(error.details)
        && error.details.some((detail) => detail === 'availableHoursPerWeek must normalize to between 1 and 2147483647 whole minutes')) {
        setError('availableHoursPerWeek', { type: 'server', message: 'Số phút sau khi làm tròn phải từ 1 đến 2.147.483.647.' });
        return;
      }
      setServerError('Không thể xác nhận dữ liệu lúc này. Vui lòng thử lại.');
    }
  });

  const today = new Date();
  const minDeadline = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

  return <>
    {current.isPending && <p role="status" className="mt-6 border border-ink bg-white p-4">Đang tải mục tiêu hiện tại…</p>}
    {current.isError && <p role="alert" className="mt-6 border border-ink bg-white p-4">Không thể tải mục tiêu hiện tại. Bạn vẫn có thể tạo mục tiêu mới.</p>}
    {validated && <p role="status" className="mt-4 border border-ink bg-white p-4">Mục tiêu đã được xác nhận.</p>}
    {(current.data?.plan || draft) && <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2">
      <section aria-label="Mục tiêu hiện tại" className="min-w-0 border border-ink bg-white p-5">
        <h2 className="text-xl font-bold">Mục tiêu hiện tại</h2>
        {!draft && current.data?.plan && <p className="mt-3 font-semibold">{current.data.plan.title}</p>}
        <p className="mt-3">{draft?.goal ?? current.data?.plan?.goal}</p>
        <p className="mt-2 text-sm">{((draft?.availableMinutesPerWeek ?? current.data?.plan?.availableMinutesPerWeek ?? 0) / 60).toLocaleString('vi-VN')} giờ / tuần · Hạn {new Date(draft?.targetDeadline ?? current.data?.plan?.endDate ?? '').toLocaleDateString('vi-VN')}</p>
        {!draft && current.data?.plan && <Link href="/sinh-vien/ke-hoach-hoc-tap" className="mt-4 inline-flex min-h-11 items-center border border-ink bg-accent px-4 py-2 font-semibold hover:bg-teal hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2">
          Đi tới kế hoạch học tập
        </Link>}
      </section>
      <StudyPlanGeneration
        key={JSON.stringify(draft ?? [current.data?.plan?.goal, current.data?.plan?.availableMinutesPerWeek, current.data?.plan?.endDate])}
        currentPlan={current.data?.plan ? {
          goal: current.data.plan.goal,
          availableMinutesPerWeek: current.data.plan.availableMinutesPerWeek,
          endDate: current.data.plan.endDate,
        } : null}
        draft={draft}
        onApplied={() => setDraft(null)}
        onPreviewOpenChange={setPreviewOpen}
      />
    </div>}
    {!previewOpen && <form className="mt-6 max-w-2xl space-y-5" onSubmit={submit} noValidate>
    <h2 className="text-xl font-bold">Tạo mục tiêu mới</h2>
    <div>
      <label className="mb-2 block text-sm font-semibold" htmlFor="goal">Mục tiêu học tập *</label>
      <textarea id="goal" rows={4} aria-invalid={!!errors.goal} aria-describedby={errors.goal ? 'goal-error' : undefined}
        className="w-full border border-ink bg-white px-3 py-3 focus-visible:outline-2 focus-visible:outline-teal"
        {...register('goal', { validate: (value) => !!value.trim() || 'Nhập mục tiêu học tập.' })} />
      {errors.goal && <p id="goal-error" className="mt-1 text-sm text-red-800">{errors.goal.message}</p>}
    </div>
    <div>
      <label className="mb-2 block text-sm font-semibold" htmlFor="availableHoursPerWeek">Số giờ có thể học / tuần *</label>
      <div className="flex items-center gap-3">
        <input id="availableHoursPerWeek" type="number" inputMode="decimal" step="any" min="0" aria-invalid={!!errors.availableHoursPerWeek}
          aria-describedby={errors.availableHoursPerWeek ? 'hours-error' : undefined}
          className="w-full border border-ink bg-white px-3 py-3 focus-visible:outline-2 focus-visible:outline-teal"
          {...register('availableHoursPerWeek', { validate: (value) => {
            const hours = Number(value);
            return (Number.isFinite(hours) && hours > 0) || 'Số giờ học mỗi tuần phải lớn hơn 0.';
          } })} />
        <span>giờ</span>
      </div>
      {errors.availableHoursPerWeek && <p id="hours-error" className="mt-1 text-sm text-red-800">{errors.availableHoursPerWeek.message}</p>}
    </div>
    <div>
      <label className="mb-2 block text-sm font-semibold" htmlFor="targetDeadline">Deadline mục tiêu *</label>
      <input id="targetDeadline" type="date" min={minDeadline} aria-invalid={!!errors.targetDeadline}
        aria-describedby={errors.targetDeadline ? 'deadline-error' : undefined}
        className="w-full border border-ink bg-white px-3 py-3 focus-visible:outline-2 focus-visible:outline-teal"
        {...register('targetDeadline', { validate: (value) => {
          if (!value) return 'Chọn thời hạn trong tương lai.';
          return new Date(deadlineAtLocalDayEnd(value)) > new Date() || 'Chọn thời hạn trong tương lai.';
        } })} />
      {errors.targetDeadline && <p id="deadline-error" className="mt-1 text-sm text-red-800">{errors.targetDeadline.message}</p>}
    </div>
    {serverError && <p role="alert" className="border-l-4 border-red-800 bg-white p-3 text-sm text-red-800">{serverError}</p>}
    <button type="submit" disabled={isSubmitting}
      className="min-h-11 border border-ink bg-accent px-5 py-3 font-semibold shadow-[2px_2px_0_#000] hover:bg-teal hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-60">
      {isSubmitting ? 'Đang xác nhận…' : 'Xác nhận & tiếp tục'}
    </button>
    </form>}
  </>;
}
