'use client';

import { useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { components } from '@dacn/contracts';
import { apiRequest } from '../../../../auth/api';
import {
  errorText,
  practiceButton,
  practiceInput,
  practiceStatus,
  TeacherPractice,
} from '../../../../practice/practice-ui';
import { ClassNavigation } from '../../../class-navigation';
import { PracticeForm } from '../../../practice-form';
import { TeacherHeading } from '../../../teacher-ui';

type List = components['schemas']['PracticeTeacherListDto'];
export function PracticeAssignments({ classId }: Readonly<{ classId: string }>) {
  const search = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const client = useQueryClient();
  const [creating, setCreating] = useState(
    Boolean(search.get('studentId') && search.get('topicId')),
  );
  const [formGeneration, setFormGeneration] = useState(0);
  const [selected, setSelected] = useState<TeacherPractice>();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [followUp, setFollowUp] = useState('');
  const [topicId, setTopicId] = useState('');
  const [page, setPage] = useState(1);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const base = `/teacher/classes/${classId}/practice-recommendations`;
  const resources = useQuery({
    queryKey: ['teacher', 'practice-topics', classId],
    queryFn: () =>
      apiRequest<components['schemas']['PracticeResourcesDto']>(
        `/teacher/classes/${classId}/practice-resources?limit=1`,
      ),
    retry: false,
  });
  const list = useQuery({
    queryKey: ['teacher', 'practice-list', classId, q, status, followUp, topicId, page],
    queryFn: () =>
      apiRequest<List>(
        `${base}?${new URLSearchParams({ q, page: String(page), limit: '10', ...(status ? { status } : {}), ...(followUp ? { followUp } : {}), ...(topicId ? { topicId } : {}) })}`,
      ),
    retry: false,
  });
  function refresh() {
    void client.invalidateQueries({ queryKey: ['teacher', 'practice-list', classId] });
  }
  async function open(id: string) {
    if (
      (creating || selected) &&
      !window.confirm('Mở đề xuất khác? Hãy lưu bản nháp đang soạn trước.')
    )
      return;
    setError('');
    try {
      setSelected(await apiRequest<TeacherPractice>(`${base}/${id}`));
      setCreating(false);
    } catch (e) {
      setError(errorText(e));
    }
  }
  return (
    <>
      <TeacherHeading
        title="Đề xuất luyện tập"
        description={list.data?.items[0]?.topic.course.name}
      />
      <ClassNavigation classId={classId} currentTab="de-xuat-luyen-tap" />
      <div className="mt-6">
        <button
          type="button"
          className={`${practiceButton} bg-accent`}
          onClick={() => {
            if (
              (creating || selected) &&
              !window.confirm('Tạo đề xuất mới? Hãy lưu bản nháp đang soạn trước.')
            )
              return;
            setSelected(undefined);
            setFormGeneration((n) => n + 1);
            setCreating(true);
          }}
        >
          Tạo đề xuất luyện tập
        </button>
      </div>
      {notice && <p role="status" className="mt-4">{notice}</p>}
      {(creating || selected) && (
        <PracticeForm
          key={selected?.id ?? `new-${formGeneration}`}
          classId={classId}
          initial={selected}
          studentId={search.get('studentId') ?? ''}
          topicId={search.get('topicId') ?? ''}
          onSaved={refresh}
          onPublished={() => {
            setCreating(false);
            setSelected(undefined);
            setNotice('Đã gửi đề xuất cho sinh viên.');
            const params = new URLSearchParams(search.toString());
            params.delete('studentId');
            params.delete('topicId');
            router.replace(`${pathname}${params.size ? `?${params}` : ''}`, { scroll: false });
            router.refresh();
          }}
          onClose={() => {
            setCreating(false);
            setSelected(undefined);
          }}
        />
      )}
      <section className="mt-6 space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <label>
            Tìm sinh viên hoặc tiêu đề
            <input
              className={practiceInput}
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
            />
          </label>
          <label>
            Theo dõi
            <select
              className={practiceInput}
              value={followUp}
              onChange={(e) => {
                setFollowUp(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Tất cả</option>
              <option value="AWAITING_CONFIRMATION">Chưa tự xác nhận</option>
              <option value="CUSTOM_NOT_ATTEMPTED">Quiz tự tạo chưa có lượt làm</option>
              <option value="CONFIRMED">Đã tự xác nhận</option>
            </select>
          </label>
          <label>
            Trạng thái
            <select
              className={practiceInput}
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Tất cả</option>
              {Object.entries(practiceStatus).map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Chủ đề
            <select
              className={practiceInput}
              value={topicId}
              onChange={(e) => {
                setTopicId(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Tất cả</option>
              {resources.data?.topics.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.course.name} · {t.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        {list.data && <p className="text-sm text-ink/70">{list.data.meta.total} kết quả</p>}
        {list.isPending && <p role="status">Đang tải đề xuất…</p>}
        {(list.isError || error) && (
          <div role="alert">
            {error || errorText(list.error)}{' '}
            <button type="button" className={practiceButton} onClick={() => void list.refetch()}>
              Thử lại
            </button>
          </div>
        )}
        {list.data?.items.length === 0 && <p>Chưa có đề xuất phù hợp.</p>}
        {list.data?.items.map((row) => (
          <article key={row.id} className="space-y-2 border border-ink bg-white p-4">
            <h2 className="text-lg font-bold">{row.title || 'Đề xuất đang soạn'}</h2>
            <p>
              {row.student.fullName} · {row.topic.name}
            </p>
            <p>
              {practiceStatus[row.status]} · {row.sourceReportId ? 'Nguồn AI' : 'Giáo viên soạn'} ·{' '}
              {row.expectedMinutes} phút · Mục tiêu {row.targetDate}
            </p>
            <p>
              {row.completedAt
                ? `Đã tự xác nhận lúc ${new Date(row.completedAt).toLocaleString('vi-VN')}`
                : 'Chưa tự xác nhận'}{' '}
              ·{' '}
              {row.quizMode === 'LESSON' ? 'Quiz bài học đã ngừng hỗ trợ trong đề xuất · Điểm luyện tập' : 'Điểm quiz luyện tập'}:{' '}
              {row.latestScore ?? 'N/A'}/100
            </p>
            <button type="button" className={practiceButton} onClick={() => void open(row.id)}>
              Xem chi tiết
            </button>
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
            disabled={!list.data || page >= list.data.meta.totalPages}
            onClick={() => setPage(page + 1)}
          >
            Trang sau
          </button>
        </div>
      </section>
    </>
  );
}
