'use client';

import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { components } from '@dacn/contracts';
import { ApiError, apiRequest } from '../../../../auth/api';
import { ClassNavigation } from '../../../class-navigation';
import { resolveAnalysisStudent } from '../../../analysis-student-reference';
import { PracticeForm, type AiPracticeSource } from '../../../practice-form';
import { formatPercent, formatScore, teacherButton, TeacherError, TeacherHeading, TeacherSkeleton } from '../../../teacher-ui';

type Dashboard = components['schemas']['ClassDashboardResponseDto'];
type Analysis = components['schemas']['TeacherAnalysisResponseDto'];
type SavedReport = components['schemas']['SaveTeacherReportResponseDto'];
type StudentsData = components['schemas']['ClassStudentsResponseDto'];

function analysisErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    switch (error.code) {
      case 'INSUFFICIENT_DATA': return 'Chưa đủ dữ liệu để phân tích lớp.';
      case 'AI_INPUT_TOO_LARGE': return 'Dữ liệu lớp vượt giới hạn xử lý của AI.';
      case 'AI_TIMEOUT': return 'AI chưa phản hồi kịp thời. Vui lòng thử lại.';
      case 'AI_EMPTY_RESPONSE':
      case 'AI_INVALID_STRUCTURE':
      case 'AI_INCOMPLETE_DATA': return 'Kết quả phân tích chưa hợp lệ. Vui lòng thử lại.';
      case 'FORBIDDEN_RESOURCE': return 'Bạn không có quyền phân tích lớp này.';
      case 'RESOURCE_NOT_FOUND': return 'Không tìm thấy lớp học.';
    }
  }
  return 'AI tạm thời chưa thể phân tích lớp. Vui lòng thử lại sau.';
}

function ResultList({ title, items }: Readonly<{ title: string; items: ReactNode[] }>) {
  return (
    <section className="min-w-0 border border-teal/40 bg-white p-4 sm:p-5">
      <h3 className="font-bold">{title}</h3>
      {items.length > 0 ? (
        <ul className="mt-2 list-disc space-y-1 pl-5">{items.map((item, index) => <li key={index}>{item}</li>)}</ul>
      ) : <p className="mt-2 text-sm text-ink/70">Không có mục nào.</p>}
    </section>
  );
}

