'use client';

import { Suspense, use } from 'react';
import { TeacherShell } from '../../../teacher-shell';
import { PracticeAssignments } from './practice-assignments';

export default function PracticePage({
  params,
}: Readonly<{ params: Promise<{ classId: string }> }>) {
  const { classId } = use(params);
  return (
    <TeacherShell currentPath="/giao-vien/lop-hoc">
      <Suspense fallback={<p>Đang tải đề xuất…</p>}>
        <PracticeAssignments classId={classId} />
      </Suspense>
    </TeacherShell>
  );
}
