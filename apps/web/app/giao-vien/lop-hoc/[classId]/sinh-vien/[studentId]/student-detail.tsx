'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { components } from '@dacn/contracts';
import { apiRequest } from '../../../../../auth/api';
import {
  formatPercent,
  formatScore,
  localDateTime,
  TeacherError,
  TeacherHeading,
  TeacherSkeleton,
} from '../../../../teacher-ui';

type StudentDetail = components['schemas']['StudentDetailResponseDto'];
type StudyPlanTask = components['schemas']['TeacherStudyPlanTaskDto'];
type AssessmentResult = StudentDetail['assessmentResults'][number];

type TopicDrilldown = {
  id: string;
  name: string;
  assessment?: AssessmentResult;
  tasks: StudyPlanTask[];
};
type CourseDrilldown = { id: string; name: string; topics: TopicDrilldown[] };

function compareName(nameA: string, idA: string, nameB: string, idB: string): number {
  return nameA.localeCompare(nameB, 'vi') || idA.localeCompare(idB);
}

function groupCourseTopics(
  assessments: readonly AssessmentResult[],
  tasks: readonly StudyPlanTask[],
): CourseDrilldown[] {
  const courses = new Map<string, { id: string; name: string; topics: Map<string, TopicDrilldown> }>();

  const getTopic = (courseId: string, courseName: string, topicId: string, topicName: string) => {
    let course = courses.get(courseId);
    if (!course) {
      course = { id: courseId, name: courseName, topics: new Map() };
      courses.set(courseId, course);
    }

    let topic = course.topics.get(topicId);
    if (!topic) {
      topic = { id: topicId, name: topicName, tasks: [] };
      course.topics.set(topicId, topic);
    }
    return topic;
  };

  for (const assessment of assessments) {
    getTopic(assessment.course.id, assessment.course.name, assessment.topic.id, assessment.topic.name).assessment = assessment;
  }

  for (const task of tasks) {
    getTopic(task.courseId, task.courseName, task.topicId, task.topicName).tasks.push(task);
  }

  return Array.from(courses.values())
    .map((course) => ({
      id: course.id,
      name: course.name,
      topics: Array.from(course.topics.values())
        .map((topic) => ({
          ...topic,
          tasks: [...topic.tasks].sort((a, b) => Date.parse(a.dueDate) - Date.parse(b.dueDate)
            || a.title.localeCompare(b.title, 'vi')
            || a.id.localeCompare(b.id)),
        }))
        .sort((a, b) => compareName(a.name, a.id, b.name, b.id)),
    }))
    .sort((a, b) => compareName(a.name, a.id, b.name, b.id));
}

const classificationLabels: Record<string, { label: string; className: string }> = {
  GOOD: { label: 'Tốt', className: 'text-green-800 bg-green-100 border-green-700' },
  NEEDS_REINFORCEMENT: { label: 'Cần củng cố', className: 'text-amber-800 bg-amber-100 border-amber-700' },
  PRIORITY: { label: 'Ưu tiên', className: 'text-red-800 bg-red-100 border-red-700' },
};

