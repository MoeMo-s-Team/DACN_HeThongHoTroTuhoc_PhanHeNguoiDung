'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import type { components } from '@dacn/contracts';
import { apiRequest } from '../../../../auth/api';
import {
  formatPercent,
  formatScore,
  localDateTime,
  TeacherError,
  TeacherHeading,
  TeacherSkeleton,
  teacherButton,
} from '../../../teacher-ui';
import { ClassNavigation } from '../../../class-navigation';
import { reportStudentLabel, reportStudentNames } from '../../../report-student-labels';
import { PracticeForm, type AiPracticeSource } from '../../../practice-form';

type HistoryListResponse = components['schemas']['TeacherHistoryResponseDto'];
type HistoryDetailResponse = components['schemas']['TeacherHistoryDetailDto'];
type ClassesResponse = components['schemas']['TeacherClassesResponseDto'];

function snapshotNumber(value: unknown) {
  return typeof value === 'number' ? value : null;
}

function snapshotText(value: unknown) {
  return typeof value === 'string' ? value : 'N/A';
}

function snapshotRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function snapshotRows(value: unknown) {
  return Array.isArray(value) ? value.map(snapshotRecord) : [];
}

function validRecommendation(value: unknown): value is { title: string; description: string } {
  const item = snapshotRecord(value);
  return typeof item.title === 'string' && item.title.trim().length > 0
    && typeof item.description === 'string' && item.description.trim().length > 0;
}

function snapshotTopicNames(value: unknown) {
  const names = new Map<string, string>();
  for (const entry of snapshotRows(value)) {
    const topic = snapshotRecord(entry.topic);
    if (typeof topic.id === 'string' && typeof topic.name === 'string') {
      names.set(topic.id, topic.name);
    }
  }
  return names;
}

