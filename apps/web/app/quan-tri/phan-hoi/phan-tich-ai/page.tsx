import { Suspense } from 'react';
import { AdminShell } from '../../admin-shell';
import { AdminSkeleton } from '../../admin-ui';
import { AdminFeedbackAnalysis } from './admin-feedback-analysis';

export default function FeedbackAnalysisPage() {
  return <AdminShell currentPath="/quan-tri/phan-hoi/phan-tich-ai"><Suspense fallback={<AdminSkeleton label="Đang tải bộ lọc…" />}><AdminFeedbackAnalysis /></Suspense></AdminShell>;
}