export function TeacherStudentDetail({
  classId,
  studentId,
}: Readonly<{
  classId: string;
  studentId: string;
}>) {
  const [expandedCourses, setExpandedCourses] = useState<Set<string>>(() => new Set());
  const [expandedTopics, setExpandedTopics] = useState<Set<string>>(() => new Set());
  const [expandedTasks, setExpandedTasks] = useState<Set<string>>(() => new Set());
  const query = useQuery({
    queryKey: ['teacher', 'class', classId, 'student', studentId],
    queryFn: () => apiRequest<StudentDetail>(`/teacher/classes/${classId}/students/${studentId}`),
    retry: false,
  });

  const data = query.data;
  const planTasks = data?.studyPlanTasks ?? [];
  const taskCountsAvailable = typeof data?.metrics.completedTaskCount === 'number'
    && typeof data.metrics.totalTaskCount === 'number';
  const courseGroups = groupCourseTopics(data?.assessmentResults ?? [], planTasks);

  return (
    <>
      <TeacherHeading
        breadcrumbs={
          <Link href={`/giao-vien/lop-hoc/${classId}/sinh-vien`} className="hover:underline">
            ← Quay lại danh sách sinh viên
          </Link>
        }
        title={data ? `Hồ sơ sinh viên: ${data.student.fullName}` : 'Chi tiết học viên'}
        description="Theo dõi kết quả đánh giá theo chủ đề và các chỉ số học tập của sinh viên."
      />

      {/* Read-only Indicator (SCR-TEA-004) */}
      <div className="mt-4 border border-ink border-l-4 border-l-teal bg-white p-4">
        <p className="text-xs font-semibold text-ink">
          <span className="font-bold text-teal">Chế độ chỉ đọc:</span> Trang này chỉ dành cho việc theo dõi kết quả
          đánh giá và tiến độ học tập. Giáo viên không có quyền chỉnh sửa điểm số hoặc kế hoạch học tập của sinh viên.
        </p>
      </div>

      {query.isPending ? (
        <TeacherSkeleton label="Đang tải thông tin chi tiết sinh viên…" />
      ) : query.isError ? (
        <TeacherError error={query.error} notFoundMessage="Không tìm thấy sinh viên trong lớp này." onRetry={() => void query.refetch()} />
      ) : data ? (
        <div className="mt-8 space-y-8">
          {/* Header Info Card */}
          <section aria-labelledby="student-info-heading" className="border border-ink bg-white p-6">
            <h2 id="student-info-heading" className="text-xl font-bold text-ink">
              Thông tin học viên
            </h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <span className="text-xs uppercase tracking-wider text-ink/70">Họ và tên</span>
                <p className="mt-1 font-semibold text-ink">{data.student.fullName}</p>
              </div>
              <div>
                <span className="text-xs uppercase tracking-wider text-ink/70">Mã định danh</span>
                <p className="mt-1 font-mono text-sm text-ink">{data.student.id}</p>
              </div>
            </div>
          </section>

          {/* Metrics Summary */}
          <section aria-label="Chỉ số học tập của sinh viên" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <article className="border border-ink bg-white p-5">
              <span className="text-xs font-semibold uppercase tracking-wider text-ink/70">Điểm trung bình</span>
              <p className="mt-4 text-3xl font-bold text-ink tabular-nums">{formatScore(data.metrics.averageScore)}</p>
            </article>

            <article className="border border-ink bg-white p-5">
              <span className="text-xs font-semibold uppercase tracking-wider text-ink/70">Tỷ lệ hoàn thành</span>
              <p className="mt-4 text-3xl font-bold text-ink tabular-nums">
                {formatPercent(data.metrics.completionRate)}
              </p>
            </article>

            <article className="border border-ink bg-white p-5">
              <span className="text-xs font-semibold uppercase tracking-wider text-ink/70">Nhiệm vụ quá hạn</span>
              <p className="mt-4 text-3xl font-bold text-red-700 tabular-nums">
                {data.metrics.overdueTaskCount}
              </p>
            </article>
          </section>

          <section aria-labelledby="student-task-progress-heading" className="border border-ink bg-white p-6">
            <h2 id="student-task-progress-heading" className="text-lg font-bold text-ink border-b border-ink/20 pb-4">
              Tiến độ nhiệm vụ
            </h2>
            <p className="mt-4">
              Đã hoàn thành:{' '}
              <strong className="tabular-nums">
                {!taskCountsAvailable
                  ? 'N/A'
                  : `${data.metrics.completedTaskCount} / ${data.metrics.totalTaskCount}`}
              </strong>{' '}
              nhiệm vụ
            </p>
            {!taskCountsAvailable ? (
              <p className="mt-3 text-sm text-ink/70">Chưa có kế hoạch học tập hiện tại.</p>
            ) : data.overdueTasks.length === 0 ? (
              <p className="mt-3 text-sm text-ink/70">Không có nhiệm vụ quá hạn.</p>
            ) : (
              <div className="mt-4 border-t border-ink/20 pt-4">
                <h3 className="font-semibold text-red-700">Chủ đề có nhiệm vụ quá hạn</h3>
                <ul className="mt-3 space-y-3">
                  {data.overdueTasks.map((task, index) => (
                    <li key={`${task.courseName}:${task.topicName}:${task.title}:${index}`} className="border-l-2 border-red-700 pl-3 text-sm">
                      <p className="font-semibold">{task.courseName} · Chủ đề: {task.topicName}</p>
                      <p className="mt-1">{task.title}</p>
                      <p className="mt-1 text-ink/70">Hạn: {localDateTime(task.dueDate)}</p>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          {/* Topic Scores Table */}
          <section aria-labelledby="topic-scores-heading" className="border border-ink bg-white p-6">
            <h2 id="topic-scores-heading" className="text-lg font-bold text-ink border-b border-ink/20 pb-4">
              Kết quả đánh giá theo chủ đề
            </h2>

            {courseGroups.length === 0 ? (
              <p className="mt-4 text-sm text-ink/70">Sinh viên chưa có kết quả đánh giá hoặc nhiệm vụ trong kế hoạch học tập hiện tại.</p>
            ) : (
              <div className="mt-4 space-y-3">
                {courseGroups.map((course) => {
                  const courseExpanded = expandedCourses.has(course.id);
                  const coursePanelId = `course-panel-${course.id}`;
                  return (
                    <section key={course.id} className="border border-ink/20">
                      <button
                        type="button"
                        aria-expanded={courseExpanded}
                        aria-controls={courseExpanded ? coursePanelId : undefined}
                        className="min-h-11 w-full px-4 py-3 text-left font-bold focus-visible:outline-2 focus-visible:outline-offset-2"
                        onClick={() => setExpandedCourses((current) => {
                          const next = new Set(current);
                          if (next.has(course.id)) next.delete(course.id);
                          else next.add(course.id);
                          return next;
                        })}
                      >
                        Môn học: {course.name}
                      </button>
                      {courseExpanded ? (
                        <div id={coursePanelId} className="space-y-3 border-t border-ink/20 p-3 sm:p-4">
                          {course.topics.map((topic) => {
                            const topicKey = `${course.id}:${topic.id}`;
                            const topicExpanded = expandedTopics.has(topicKey);
                            const topicPanelId = `topic-panel-${course.id}-${topic.id}`;
                            const badge = topic.assessment
                              ? classificationLabels[topic.assessment.classification] ?? {
                                label: topic.assessment.classification,
                                className: 'text-ink bg-ink/10 border-ink/40',
                              }
                              : undefined;
                            return (
                              <section key={topicKey} className="border-l-2 border-ink/30 pl-3">
                                <button
                                  type="button"
                                  aria-expanded={topicExpanded}
                                  aria-controls={topicExpanded ? topicPanelId : undefined}
                                  className="flex min-h-11 w-full flex-wrap items-center gap-x-3 gap-y-2 px-2 py-2 text-left font-semibold focus-visible:outline-2 focus-visible:outline-offset-2"
                                  onClick={() => setExpandedTopics((current) => {
                                    const next = new Set(current);
                                    if (next.has(topicKey)) next.delete(topicKey);
                                    else next.add(topicKey);
                                    return next;
                                  })}
                                >
                                  <span>Chủ đề: {topic.name}</span>
                                  {topic.assessment ? (
                                    <>
                                      <span className={`text-sm font-semibold tabular-nums ${topic.assessment.score < 60 ? 'text-red-700' : 'text-ink'}`}>
                                        Điểm {formatScore(topic.assessment.score)}
                                      </span>
                                      <span className={`inline-flex items-center border px-2 py-0.5 text-xs font-semibold ${badge?.className ?? ''}`}>
                                        {badge?.label}
                                      </span>
                                    </>
                                  ) : <span className="text-sm font-normal text-ink/70">Chưa có điểm đánh giá</span>}
                                </button>
                                {topicExpanded ? (
                                  <div id={topicPanelId} className="space-y-4 px-2 pb-4 pt-2">
                                    <Link className="inline-flex min-h-11 items-center border border-ink bg-accent px-4 py-2 text-sm font-semibold" href={`/giao-vien/lop-hoc/${classId}/de-xuat-luyen-tap?${new URLSearchParams({ studentId, topicId: topic.id })}`}>Tạo đề xuất luyện tập</Link>
                                    {topic.assessment ? (
                                      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-ink/10 pb-3 text-sm">
                                        <span className="text-ink/70">Ngày đánh giá: {localDateTime(topic.assessment.evaluatedAt)}</span>
                                      </div>
                                    ) : (
                                      <p className="text-sm text-ink/70">Chưa có kết quả đánh giá gần nhất cho chủ đề này.</p>
                                    )}

                                    {!taskCountsAvailable ? (
                                      <p className="text-sm text-ink/70">Chưa có kế hoạch học tập hiện tại.</p>
                                    ) : topic.tasks.length === 0 ? (
                                      <p className="text-sm text-ink/70">Chủ đề chưa có nhiệm vụ trong kế hoạch hiện tại.</p>
                                    ) : (
                                      <div className="grid gap-4 md:grid-cols-2">
                                        {([
                                          { status: 'TODO', label: 'Chưa hoàn thành' },
                                          { status: 'COMPLETED', label: 'Đã hoàn thành' },
                                        ] as const).map(({ status, label }) => {
                                          const tasks = topic.tasks.filter((task) => task.status === status);
                                          return (
                                            <section key={status} aria-label={label} className="min-w-0 border-t border-ink/20 pt-3">
                                              <h4 className="font-semibold">{label}</h4>
                                              {tasks.length === 0 ? (
                                                <p className="mt-2 text-sm text-ink/70">Không có nhiệm vụ.</p>
                                              ) : (
                                                <ul className="mt-2 space-y-2">
                                                  {tasks.map((task) => {
                                                    const taskKey = `${topicKey}:${task.id}`;
                                                    const taskExpanded = expandedTasks.has(taskKey);
                                                    const taskPanelId = `task-panel-${task.id}`;
                                                    return (
                                                      <li key={task.id} className="border-t border-ink/10 pt-2">
                                                        <button
                                                          type="button"
                                                          aria-expanded={taskExpanded}
                                                          aria-controls={taskExpanded ? taskPanelId : undefined}
                                                          className="min-h-11 w-full text-left font-medium focus-visible:outline-2 focus-visible:outline-offset-2"
                                                          onClick={() => setExpandedTasks((current) => {
                                                            const next = new Set(current);
                                                            if (next.has(taskKey)) next.delete(taskKey);
                                                            else next.add(taskKey);
                                                            return next;
                                                          })}
                                                        >
                                                          <span>{task.title}</span>
                                                          <span className="ml-2 text-sm font-normal text-ink/70">({label})</span>
                                                          {task.isOverdue ? <span className="ml-2 text-sm font-bold text-red-700">Quá hạn</span> : null}
                                                        </button>
                                                        {taskExpanded ? (
                                                          <dl id={taskPanelId} className="mt-2 grid gap-x-4 gap-y-1 border-l-2 border-ink/20 pl-3 text-sm sm:grid-cols-2">
                                                            <div><dt className="inline text-ink/70">Môn học: </dt><dd className="inline">{task.courseName}</dd></div>
                                                            <div><dt className="inline text-ink/70">Chủ đề: </dt><dd className="inline">{task.topicName}</dd></div>
                                                            <div><dt className="inline text-ink/70">Hạn: </dt><dd className="inline">{localDateTime(task.dueDate)}</dd></div>
                                                            <div><dt className="inline text-ink/70">Trạng thái: </dt><dd className="inline">{label}</dd></div>
                                                            {task.isOverdue ? <div><dt className="inline text-ink/70">Tiến độ: </dt><dd className="inline font-semibold text-red-700">Quá hạn</dd></div> : null}
                                                          </dl>
                                                        ) : null}
                                                      </li>
                                                    );
                                                  })}
                                                </ul>
                                              )}
                                            </section>
                                          );
                                        })}
                                      </div>
                                    )}
                                  </div>
                                ) : null}
                              </section>
                            );
                          })}
                        </div>
                      ) : null}
                    </section>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      ) : null}
    </>
  );
}