function ReportDetailDialog({
  classId,
  reportId,
  onClose,
  onCreatePractice,
}: Readonly<{
  classId: string;
  reportId: string;
  onClose: () => void;
  onCreatePractice: (source: AiPracticeSource) => void;
}>) {
  const query = useQuery({
    queryKey: ['teacher', 'class', classId, 'report', reportId],
    queryFn: () => apiRequest<HistoryDetailResponse>(`/teacher/classes/${classId}/analysis-reports/${reportId}`),
    retry: false,
  });

  const report = query.data;
  const analysis = report?.analysisResult as {
    summary?: string;
    weakTopics?: Array<string | { topicId?: string; topicName?: string; reason?: string }>;
    progressIssues?: Array<{ studentId: string; description: string }>;
    attentionGroups?: Array<{ title: string; studentIds: string[]; description: string }>;
    needsAttentionStudents?: string[];
    recommendations?: Array<{ title: string; description: string }>;
  } | undefined;
  const recommendations = Array.isArray(analysis?.recommendations) ? analysis.recommendations : [];
  const topicNames = snapshotTopicNames(report?.inputSnapshot.topicAverageScores);
  const topicScores = snapshotRows(report?.inputSnapshot.topicAverageScores);
  const attentionStudents = snapshotRows(report?.inputSnapshot.needsAttentionStudents);
  const progressWarnings = snapshotRows(report?.inputSnapshot.progressWarnings);
  const studentNames = reportStudentNames(report?.inputSnapshot);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4"
    >
      <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto border border-ink bg-canvas p-6 [overflow-wrap:anywhere] sm:p-8">
        <div className="flex items-center justify-between border-b border-ink/20 pb-4">
          <h2 id="report-dialog-title" className="text-xl font-bold text-ink">
            Chi tiết báo cáo phân tích AI
          </h2>
          <button type="button" className={`${teacherButton} py-1 px-3`} onClick={onClose}>
            Đóng
          </button>
        </div>

        {query.isPending ? (
          <TeacherSkeleton label="Đang tải chi tiết báo cáo…" />
        ) : query.isError ? (
          <TeacherError error={query.error} notFoundMessage="Không tìm thấy báo cáo." onRetry={() => void query.refetch()} />
        ) : report && analysis ? (
          <div className="mt-6 space-y-6">
            <div>
              <span className="text-xs uppercase tracking-wider text-ink/70">Thời điểm tạo báo cáo</span>
              <p className="mt-1 font-semibold text-ink">{localDateTime(report.createdAt)}</p>
              <p className="mt-2 text-sm text-ink/70">Chế độ chỉ đọc</p>
            </div>
            <section className="border border-ink bg-white p-4">
              <h3 className="font-bold">Dữ liệu tại thời điểm phân tích</h3>
              <dl className="mt-2 grid gap-3 text-sm sm:grid-cols-2">
                <div><dt>Số sinh viên</dt><dd>{snapshotNumber(report.inputSnapshot.studentCount) ?? 'N/A'}</dd></div>
                <div><dt>Điểm trung bình</dt><dd>{formatScore(snapshotNumber(report.inputSnapshot.classAverageScore))}</dd></div>
                <div><dt>Tỷ lệ hoàn thành</dt><dd>{formatPercent(snapshotNumber(report.inputSnapshot.classCompletionRate))}</dd></div>
                <div><dt>Số nhiệm vụ quá hạn</dt><dd>{snapshotNumber(report.inputSnapshot.overdueTaskCount) ?? 'N/A'}</dd></div>
              </dl>
              <dl className="mt-4 grid gap-3 text-sm">
                <div>
                  <dt className="font-semibold">Điểm theo chủ đề</dt>
                  <dd>
                    {topicScores.length > 0 ? (
                      <ul>{topicScores.map((entry, index) => (
                        <li key={index}>{snapshotText(snapshotRecord(entry.topic).name)} · {formatScore(snapshotNumber(entry.averageScore))}{entry.weakTopic === true && ' · Chủ đề yếu'}</li>
                      ))}</ul>
                    ) : 'N/A'}
                  </dd>
                </div>
                <div>
                  <dt className="font-semibold">Sinh viên cần chú ý tại thời điểm phân tích</dt>
                  <dd>
                    {attentionStudents.length > 0 ? (
                      <ul>{attentionStudents.map((entry, index) => (
                        <li key={index}>{reportStudentLabel(entry.studentId, studentNames)}{Array.isArray(entry.reasons) && ` · ${entry.reasons.filter((reason) => typeof reason === 'string').join(', ')}`}</li>
                      ))}</ul>
                    ) : 'N/A'}
                  </dd>
                </div>
                <div>
                  <dt className="font-semibold">Cảnh báo tiến độ tại thời điểm phân tích</dt>
                  <dd>
                    {progressWarnings.length > 0 ? (
                      <ul>{progressWarnings.map((entry, index) => (
                        <li key={index}>{reportStudentLabel(entry.studentId, studentNames)} · Thực tế {formatPercent(snapshotNumber(entry.actualProgress))} · Kỳ vọng {formatPercent(snapshotNumber(entry.expectedProgress))}</li>
                      ))}</ul>
                    ) : 'N/A'}
                  </dd>
                </div>
              </dl>
            </section>

            {analysis.summary && (
              <div className="border border-ink bg-white p-4">
                <h3 className="text-sm font-bold text-ink uppercase tracking-wider">Tóm tắt phân tích</h3>
                <p className="mt-2 text-sm text-ink leading-relaxed">{analysis.summary}</p>
              </div>
            )}

            {analysis.weakTopics && analysis.weakTopics.length > 0 && (
              <div className="border border-ink bg-white p-4">
                <h3 className="text-sm font-bold text-ink uppercase tracking-wider">Chủ đề cần cải thiện</h3>
                <ul className="mt-2 list-disc pl-5 text-sm text-ink space-y-1">
                  {analysis.weakTopics.map((topic, i) => (
                    <li key={i}>{typeof topic === 'string' ? topic : (
                      <>
                        <strong>{topic.topicName ?? topicNames.get(topic.topicId ?? '') ?? topic.topicId}</strong>
                        {topic.reason && <p>{topic.reason}</p>}
                      </>
                    )}</li>
                  ))}
                </ul>
              </div>
            )}

            {analysis.progressIssues && analysis.progressIssues.length > 0 && (
              <section className="border border-ink bg-white p-4">
                <h3 className="font-bold">Vấn đề tiến độ</h3>
                <ul className="mt-2 list-disc pl-5 text-sm">
                  {analysis.progressIssues.map((issue, index) => (
                    <li key={index}>{reportStudentLabel(issue.studentId, studentNames)} · {issue.description}</li>
                  ))}
                </ul>
              </section>
            )}

            {analysis.attentionGroups && analysis.attentionGroups.length > 0 && (
              <section className="border border-ink bg-white p-4">
                <h3 className="font-bold">Nhóm cần chú ý</h3>
                <ul className="mt-2 space-y-2 text-sm">
                  {analysis.attentionGroups.map((group, index) => (
                    <li key={index}>
                      <strong>{group.title}</strong>
                      <p>{group.description}</p>
                      <p>{group.studentIds.map((id) => reportStudentLabel(id, studentNames)).join(', ')}</p>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {analysis.needsAttentionStudents && analysis.needsAttentionStudents.length > 0 && (
              <div className="border border-ink bg-white p-4">
                <h3 className="text-sm font-bold text-ink uppercase tracking-wider">Học viên cần quan tâm</h3>
                <ul className="mt-2 list-disc pl-5 text-sm text-ink space-y-1">
                  {analysis.needsAttentionStudents.map((st, i) => (
                    <li key={i}>{studentNames.has(st) ? reportStudentLabel(st, studentNames) : st}</li>
                  ))}
                </ul>
              </div>
            )}

            {recommendations.length > 0 && (
              <div className="border border-ink bg-white p-4">
                <h3 className="text-sm font-bold text-ink uppercase tracking-wider">Đề xuất can thiệp sư phạm</h3>
                <div className="mt-3 space-y-3">
                  {recommendations.map((rec, i) => (
                    <div key={i} className="border-l-2 border-teal pl-3">
                      <p className="font-semibold text-sm text-ink">{snapshotText(snapshotRecord(rec).title)}</p>
                      <p className="mt-1 text-xs text-ink/80">{snapshotText(snapshotRecord(rec).description)}</p>
                      {validRecommendation(rec) && (
                        <button type="button" className={`${teacherButton} mt-3`} onClick={() => onCreatePractice({ reportId, index: i, title: rec.title, description: rec.description })}>
                          Tạo đề xuất luyện tập
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function ClassHistory({ classId }: Readonly<{ classId: string }>) {
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);
  const [practiceSource, setPracticeSource] = useState<AiPracticeSource>();
  const [practiceGeneration, setPracticeGeneration] = useState(0);
  const [practiceNotice, setPracticeNotice] = useState('');
  const practiceRegion = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState(1);
  const reportsPath = `/teacher/classes/${classId}/analysis-reports`;

  const query = useQuery({
    queryKey: ['teacher', 'class', classId, 'history', page],
    queryFn: () => apiRequest<HistoryListResponse>(page === 1 ? reportsPath : `${reportsPath}?page=${page}`),
    retry: false,
  });
  const classes = useQuery({
    queryKey: ['teacher', 'classes'],
    queryFn: () => apiRequest<ClassesResponse>('/teacher/classes'),
    retry: false,
  });

  const data = query.data;
  const className = classes.data?.items?.find((item) => item.id === classId)?.name ?? classId;
  useEffect(() => {
    if (practiceSource) {
      practiceRegion.current?.focus();
      practiceRegion.current?.scrollIntoView?.({ block: 'start' });
    }
  }, [practiceSource, practiceGeneration]);

  function createPractice(source: AiPracticeSource) {
    if (practiceSource && !window.confirm('Mở form cho đề xuất khác? Hãy lưu nội dung đang soạn trước.')) return;
    setSelectedReportId(null);
    setPracticeSource(source);
    setPracticeGeneration((value) => value + 1);
    setPracticeNotice('');
  }

  return (
    <>
      <TeacherHeading
        breadcrumbs={
          <Link href="/giao-vien/lop-hoc" className="hover:underline">
            ← Danh sách lớp học
          </Link>
        }
        title="Lịch sử báo cáo phân tích AI"
        description={`Lớp học: ${className}`}
      />

      <ClassNavigation classId={classId} currentTab="lich-su-phan-tich" />

      {query.isPending ? (
        <TeacherSkeleton label="Đang tải lịch sử báo cáo…" />
      ) : query.isError ? (
        <TeacherError error={query.error} notFoundMessage="Không tìm thấy lớp học." onRetry={() => void query.refetch()} />
      ) : data ? (
        <div className="mt-8 space-y-6">
          <p className="text-xs text-ink/70">
            Trang này chỉ hiển thị các báo cáo đã được lưu trong cơ sở dữ liệu. Mở trang này không thực hiện gọi AI.
          </p>

          {data.items.length === 0 ? (
            <div className="border border-ink bg-white p-8 text-center">
              <p className="font-medium text-ink">Lớp học này chưa có báo cáo phân tích nào được lưu.</p>
            </div>
          ) : (
            <div className="border border-ink bg-white overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-ink/20 bg-ink/5">
                    <th className="py-3 px-4 font-semibold">Thời điểm lập báo cáo</th>
                    <th className="py-3 px-4 font-semibold">Tóm tắt phân tích</th>
                    <th className="py-3 px-4 font-semibold text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((item) => (
                    <tr key={item.id} className="border-b border-ink/10 hover:bg-ink/[0.02]">
                      <td className="py-3.5 px-4 font-medium text-ink tabular-nums">
                        {localDateTime(item.createdAt)}
                      </td>
                      <td className="py-3.5 px-4 text-ink max-w-md truncate">
                        {item.summary || 'Không có tóm tắt'}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <button
                          type="button"
                          className={`${teacherButton} py-1 px-3 text-xs bg-accent`}
                          onClick={() => setSelectedReportId(item.id)}
                        >
                          Xem chi tiết
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {data.meta.totalPages > 1 && (
            <nav aria-label="Phân trang báo cáo" className="flex flex-wrap items-center gap-3">
              <button type="button" className={teacherButton} disabled={data.meta.page <= 1} onClick={() => setPage(data.meta.page - 1)}>
                Trang trước
              </button>
              <span>Trang {data.meta.page} / {data.meta.totalPages}</span>
              <button type="button" className={teacherButton} disabled={data.meta.page >= data.meta.totalPages} onClick={() => setPage(data.meta.page + 1)}>
                Trang sau
              </button>
            </nav>
          )}
        </div>
      ) : null}

      {selectedReportId && (
        <ReportDetailDialog
          classId={classId}
          reportId={selectedReportId}
          onClose={() => setSelectedReportId(null)}
          onCreatePractice={createPractice}
        />
      )}
      {practiceNotice && <p role="status" className="mt-4">{practiceNotice}</p>}
      {practiceSource && (
        <div ref={practiceRegion} tabIndex={-1} className="mt-8 focus:outline-none">
          <p className="mb-4 border-l-4 border-teal bg-white p-4 text-sm">
            Nội dung tham khảo từ báo cáo đã lưu. Hãy chọn lại sinh viên và chủ đề theo tình hình hiện tại trước khi gửi.
          </p>
          <PracticeForm
            key={`${practiceSource.reportId}:${practiceSource.index}:${practiceGeneration}`}
            classId={classId}
            ai={practiceSource}
            onSaved={() => {}}
            onPublished={() => {
              setPracticeSource(undefined);
              setPracticeNotice('Đã gửi đề xuất cho sinh viên.');
            }}
            onClose={() => setPracticeSource(undefined)}
          />
        </div>
      )}
    </>
  );
}
