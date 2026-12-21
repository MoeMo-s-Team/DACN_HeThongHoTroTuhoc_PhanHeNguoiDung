'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { ApiError, apiRequest } from '../../auth/api';
import { StudentNavigation } from '../student-navigation';
import { taskStatusLabel } from '../student-labels';

type CurrentPlanResponse = {
  plan: { id: string; title: string; goal: string; availableMinutesPerWeek: number; startDate: string; endDate: string; status: string } | null;
  tasks: Array<{ id: string; topic: { id: string; name: string }; title: string; goal: string; expectedMinutes: number; dueDate: string; priority: string; status: string; completedAt: string | null }>;
};

function errorText(error: unknown) {
  return error instanceof ApiError ? error.message : 'Không thể xử lý yêu cầu. Kiểm tra kết nối rồi thử lại.';
}

export function StudyPlanHandoff() {
  const current = useQuery({
    queryKey: ['student', 'study-plan-current'],
    queryFn: () => apiRequest<CurrentPlanResponse>('/student/study-plans/current'),
  });

  return <div className="grid w-full gap-8 px-5 py-8 sm:px-6 lg:grid-cols-[15rem_minmax(0,1fr)] lg:px-6">
    <StudentNavigation currentPath="/sinh-vien/ke-hoach-hoc-tap" />
    <section aria-labelledby="study-plan-title" className="min-w-0">
      <header className="border-b border-ink pb-6">
        <p className="text-sm font-bold uppercase tracking-widest text-teal">Student · Học tập</p>
        <h1 id="study-plan-title" className="mt-2 text-3xl font-bold sm:text-4xl">Kế hoạch học tập</h1>
      </header>

      {current.isPending && <p role="status" className="mt-6 border border-ink bg-white p-5">Đang tải kế hoạch học tập…</p>}
      {current.isError && <div role="alert" className="mt-6 border border-ink bg-white p-5">
        <p>{errorText(current.error)}</p>
        <button type="button" className="mt-3 min-h-11 border border-ink px-4 py-2" onClick={() => void current.refetch()}>Thử lại</button>
      </div>}

      {current.data?.plan && <section aria-labelledby="current-plan-title" className="mt-6 border border-ink bg-white p-5">
        <h2 id="current-plan-title" className="text-xl font-bold">{current.data.plan.title}</h2>
        <p className="mt-2">{current.data.plan.goal}</p>
        <p className="mt-1 text-sm">{current.data.plan.availableMinutesPerWeek} phút / tuần · Hạn {new Date(current.data.plan.endDate).toLocaleDateString('vi-VN')}</p>
        <ul className="mt-4 space-y-3">
          {current.data.tasks.map((task) => <li key={task.id} className="border-t border-ink/30 pt-3">
            <h3 className="font-semibold">{task.title}</h3><p className="text-sm">{task.topic.name} · {task.expectedMinutes} phút · {taskStatusLabel[task.status]}</p>
          </li>)}
        </ul>
        <Link href="/sinh-vien/ke-hoach-hoc-tap/dieu-chinh" className="mt-5 inline-flex min-h-11 items-center border border-ink bg-accent px-4 py-2 font-semibold hover:bg-teal hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2">
          Điều chỉnh kế hoạch bằng AI
        </Link>
      </section>}
    </section>
  </div>;
}
