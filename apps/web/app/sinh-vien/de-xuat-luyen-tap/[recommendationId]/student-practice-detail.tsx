'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { components } from '@dacn/contracts';
import { apiRequest } from '../../../auth/api';
import {
  errorText,
  PracticeDownload,
  practiceButton,
  QuizPlayer,
  StudentPractice,
} from '../../../practice/practice-ui';

type Attempt = components['schemas']['PracticeAttemptDto'];
type Attempts = components['schemas']['PracticeAttemptListDto'];

export function StudentPracticeDetail({ id }: Readonly<{ id: string }>) {
  const client = useQueryClient();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [pastAttempt, setPastAttempt] = useState<Attempt>();
  const [historyPage, setHistoryPage] = useState(1);
  const path = `/student/practice-recommendations/${id}`;
  const query = useQuery({
    queryKey: ['student', 'practice-detail', id],
    queryFn: () => apiRequest<StudentPractice>(path),
    retry: false,
  });
  const history = useQuery({
    queryKey: ['student', 'practice-attempts', id, historyPage],
    queryFn: () => apiRequest<Attempts>(`${path}/quiz-attempts?page=${historyPage}&limit=5`),
    enabled: query.data?.quizMode === 'CUSTOM',
    retry: false,
  });
  const row = query.data;
  return (
    <section className="space-y-4 border border-teal bg-white p-4 sm:p-5">
      {query.isPending && <p role="status">Đang tải đề xuất…</p>}
      {query.isError && (
        <div role="alert">
          {errorText(query.error)}{' '}
          <button type="button" className={practiceButton} onClick={() => void query.refetch()}>
            Thử lại
          </button>
        </div>
      )}
      {row && (
        <>
          <h2 className="text-xl font-bold">{row.title}</h2>
          <p>
            Giáo viên {row.teacher.fullName} · {row.topic.name}
          </p>
          <p className="whitespace-pre-wrap break-words">{row.instructions}</p>
          <p>
            Thời lượng gợi ý {row.expectedMinutes} phút · Ngày mục tiêu {row.targetDate}
          </p>
          {row.lessonId && (
            <Link
              className="inline-flex min-h-11 items-center border border-ink px-4 py-2 font-semibold hover:bg-accent"
              href={`/sinh-vien/bai-hoc/${row.lessonId}`}
            >
              Mở bài học
            </Link>
          )}
          {row.attachment && (
            <PracticeDownload path={`${path}/attachment`} filename={row.attachment.filename} />
          )}
          {row.quizMode === 'LESSON' && row.lessonId && (
            <Link
              className="inline-flex min-h-11 items-center border border-ink bg-accent px-4 py-2 font-semibold"
              href={`/sinh-vien/bai-hoc/${row.lessonId}/quiz`}
            >
              Làm quiz của bài học
            </Link>
          )}
          {row.quizMode === 'CUSTOM' && row.customQuiz && (
            <QuizPlayer
              key={row.id}
              quiz={row.customQuiz}
              grade={async (answers, requestId) => {
                const attempt = await apiRequest<Attempt>(`${path}/quiz-attempts`, {
                  method: 'POST',
                  body: JSON.stringify({ requestId, answers }),
                });
                await client.invalidateQueries({ queryKey: ['student', 'practice-attempts', id] });
                await client.invalidateQueries({ queryKey: ['student', 'practice-list'] });
                return attempt;
              }}
            />
          )}
          {row.quizMode === 'CUSTOM' && (
            <section className="space-y-2 border-t border-ink/30 pt-4">
              <h4 className="font-bold">Các lần làm quiz</h4>
              {history.isPending && <p role="status">Đang tải lịch sử làm bài…</p>}
              {history.isError && <p role="alert">{errorText(history.error)}</p>}
              {history.data?.items.length === 0 && <p>Chưa có lần làm quiz.</p>}
              {history.data?.items.map((attempt) => (
                <button
                  key={attempt.id}
                  type="button"
                  className={`${practiceButton} mr-2`}
                  onClick={async () => {
                    try {
                      setPastAttempt(
                        await apiRequest<Attempt>(`${path}/quiz-attempts/${attempt.id}`),
                      );
                    } catch (e) {
                      setError(errorText(e));
                    }
                  }}
                >
                  {new Date(attempt.submittedAt).toLocaleString('vi-VN')} · {attempt.score}/100
                </button>
              ))}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  className={practiceButton}
                  disabled={historyPage <= 1}
                  onClick={() => setHistoryPage(historyPage - 1)}
                >
                  Lần làm trước
                </button>
                <span>Trang {historyPage}</span>
                <button
                  type="button"
                  className={practiceButton}
                  disabled={!history.data || historyPage >= history.data.meta.totalPages}
                  onClick={() => setHistoryPage(historyPage + 1)}
                >
                  Lần làm sau
                </button>
              </div>
              {pastAttempt && (
                <article className="space-y-3 border border-ink p-3">
                  <h4 className="font-bold">Kết quả đã lưu · {pastAttempt.score}/100</h4>
                  {pastAttempt.review.map((q) => (
                    <div key={q.id}>
                      <p>
                        {q.prompt} · {q.isCorrect ? 'Đúng' : 'Chưa đúng'}
                      </p>
                      <p>
                        Đã chọn {q.selectedOptionIds.join(', ')} · Đáp án{' '}
                        {q.correctOptionIds.join(', ')}
                      </p>
                      <p className="whitespace-pre-wrap">{q.explanation}</p>
                    </div>
                  ))}
                </article>
              )}
            </section>
          )}
          {row.completedAt ? (
            <p role="status">
              Bạn đã tự xác nhận luyện tập lúc {new Date(row.completedAt).toLocaleString('vi-VN')}.
            </p>
          ) : (
            <button
              type="button"
              className={`${practiceButton} bg-accent`}
              disabled={busy}
              onClick={async () => {
                if (!window.confirm('Bạn đã thực hiện nội dung luyện tập của đề xuất này?')) return;
                setBusy(true);
                setError('');
                try {
                  await apiRequest<StudentPractice>(`${path}/complete`, { method: 'POST' });
                  await query.refetch();
                  await client.invalidateQueries({ queryKey: ['student', 'practice-list'] });
                } catch (e) {
                  setError(errorText(e));
                } finally {
                  setBusy(false);
                }
              }}
            >
              {busy ? 'Đang xác nhận…' : 'Xác nhận đã luyện tập'}
            </button>
          )}
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
