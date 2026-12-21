'use client';

import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { components } from '@dacn/contracts';
import { apiRequest } from '../auth/api';
import { errorText, practiceButton, practiceInput } from '../practice/practice-ui';

export type PracticeResource = components['schemas']['PracticeResourceDto'];
type Resources = components['schemas']['PracticeResourcesDto'];
type Detail = components['schemas']['PracticeResourceDetailDto'];

export function PracticeLessonPicker({
  classId,
  topicId,
  selectedId,
  onSelect,
}: Readonly<{
  classId: string;
  topicId: string;
  selectedId: string | null;
  onSelect: (lesson: PracticeResource | null) => void;
}>) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('');
  const [page, setPage] = useState(1);
  const [preview, setPreview] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const base = `/teacher/classes/${classId}/practice-resources`;
  const query = useQuery({
    queryKey: ['teacher', 'practice-resources', classId, topicId, q, filter, page],
    queryFn: () =>
      apiRequest<Resources>(
        `${base}?${new URLSearchParams({ topicId, q, page: String(page), limit: '10', ...(filter ? { hasQuiz: filter } : {}) })}`,
      ),
    enabled: open && Boolean(topicId),
    retry: false,
  });
  const detail = useQuery({
    queryKey: ['teacher', 'practice-resource', classId, preview || selectedId],
    queryFn: () => apiRequest<Detail>(`${base}/lessons/${preview || selectedId}`),
    enabled: Boolean(preview || selectedId),
    retry: false,
  });
  useEffect(() => {
    if (open) dialog.current?.showModal();
    else dialog.current?.close();
  }, [open]);
  function choose(lesson: PracticeResource) {
    onSelect(lesson);
    setOpen(false);
    setPreview('');
  }
  return (
    <section className="space-y-3 border border-ink/30 p-4">
      <h3 className="font-bold">Bài học có sẵn</h3>
      {selectedId && (
        <p>
          {detail.data?.id === selectedId ? detail.data.title : 'Đã chọn bài học'} ·{' '}
          {detail.data?.expectedMinutes ?? '—'} phút
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={practiceButton}
          disabled={!topicId}
          onClick={() => {
            setOpen(true);
            setPreview('');
          }}
        >
          {selectedId ? 'Đổi bài học' : 'Chọn bài học'}
        </button>
        {selectedId && (
          <>
            <button
              type="button"
              className={practiceButton}
              onClick={() => {
                setPreview(selectedId);
                setOpen(true);
              }}
            >
              Xem nội dung
            </button>
            <button type="button" className={practiceButton} onClick={() => onSelect(null)}>
              Bỏ chọn
            </button>
          </>
        )}
      </div>
      <dialog
        ref={dialog}
        onCancel={() => setOpen(false)}
        onClose={() => setOpen(false)}
        className="m-auto max-h-[90dvh] w-[min(52rem,95vw)] overflow-y-auto border border-ink bg-canvas p-5 text-ink backdrop:bg-ink/40"
      >
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-xl font-bold">Chọn bài học</h2>
          <button type="button" className={practiceButton} onClick={() => setOpen(false)}>
            Đóng
          </button>
        </div>
        {preview ? (
          <div className="mt-4 space-y-4">
            <button type="button" className={practiceButton} onClick={() => setPreview('')}>
              Quay lại danh sách
            </button>
            {detail.isPending && <p role="status">Đang tải nội dung…</p>}
            {detail.isError && <p role="alert">{errorText(detail.error)}</p>}
            {detail.data && (
              <>
                <h3 className="text-lg font-bold">{detail.data.title}</h3>
                <p>{detail.data.description}</p>
                <section>
                  <h4 className="font-bold">Lý thuyết</h4>
                  <p className="whitespace-pre-wrap break-words">{detail.data.theoryContent}</p>
                </section>
                <section>
                  <h4 className="font-bold">Ví dụ</h4>
                  <p className="whitespace-pre-wrap break-words">{detail.data.exampleContent}</p>
                </section>
                {detail.data.practiceGuide && (
                  <section>
                    <h4 className="font-bold">Hướng dẫn thực hành</h4>
                    <p className="whitespace-pre-wrap break-words">{detail.data.practiceGuide}</p>
                  </section>
                )}
                <p>
                  {detail.data.quiz
                    ? `${detail.data.quiz.title} · ${detail.data.quiz.questionCount} câu`
                    : 'Bài học chưa có quiz'}
                </p>
                <button
                  type="button"
                  className={`${practiceButton} bg-accent`}
                  onClick={() => choose(detail.data!)}
                >
                  Chọn bài này
                </button>
              </>
            )}
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <label className="block">
              Tìm tên hoặc mô tả bài học
              <input
                autoFocus
                className={practiceInput}
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setPage(1);
                }}
              />
            </label>
            <label className="block">
              Quiz
              <select
                className={practiceInput}
                value={filter}
                onChange={(e) => {
                  setFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">Tất cả</option>
                <option value="true">Có quiz</option>
                <option value="false">Chưa có quiz</option>
              </select>
            </label>
            {query.isPending && <p role="status">Đang tìm bài học…</p>}
            {query.isError && (
              <div role="alert">
                {errorText(query.error)}{' '}
                <button
                  type="button"
                  className={practiceButton}
                  onClick={() => void query.refetch()}
                >
                  Thử lại
                </button>
              </div>
            )}
            {query.data?.items.length === 0 && (
              <p>
                Chưa tìm thấy bài học phù hợp. Bạn có thể đổi từ khóa, bộ lọc hoặc dùng hướng dẫn và
                PDF.
              </p>
            )}
            {query.data?.items.map((lesson) => (
              <article key={lesson.id} className="space-y-2 border border-ink bg-white p-4">
                <h3 className="font-bold">{lesson.title}</h3>
                <p>
                  {lesson.topic.course.name} · {lesson.topic.name}
                </p>
                <p>{lesson.description}</p>
                <p>
                  {lesson.expectedMinutes ?? '—'} phút ·{' '}
                  {lesson.quiz ? `Quiz ${lesson.quiz.questionCount} câu` : 'Chưa có quiz'}
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    className={practiceButton}
                    onClick={() => setPreview(lesson.id)}
                  >
                    Xem nội dung
                  </button>
                  <button type="button" className={practiceButton} onClick={() => choose(lesson)}>
                    Chọn bài này
                  </button>
                </div>
              </article>
            ))}
            <div className="flex items-center gap-3">
              <button
                type="button"
                className={practiceButton}
                disabled={page <= 1}
                onClick={() => setPage(page - 1)}
              >
                Trang trước
              </button>
              <span>Trang {page}</span>
              <button
                type="button"
                className={practiceButton}
                disabled={!query.data || page >= query.data.meta.totalPages}
                onClick={() => setPage(page + 1)}
              >
                Trang sau
              </button>
            </div>
          </div>
        )}
      </dialog>
    </section>
  );
}
