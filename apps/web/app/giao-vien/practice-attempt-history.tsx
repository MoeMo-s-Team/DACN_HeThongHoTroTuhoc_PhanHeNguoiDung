'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { components } from '@dacn/contracts';
import { apiRequest } from '../auth/api';
import { errorText, practiceButton } from '../practice/practice-ui';
import { localDateTime } from './teacher-ui';

type History = components['schemas']['PracticeTeacherAttemptListDto'];

export function PracticeAttemptHistory({
  classId,
  recommendationId,
  lessonQuiz,
  onRefresh,
}: Readonly<{
  classId: string;
  recommendationId: string;
  lessonQuiz: boolean;
  onRefresh: () => Promise<void>;
}>) {
  const [page, setPage] = useState(1);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const query = useQuery({
    queryKey: ['teacher', 'practice-history', classId, recommendationId, page],
    queryFn: () => apiRequest<History>(
      `/teacher/classes/${classId}/practice-recommendations/${recommendationId}/quiz-attempts?page=${page}&limit=5`,
    ),
    retry: false,
  });
  async function refresh() {
    setRefreshing(true);
    setError('');
    try {
      await Promise.all([query.refetch({ throwOnError: true }), onRefresh()]);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setRefreshing(false);
    }
  }
  return (
    <section aria-label="Lịch sử làm quiz" className="space-y-3 border border-ink/30 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-bold">Lịch sử làm quiz</h3>
        <button type="button" className={practiceButton} disabled={refreshing || query.isFetching} onClick={() => void refresh()}>
          {refreshing ? 'Đang cập nhật…' : 'Cập nhật lịch sử'}
        </button>
      </div>
      <p className="text-sm text-ink/70">Các lần nộp được giữ riêng, hiển thị mới nhất trước.</p>
      {lessonQuiz && (
        <p className="text-sm text-ink/70">
          Lịch sử quiz bài học của sinh viên từ lúc gửi đề xuất. Một lần làm có thể xuất hiện ở nhiều đề xuất dùng cùng quiz.
        </p>
      )}
      {query.isPending && <p role="status">Đang tải lịch sử làm quiz…</p>}
      {(query.isError || error) && (
        <div role="alert">
          {error || errorText(query.error)}{' '}
          <button type="button" className={practiceButton} disabled={refreshing} onClick={() => void refresh()}>Thử lại</button>
        </div>
      )}
      {query.data && (
        <>
          <p className="text-sm">Đã lưu {query.data.meta.total} lần làm.</p>
          {query.data.items.length === 0 ? (
            <p>{query.data.meta.total === 0 ? 'Chưa có lần làm quiz nào.' : 'Trang này không có lần làm quiz.'}</p>
          ) : (
            <ul className="space-y-3">
              {query.data.items.map((attempt) => (
                <li key={attempt.id} className="grid gap-2 border-t border-ink/20 pt-3 sm:grid-cols-[1fr_auto]">
                  <div className="min-w-0">
                    <p className="font-semibold">Lần {attempt.attemptNumber}</p>
                    <p className="text-sm text-ink/70">Nộp lúc {localDateTime(attempt.submittedAt)}</p>
                  </div>
                  <div className="sm:text-right">
                    <p className="font-bold tabular-nums">{attempt.score}/100</p>
                    <p className="text-sm">{attempt.correctAnswers}/{attempt.totalQuestions} câu đúng</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {query.data.meta.totalPages > 1 && (
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" className={practiceButton} disabled={page <= 1 || query.isFetching || refreshing} onClick={() => setPage(page - 1)}>Trang trước</button>
              <span>Trang {page}/{query.data.meta.totalPages}</span>
              <button type="button" className={practiceButton} disabled={page >= query.data.meta.totalPages || query.isFetching || refreshing} onClick={() => setPage(page + 1)}>Trang sau</button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
