'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { components } from '@dacn/contracts';
import { apiRequest } from '../../../../auth/api';
import {
  AttentionBadge,
  formatPercent,
  formatScore,
  TeacherError,
  TeacherHeading,
  TeacherSkeleton,
  teacherButton,
  teacherInput,
} from '../../../teacher-ui';
import { ClassNavigation } from '../../../class-navigation';
import { parseStudentListControls, selectStudents, updateStudentListParams, type StudentListControls } from '../../../student-list-controls';

type StudentsData = components['schemas']['ClassStudentsResponseDto'];

export function ClassStudents({ classId }: Readonly<{ classId: string }>) {
  const pathname = usePathname();
  const params = useSearchParams();
  const search = params.toString();
  const [controls, setControls] = useState(() => parseStudentListControls(new URLSearchParams(search)));

  useEffect(() => {
    // Read the latest location: a router render may lag behind rapid local edits.
    setControls(parseStudentListControls(new URLSearchParams(window.location.search)));
  }, [search]);
  const query = useQuery({
    queryKey: ['teacher', 'class', classId, 'students'],
    queryFn: () => apiRequest<StudentsData>(`/teacher/classes/${classId}/students`),
    retry: false,
  });

  const data = query.data;
  const visibleStudents = selectStudents(data?.items ?? [], controls);

  function changeControls(next: Partial<StudentListControls>) {
    const updated = updateStudentListParams(new URLSearchParams(window.location.search), next);
    setControls(parseStudentListControls(updated));
    const query = updated.toString();
    window.history.replaceState(null, '', `${pathname}${query ? `?${query}` : ''}${window.location.hash}`);
  }

  return (
    <>
      <TeacherHeading
        breadcrumbs={
          <Link href="/giao-vien/lop-hoc" className="hover:underline">
            ← Danh sách lớp học
          </Link>
        }
        title={data ? `Danh sách sinh viên: ${data.class.name}` : 'Danh sách sinh viên'}
        description="Xem toàn bộ sinh viên trong lớp, theo dõi chỉ số học tập và truy cập hồ sơ chi tiết."
      />

      <ClassNavigation classId={classId} currentTab="sinh-vien" />

      {query.isPending ? (
        <TeacherSkeleton label="Đang tải danh sách sinh viên…" />
      ) : query.isError ? (
        <TeacherError error={query.error} notFoundMessage="Không tìm thấy lớp học." onRetry={() => void query.refetch()} />
      ) : data ? (
        <div className="mt-8 space-y-6">
          <section aria-label="Tìm và lọc sinh viên" className="space-y-4 border border-ink bg-white p-4 sm:p-5">
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label htmlFor="teacher-student-search" className="mb-2 block text-sm font-semibold">Tìm theo tên</label>
                <input id="teacher-student-search" type="search" className={teacherInput} placeholder="Nhập tên sinh viên…" value={controls.query} onChange={(event) => changeControls({ query: event.target.value })} />
              </div>
              <div>
                <label htmlFor="teacher-student-sort" className="mb-2 block text-sm font-semibold">Sắp xếp</label>
                <select id="teacher-student-sort" className={teacherInput} value={controls.sort} onChange={(event) => changeControls({ sort: parseStudentListControls(new URLSearchParams({ sort: event.target.value })).sort })}>
                  <option value="default">Thứ tự mặc định</option>
                  <option value="score-asc">Điểm trung bình: thấp đến cao</option>
                  <option value="score-desc">Điểm trung bình: cao đến thấp</option>
                  <option value="completion-asc">Tỷ lệ hoàn thành: thấp đến cao</option>
                  <option value="completion-desc">Tỷ lệ hoàn thành: cao đến thấp</option>
                </select>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
              <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-medium">
                <input type="checkbox" className="h-4 w-4 accent-ink focus-visible:outline-2 focus-visible:outline-offset-2" checked={controls.attentionOnly} onChange={(event) => changeControls({ attentionOnly: event.target.checked })} />
                Cần chú ý
              </label>
              <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-medium">
                <input type="checkbox" className="h-4 w-4 accent-ink focus-visible:outline-2 focus-visible:outline-offset-2" checked={controls.overdueOnly} onChange={(event) => changeControls({ overdueOnly: event.target.checked })} />
                Có nhiệm vụ quá hạn
              </label>
              <button type="button" className={`${teacherButton} md:ml-auto`} onClick={() => changeControls({ query: '', attentionOnly: false, overdueOnly: false, sort: 'default' })}>Xóa tìm kiếm và bộ lọc</button>
            </div>
          </section>
          <p role="status" aria-live="polite" className="text-sm font-semibold text-ink">
            Hiển thị <span className="font-bold tabular-nums">{visibleStudents.length}</span> / <span className="font-bold tabular-nums">{data.items.length}</span> sinh viên
          </p>

          {data.items.length === 0 ? (
            <div className="border border-ink bg-white p-8 text-center">
              <p className="font-medium text-ink">Lớp học hiện chưa có sinh viên nào.</p>
            </div>
          ) : visibleStudents.length === 0 ? (
            <div className="border border-ink bg-white p-8 text-center">
              <p className="font-medium text-ink">Không có sinh viên phù hợp với tìm kiếm và bộ lọc.</p>
              <p className="mt-2 text-sm text-ink/70">Thử đổi tên tìm kiếm hoặc xóa bộ lọc.</p>
            </div>
          ) : (
            <div className="border border-ink bg-white overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-ink/20 bg-ink/5">
                    <th className="py-3 px-4 font-semibold">Họ và tên</th>
                    <th className="py-3 px-4 font-semibold text-right">Điểm TB</th>
                    <th className="py-3 px-4 font-semibold text-right">Hoàn thành</th>
                    <th className="py-3 px-4 font-semibold text-right">Nhiệm vụ trễ</th>
                    <th className="py-3 px-4 font-semibold text-center">Trạng thái</th>
                    <th className="py-3 px-4 font-semibold text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleStudents.map((item) => (
                    <tr key={item.student.id} className="border-b border-ink/10 hover:bg-ink/[0.02]">
                      <td className="py-3.5 px-4 font-medium text-ink">{item.student.fullName}</td>
                      <td className="py-3.5 px-4 text-right tabular-nums">{formatScore(item.averageScore)}</td>
                      <td className="py-3.5 px-4 text-right tabular-nums">{formatPercent(item.completionRate)}</td>
                      <td className="py-3.5 px-4 text-right tabular-nums">
                        {item.overdueTaskCount > 0 ? (
                          <span className="font-bold text-red-700">{item.overdueTaskCount}</span>
                        ) : (
                          <span className="text-ink/60">0</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <AttentionBadge needsAttention={item.needsAttention} />
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <Link
                          href={`/giao-vien/lop-hoc/${classId}/sinh-vien/${item.student.id}`}
                          className={`${teacherButton} py-1 px-3 text-xs bg-accent`}
                        >
                          Xem chi tiết
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : null}
    </>
  );
}