export function ClassAnalysis({ classId }: Readonly<{ classId: string }>) {
  const path = `/teacher/classes/${classId}`;
  const historyPath = `/giao-vien/lop-hoc/${classId}/lich-su-phan-tich`;
  const client = useQueryClient();
  const [expiredRef, setExpiredRef] = useState<string>();
  const [practiceSource, setPracticeSource] = useState<AiPracticeSource>();
  const [practiceGeneration, setPracticeGeneration] = useState(0);
  const [practiceNotice, setPracticeNotice] = useState('');
  const dashboard = useQuery({
    queryKey: ['teacher', 'class', classId, 'dashboard'],
    queryFn: () => apiRequest<Dashboard>(`${path}/dashboard`),
    retry: false,
  });
  const analyze = useMutation({
    mutationFn: () => apiRequest<Analysis>(`${path}/analysis`, { method: 'POST' }),
  });
  const save = useMutation({
    mutationFn: (analysisRef: string) => apiRequest<SavedReport>(`${path}/analysis-reports`, {
      method: 'POST', body: JSON.stringify({ analysisRef }),
    }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['teacher', 'class', classId, 'history'] }),
  });
  const analysis = analyze.data;
  const data = dashboard.data;
  const hasStudentReferences = Boolean(analysis && (analysis.result.progressIssues.length > 0
    || analysis.result.attentionGroups.some(({ studentIds }) => studentIds.length > 0)));
  const students = useQuery({
    queryKey: ['teacher', 'class', classId, 'students'],
    queryFn: () => apiRequest<StudentsData>(`${path}/students`),
    enabled: hasStudentReferences,
    retry: false,
  });
  const expiredByServer = save.error instanceof ApiError && save.error.code === 'CONTEXT_INVALID_OR_EXPIRED';
  const expired = expiredByServer || (analysis !== undefined && analysis.analysisRef === expiredRef);
  const active = analyze.isPending || save.isPending;

  useEffect(() => {
    if (!analysis || save.isSuccess) return;
    const remaining = Math.max(0, Date.parse(analysis.expiresAt) - Date.now());
    const timer = window.setTimeout(() => setExpiredRef(analysis.analysisRef), Math.min(remaining, 2_147_483_647));
    return () => window.clearTimeout(timer);
  }, [analysis, save.isSuccess]);

  function saveReport() {
    if (!analysis || active || expired || save.isSuccess) return;
    if (Date.parse(analysis.expiresAt) <= Date.now()) {
      setExpiredRef(analysis.analysisRef);
      return;
    }
    save.mutate(analysis.analysisRef);
  }

  function studentReference(studentId: string): ReactNode {
    const reference = resolveAnalysisStudent(classId, studentId, students.isSuccess ? students.data : undefined);
    return reference ? (
      <Link href={reference.href} className="font-semibold text-teal underline underline-offset-4 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2">
        {reference.fullName}
      </Link>
    ) : (
      <span>
        <strong>{data ? studentName(data, studentId) : studentId}</strong>
        <span className="text-sm text-ink/70"> · Chưa có liên kết chi tiết</span>
      </span>
    );
  }

  return (
    <>
      <TeacherHeading
        title="Phân tích lớp bằng AI"
        description={data?.class.name}
        breadcrumbs={<Link href="/giao-vien/lop-hoc" className="hover:underline">← Danh sách lớp học</Link>}
      />
      <ClassNavigation classId={classId} currentTab="phan-tich-ai" />
      {dashboard.isPending ? <TeacherSkeleton label="Đang tải dữ liệu lớp…" /> : null}
      {dashboard.isError ? <TeacherError error={dashboard.error} notFoundMessage="Không tìm thấy lớp học." onRetry={() => void dashboard.refetch()} /> : null}
      {data && !dashboard.isError ? (
        <div className="mt-8 space-y-6">
          <section aria-labelledby="teacher-analysis-context" className="border border-ink bg-white p-5">
            <h2 id="teacher-analysis-context" className="text-lg font-bold">Dữ liệu hệ thống</h2>
            <dl className="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
              <div><dt>Sĩ số lớp</dt><dd className="font-bold">{data.studentCount}</dd></div>
              <div><dt>Điểm trung bình</dt><dd className="font-bold">{formatScore(data.classAverageScore)}</dd></div>
              <div><dt>Tỷ lệ hoàn thành</dt><dd className="font-bold">{formatPercent(data.classCompletionRate)}</dd></div>
              <div><dt>Nhiệm vụ quá hạn</dt><dd className="font-bold">{data.overdueTaskCount}</dd></div>
            </dl>
            <p className="mt-4 text-sm text-ink/80">
              {data.topicAverageScores.filter(({ weakTopic }) => weakTopic).length} chủ đề yếu · {data.needsAttentionStudents.length} sinh viên cần chú ý · {data.progressWarnings.length} cảnh báo tiến độ
            </p>
          </section>
          <button type="button" className={`${teacherButton} bg-accent`} disabled={active} onClick={() => {
            save.reset();
            analyze.mutate();
          }}>
            Phân tích lớp bằng AI
          </button>
          {analyze.isPending ? <p role="status">Đang phân tích lớp…</p> : null}
          {analyze.isError ? <p role="alert" className="border-l-4 border-red-700 bg-white p-4">{analysisErrorMessage(analyze.error)}</p> : null}
          {analysis ? (
            <section aria-labelledby="teacher-analysis-result" className="space-y-5 border border-teal bg-white p-4 sm:p-6">
              <h2 id="teacher-analysis-result" className="text-lg font-bold text-teal">Phân tích và đề xuất từ AI</h2>
              <section className="border border-teal/40 bg-teal/5 p-4 sm:p-5">
                <h3 className="font-bold">Tóm tắt</h3>
                <p className="mt-2 whitespace-pre-wrap break-words leading-7">{analysis.result.summary}</p>
              </section>
              {hasStudentReferences && students.isPending ? <p role="status" className="text-sm text-ink/70">Đang tải tên và liên kết sinh viên…</p> : null}
              {hasStudentReferences && students.isError ? (
                <TeacherError error={students.error} notFoundMessage="Không tìm thấy danh sách sinh viên của lớp." message="Không thể tải tên và liên kết sinh viên. Bạn vẫn có thể đọc và lưu báo cáo." onRetry={() => void students.refetch()} />
              ) : null}
              <div className="grid items-start gap-4 xl:grid-cols-2 [&_li]:break-words">
                <ResultList title="Chủ đề yếu" items={analysis.result.weakTopics.map(({ topicName, reason }) => <><strong>{topicName}</strong><p className="mt-1 leading-6">{reason}</p></>)} />
                <ResultList title="Vấn đề tiến độ" items={analysis.result.progressIssues.map(({ studentId, description }) => <>{studentReference(studentId)}<p className="mt-1 leading-6">{description}</p></>)} />
              </div>
              <ResultList title="Nhóm cần chú ý" items={analysis.result.attentionGroups.map(({ title, studentIds, description }) => <>
                <strong>{title}</strong>
                <p className="mt-1 leading-6">{description}</p>
                <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-2">{studentIds.map((id) => <li key={id}>{studentReference(id)}</li>)}</ul>
              </>)} />
              <section aria-labelledby="teacher-analysis-recommendations" className="border border-teal/40 p-4 sm:p-5">
                <h3 id="teacher-analysis-recommendations" className="font-bold">Đề xuất hỗ trợ</h3>
                {analysis.result.recommendations.length > 0 ? (
                  <ul className="mt-3 grid gap-4 lg:grid-cols-2">
                    {analysis.result.recommendations.map(({ title, description }, index) => (
                      <li key={index} className="min-w-0 border border-teal bg-teal/5 p-4">
                        <h4 className="break-words font-bold text-teal">{title}</h4>
                        <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6">{description}</p>
                        <button type="button" className={`${teacherButton} mt-3`} onClick={() => {
                          if (practiceSource && !window.confirm('Mở form cho đề xuất khác? Hãy lưu nội dung đang soạn trước.')) return;
                          setPracticeGeneration((n) => n + 1);
                          setPracticeSource({ analysisRef: analysis.analysisRef, index, title, description, reportId: save.data?.id });
                        }}>Tạo đề xuất luyện tập</button>
                      </li>
                    ))}
                  </ul>
                ) : <p className="mt-2 text-sm text-ink/70">Không có mục nào.</p>}
              </section>
              {save.isSuccess ? (
                <div className="flex flex-wrap items-center gap-4">
                  <p role="status">Đã lưu báo cáo phân tích.</p>
                  <Link className={teacherButton} href={historyPath}>Xem lịch sử</Link>
                </div>
              ) : (
                <div className="space-y-2">
                  <button type="button" className={`${teacherButton} bg-accent`} disabled={active || expired} onClick={saveReport}>Lưu báo cáo</button>
                  {save.isPending ? <p role="status">Đang lưu báo cáo…</p> : null}
                  {expired ? <p role="alert">Kết quả không còn khả dụng. Vui lòng phân tích lại.</p>
                    : save.isError ? <p role="alert">Không thể lưu báo cáo. Vui lòng thử lưu lại.</p> : null}
                </div>
              )}
            </section>
          ) : null}
          {practiceNotice && <p role="status">{practiceNotice}</p>}
          {practiceSource && <PracticeForm key={`${practiceSource.analysisRef}:${practiceSource.index}:${practiceGeneration}`} classId={classId} ai={practiceSource}
            saveAiReport={(ref) => save.mutateAsync(ref)}
            reanalyze={() => { save.reset(); return analyze.mutateAsync(); }} onSaved={() => void client.invalidateQueries({ queryKey: ['teacher', 'practice-list', classId] })}
            onPublished={() => { setPracticeSource(undefined); setPracticeNotice('Đã gửi đề xuất cho sinh viên.'); }}
            onClose={() => setPracticeSource(undefined)} />}
        </div>
      ) : null}
    </>
  );
}

function studentName(data: Dashboard, id: string): string {
  return data.needsAttentionStudents.find(({ studentId }) => studentId === id)?.fullName
    ?? data.progressWarnings.find(({ studentId }) => studentId === id)?.fullName
    ?? id;
}
