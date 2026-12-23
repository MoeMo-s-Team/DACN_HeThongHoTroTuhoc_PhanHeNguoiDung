'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { components } from '@dacn/contracts';
import { apiRequest } from '../../auth/api';
import { errorText, practiceButton } from '../../practice/practice-ui';

type PracticeList = components['schemas']['PracticeStudentListDto'];

export function StudentPracticePanel() {
  const [page, setPage] = useState(1);
  const query = useQuery({
    queryKey: ['student', 'practice-list', page],
    queryFn: () =>
      apiRequest<PracticeList>(`/student/practice-recommendations?page=${page}&limit=5`),
    retry: false,
  });
  return (
    <section className="mt-6 space-y-4" aria-labelledby="teacher-practice-heading">
      <h2 id="teacher-practice-heading" className="text-xl font-bold">
        Đề xuất từ giáo viên
      </h2>
      <>
          {query.isPending && <p role="status">Đang tải đề xuất…</p>}
          {query.isError && (
            <div role="alert">
              {errorText(query.error)}{' '}
              <button type="button" className={practiceButton} onClick={() => void query.refetch()}>
                Thử lại
              </button>
            </div>
          )}
          {query.data?.items?.length === 0 && <p>Chưa có đề xuất luyện tập từ giáo viên.</p>}
          {query.data?.items?.map((row) => (
            <article key={row.id} className="space-y-2 border border-ink bg-white p-4">
              <h3 className="font-bold">{row.title}</h3>
              <p>
                {row.teacher.fullName} · {row.topic.name}
              </p>
              <p>
                {row.expectedMinutes} phút · Ngày mục tiêu {row.targetDate}
              </p>
              <p>{row.completedAt ? 'Đã tự xác nhận hoàn thành' : 'Chưa tự xác nhận'}</p>
              <Link className={`${practiceButton} inline-flex items-center`} href={`/sinh-vien/de-xuat-luyen-tap/${row.id}`}>
                Xem đề xuất và luyện tập
              </Link>
            </article>
          ))}
          {query.data?.meta && query.data.meta.totalPages > 1 && (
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
                disabled={page >= query.data.meta.totalPages}
                onClick={() => setPage(page + 1)}
              >
                Trang sau
              </button>
            </div>
          )}
      </>
    </section>
  );
}
