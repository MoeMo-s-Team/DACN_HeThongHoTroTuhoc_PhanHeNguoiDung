'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import type { components } from '@dacn/contracts';
import { apiRequest } from '../../auth/api';
import { StudentNavigation } from '../student-navigation';
import { assessmentClassificationLabel } from '../student-labels';

type History = components['schemas']['StudentQuizAttemptHistoryResponseDto'];
type Filters = { lessonId: string; from: string; to: string; classification: string };
const emptyFilters: Filters = { lessonId: '', from: '', to: '', classification: '' };

function historyPath(filters: Filters) {
  const params = new URLSearchParams();
  if (filters.lessonId) params.set('lessonId', filters.lessonId);
  if (filters.from) params.set('submittedFrom', new Date(`${filters.from}T00:00:00`).toISOString());
  if (filters.to) params.set('submittedTo', new Date(`${filters.to}T23:59:59.999`).toISOString());
  if (filters.classification) params.set('classification', filters.classification);
  const query = params.toString();
  return '/student/quiz-attempts' + (query ? `?${query}` : '');
}

export function StudentQuizHistory() {
  const [filters, setFilters] = useState(emptyFilters);
  const [applied, setApplied] = useState(emptyFilters);
  const [rangeError, setRangeError] = useState('');
  const query = useQuery({
    queryKey: ['student', 'quiz-attempts', applied],
    queryFn: () => apiRequest<History>(historyPath(applied)),
    retry: false,
  });
  const hasFilters = Object.values(applied).some(Boolean);

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (filters.from && filters.to && filters.from > filters.to) {
      setRangeError('Ngày bắt đầu không được sau ngày kết thúc.');
      return;
    }
    setRangeError('');
    setApplied(filters);
  }

  function clearFilters() {
    setFilters(emptyFilters);
    setApplied(emptyFilters);
    setRangeError('');
  }

  return <div className="grid w-full gap-8 px-5 py-8 sm:px-6 lg:grid-cols-[15rem_minmax(0,1fr)] lg:px-6">
    <StudentNavigation currentPath="/sinh-vien/lich-su-quiz" />
    <section aria-labelledby="quiz-history-title" className="min-w-0">
      <header className="border-b border-ink pb-6">
        <p className="text-sm font-bold uppercase tracking-widest text-teal">Student · Học tập</p>
        <h1 id="quiz-history-title" className="mt-2 text-3xl font-bold sm:text-4xl">Lịch sử Quiz</h1>
        <p className="mt-3 max-w-2xl">Các lượt làm Quiz của bạn, mới nhất trước.</p>
      </header>

      <form onSubmit={applyFilters} className="mt-6 grid gap-4 border border-ink bg-white p-4 sm:grid-cols-2 xl:grid-cols-4">
        <label className="grid min-w-0 gap-1 text-sm font-semibold" htmlFor="quiz-history-lesson">
          Bài học
          <select id="quiz-history-lesson" value={filters.lessonId} onChange={(event) => setFilters({ ...filters, lessonId: event.target.value })} className="min-h-11 min-w-0 border border-ink bg-canvas px-3 font-normal focus-visible:outline-2 focus-visible:outline-offset-2">
            <option value="">Tất cả bài học</option>
            {query.data?.lessons.map((lesson) => <option key={lesson.id} value={lesson.id}>{lesson.title}</option>)}
          </select>
        </label>
        <label className="grid min-w-0 gap-1 text-sm font-semibold" htmlFor="quiz-history-from">
          Từ ngày
          <input id="quiz-history-from" type="date" value={filters.from} onChange={(event) => setFilters({ ...filters, from: event.target.value })} className="min-h-11 min-w-0 border border-ink bg-canvas px-3 font-normal focus-visible:outline-2 focus-visible:outline-offset-2" />
        </label>
        <label className="grid min-w-0 gap-1 text-sm font-semibold" htmlFor="quiz-history-to">
          Đến ngày
          <input id="quiz-history-to" type="date" value={filters.to} onChange={(event) => setFilters({ ...filters, to: event.target.value })} className="min-h-11 min-w-0 border border-ink bg-canvas px-3 font-normal focus-visible:outline-2 focus-visible:outline-offset-2" />
        </label>
        <label className="grid min-w-0 gap-1 text-sm font-semibold" htmlFor="quiz-history-classification">
          Mức kết quả
          <select id="quiz-history-classification" value={filters.classification} onChange={(event) => setFilters({ ...filters, classification: event.target.value })} className="min-h-11 min-w-0 border border-ink bg-canvas px-3 font-normal focus-visible:outline-2 focus-visible:outline-offset-2">
            <option value="">Tất cả mức</option>
            {Object.entries(assessmentClassificationLabel).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        {rangeError && <p role="alert" className="sm:col-span-2 xl:col-span-4">{rangeError}</p>}
        <div className="flex flex-wrap gap-3 sm:col-span-2 xl:col-span-4">
          <button type="submit" className="min-h-11 border border-ink bg-accent px-4 py-2 font-semibold hover:bg-teal hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2">Áp dụng bộ lọc</button>
          <button type="button" onClick={clearFilters} className="min-h-11 border border-ink px-4 py-2 font-semibold hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2">Xóa bộ lọc</button>
        </div>
      </form>

      {query.isPending && <p role="status" className="mt-6 border border-ink bg-white p-5">Đang tải lịch sử Quiz…</p>}
      {query.isError && <div role="alert" className="mt-6 border border-ink bg-white p-5">
        <p>Không thể tải lịch sử Quiz.</p>
        <button type="button" onClick={() => void query.refetch()} className="mt-3 min-h-11 border border-ink bg-accent px-4 py-2 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2">Thử lại</button>
      </div>}
      {query.data && (query.data.items.length ? <ul className="mt-6 grid gap-3">
        {query.data.items.map((attempt) => <li key={attempt.id} className="min-w-0 border border-ink bg-white p-4 sm:p-5">
          <div className="grid min-w-0 gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
            <div className="min-w-0">
              <h2 className="break-words text-lg font-bold">{attempt.lessonTitle}</h2>
              <p className="mt-1 text-sm">Lần {attempt.attemptNumber} · {new Date(attempt.submittedAt).toLocaleString('vi-VN')}</p>
              <p className="mt-2 font-semibold">Điểm {attempt.score}% · {assessmentClassificationLabel[attempt.classification]}</p>
            </div>
            <Link href={`/sinh-vien/bai-hoc/${attempt.lessonId}/ket-qua/${attempt.id}`} className="inline-flex min-h-11 w-fit items-center border border-ink px-4 py-2 font-semibold hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2">Xem kết quả</Link>
          </div>
        </li>)}
      </ul> : <p className="mt-6 border-t border-ink pt-5">{hasFilters ? 'Không có lượt làm Quiz phù hợp với bộ lọc.' : 'Chưa có lượt làm Quiz.'}</p>)}
    </section>
  </div>;
}
