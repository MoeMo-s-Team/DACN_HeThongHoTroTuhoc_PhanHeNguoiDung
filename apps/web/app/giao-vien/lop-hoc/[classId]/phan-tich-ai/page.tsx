'use client';

import { use } from 'react';
import { TeacherShell } from '../../../teacher-shell';
import { ClassAnalysis } from './class-analysis';

export default function ClassAnalysisPage({ params }: Readonly<{ params: Promise<{ classId: string }> }>) {
  const { classId } = use(params);
  return (
    <TeacherShell currentPath="/giao-vien/lop-hoc">
      <ClassAnalysis key={classId} classId={classId} />
    </TeacherShell>
  );
}
