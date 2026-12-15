'use client';

import { Suspense, use } from 'react';
import { TeacherShell } from '../../../teacher-shell';
import { TeacherSkeleton } from '../../../teacher-ui';
import { ClassStudents } from './class-students';

export default function ClassStudentsPage({
  params,
}: Readonly<{
  params: Promise<{ classId: string }>;
}>) {
  const { classId } = use(params);

  return (
    <TeacherShell currentPath="/giao-vien/lop-hoc">
      <Suspense fallback={<TeacherSkeleton label="Đang tải danh sách sinh viên…" />}>
        <ClassStudents key={classId} classId={classId} />
      </Suspense>
    </TeacherShell>
  );
}
