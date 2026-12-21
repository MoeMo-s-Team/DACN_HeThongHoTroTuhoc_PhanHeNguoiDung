'use client';

import { Fragment, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import type { components } from '@dacn/contracts';
import { ApiError, apiRequest } from '../../auth/api';
import { StudentNavigation } from '../student-navigation';
import { planStatusLabel, taskStatusLabel } from '../student-labels';

type StudyPlansResponse = components['schemas']['StudentStudyPlansResponseDto'];

function errorText(error: unknown) {
  return error instanceof ApiError ? error.message : 'Không thể xử lý yêu cầu. Kiểm tra kết nối rồi thử lại.';
}

export function StudyPlanHandoff() {
  const [expandedPlanId, setExpandedPlanId] = useState<string | null>(null);
  const current = useQuery({
    queryKey: ['student', 'study-plans'],
    queryFn: () => apiRequest<StudyPlansResponse>('/student/study-plans'),
  });

  return <div className="grid w-full gap-8 px-5 py-8 sm:px-6 lg:grid-cols-[15rem_minmax(0,1fr)] lg:px-6">
    <StudentNavigation currentPath="/sinh-vien/ke-hoach-hoc-tap" />
    <section aria-labelledby="study-plan-title" className="min-w-0">
      <header className="border-b border-ink pb-6">
        <p className="text-sm font-bold uppercase tracking-widest text-teal">Student · Học tập</p>
        <h1 id="study-plan-title" className="mt-2 text-3xl font-bold text-teal sm:text-4xl">Kế hoạch học tập</h1>
      </header>

      {current.isPending && <p role="status" className="mt-6 border border-ink bg-white p-5">Đang tải kế hoạch học tập…</p>}
      {current.isError && <div role="alert" className="mt-6 border border-ink bg-white p-5">
        <p>{errorText(current.error)}</p>
        <button type="button" className="mt-3 min-h-11 border border-ink px-4 py-2" onClick={() => void current.refetch()}>Thử lại</button>
      </div>}

      {current.data && current.data.items.length === 0 && <div role="status" className="mt-6 border border-ink bg-white p-5">
        <p>Chưa có kế hoạch học tập nào.</p>
        <Link href="/sinh-vien/muc-tieu-hoc-tap" className="mt-3 inline-flex min-h-11 items-center font-semibold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2">
          Mục tiêu học tập
        </Link>
      </div>}

      {!!current.data?.items.length && <div className="mt-6 border border-ink bg-white">
        <table aria-label="Danh sách kế hoạch học tập" className="w-full border-collapse text-left">
          <thead className="hidden bg-teal text-white md:table-header-group">
            <tr>
              <th scope="col" className="px-5 py-3">Kế hoạch</th>
              <th scope="col" className="px-5 py-3">Thời lượng</th>
              <th scope="col" className="px-5 py-3">Hạn hoàn thành</th>
              <th scope="col" className="px-5 py-3">Trạng thái</th>
              <th scope="col" className="px-5 py-3 text-center">Thao tác</th>
            </tr>
          </thead>
          <tbody className="block md:table-row-group">
            {current.data.items.map((plan) => {
              const expanded = expandedPlanId === plan.id;
              const label = expanded ? 'Thu gọn' : 'Xem chi tiết';
              const detailsId = `study-plan-details-${plan.id}`;
              const tooltipId = `study-plan-tooltip-${plan.id}`;
              return <Fragment key={plan.id}>
                <tr className="grid grid-cols-2 gap-x-4 gap-y-3 border-b border-ink/20 p-4 md:table-row md:p-0">
                  <th scope="row" className="col-span-2 min-w-0 px-1 py-1 font-semibold md:px-5 md:py-4">
                    <span className="mb-1 block text-xs font-medium text-ink/70 md:hidden">Kế hoạch</span>
                    <span className="break-words">{plan.title}</span>
                  </th>
                  <td className="min-w-0 px-1 py-1 text-sm tabular-nums md:px-5 md:py-4">
                    <span className="mb-1 block text-xs font-medium text-ink/70 md:hidden">Thời lượng</span>
                    {plan.availableMinutesPerWeek} phút/tuần
                  </td>
                  <td className="min-w-0 px-1 py-1 text-sm tabular-nums md:px-5 md:py-4">
                    <span className="mb-1 block text-xs font-medium text-ink/70 md:hidden">Hạn hoàn thành</span>
                    {new Date(plan.endDate).toLocaleDateString('vi-VN')}
                  </td>
                  <td className="min-w-0 px-1 py-1 text-sm font-semibold md:px-5 md:py-4">
                    <span className="mb-1 block text-xs font-medium text-ink/70 md:hidden">Trạng thái</span>
                    {planStatusLabel[plan.status] ?? plan.status}
                  </td>
                  <td className="px-1 py-1 md:px-5 md:py-3">
                    <div className="group relative flex justify-start md:justify-center">
                      <button
                        type="button"
                        aria-label={label}
                        aria-describedby={tooltipId}
                        aria-controls={detailsId}
                        aria-expanded={expanded}
                        className="flex min-h-11 min-w-11 items-center justify-center border border-ink bg-white hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2"
                        onClick={() => setExpandedPlanId(expanded ? null : plan.id)}
                      >
                        <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
                          <path strokeLinecap="square" strokeLinejoin="miter" d={expanded ? 'm6 9 6 6 6-6' : 'm9 18 6-6-6-6'} />
                        </svg>
                      </button>
                      <span id={tooltipId} role="tooltip" className="pointer-events-none invisible absolute left-0 top-full z-10 mt-1 whitespace-nowrap border border-ink bg-ink px-2 py-1 text-xs font-semibold text-white opacity-0 group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100 md:left-1/2 md:-translate-x-1/2">
                        {label}
                      </span>
                    </div>
                  </td>
                </tr>
                <tr hidden={!expanded} className={expanded ? 'block border-b border-ink/20 md:table-row' : 'hidden'}>
                  <td colSpan={5} className="block px-4 pb-5 md:px-5">
                    <section id={detailsId} aria-label={`Chi tiết ${plan.title}`} className="border-l-2 border-teal pl-4">
                      <h2 className="text-base font-bold">Mục tiêu</h2>
                      <p className="mt-1 break-words">{plan.goal}</p>
                      <h3 className="mt-5 font-bold">Nội dung học</h3>
                      {plan.tasks.length > 0 ? <ul className="mt-2 divide-y divide-ink/20 border-y border-ink/20">
                        {plan.tasks.map((task) => <li key={task.id} className="grid gap-1 py-3 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-center sm:gap-5">
                          <div className="min-w-0">
                            <h4 className="font-semibold">{task.title}</h4>
                            <p className="text-sm text-ink/70">{task.topic.name}</p>
                          </div>
                          <p className="text-sm tabular-nums">{task.expectedMinutes} phút</p>
                          <p className="text-sm font-semibold">{taskStatusLabel[task.status] ?? task.status}</p>
                        </li>)}
                      </ul> : <p className="mt-2 text-sm">Kế hoạch chưa có nội dung học.</p>}
                      {plan.status === 'ARCHIVED' ? <button type="button" disabled className="mt-5 min-h-11 border border-ink bg-accent px-4 py-2 font-semibold disabled:cursor-not-allowed disabled:opacity-60">
                        Điều chỉnh kế hoạch bằng AI
                      </button> : <Link href="/sinh-vien/ke-hoach-hoc-tap/dieu-chinh" className="mt-5 inline-flex min-h-11 items-center border border-ink bg-accent px-4 py-2 font-semibold hover:bg-teal hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2">
                        Điều chỉnh kế hoạch bằng AI
                      </Link>}
                    </section>
                  </td>
                </tr>
              </Fragment>;
            })}
          </tbody>
        </table>
      </div>}
    </section>
  </div>;
}
