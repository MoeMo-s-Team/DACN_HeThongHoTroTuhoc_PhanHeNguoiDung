'use client';

import { useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { components } from '@dacn/contracts';
import { ApiError, apiRequest } from '../auth/api';
import {
  errorText,
  PracticeDownload,
  PracticeGrade,
  PracticeQuiz,
  practiceButton,
  practiceInput,
  practiceStatus,
  QuizPlayer,
  TeacherPractice,
} from '../practice/practice-ui';
import { PracticeLessonPicker, PracticeResource } from './practice-lesson-picker';
import { PracticeQuizEditor } from './practice-quiz-editor';
import { PracticeAttemptHistory } from './practice-attempt-history';

type Resources = components['schemas']['PracticeResourcesDto'];
type Students = components['schemas']['ClassStudentsResponseDto'];
type ResourceDetail = components['schemas']['PracticeResourceDetailDto'];
type Analysis = components['schemas']['TeacherAnalysisResponseDto'];
type SavedReport = components['schemas']['SaveTeacherReportResponseDto'];
export type AiPracticeSource = {
  analysisRef: string;
  index: number;
  title: string;
  description: string;
  reportId?: string;
};

function suggestedDate() {
  const date = new Date();
  date.setDate(date.getDate() + 7);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function PracticeForm({
  classId,
  initial,
  studentId: selectedStudent = '',
  topicId: selectedTopic = '',
  ai,
  reanalyze,
  saveAiReport,
  onSaved,
  onPublished,
  onClose,
}: Readonly<{
  classId: string;
  initial?: TeacherPractice;
  studentId?: string;
  topicId?: string;
  ai?: AiPracticeSource;
  reanalyze?: () => Promise<Analysis>;
  saveAiReport?: (analysisRef: string) => Promise<SavedReport>;
  onSaved: (row: TeacherPractice) => void;
  onPublished: (row: TeacherPractice) => void;
  onClose: () => void;
}>) {
  const base = `/teacher/classes/${classId}`;
  const [record, setRecord] = useState(initial);
  const [studentId, setStudentId] = useState(initial?.studentId ?? selectedStudent);
  const [topicId, setTopicId] = useState(initial?.topicId ?? selectedTopic);
  const [title, setTitle] = useState(initial?.title ?? ai?.title ?? '');
  const [instructions, setInstructions] = useState(initial?.instructions ?? '');
  const [lessonId, setLessonId] = useState<string | null>(initial?.lessonId ?? null);
  const [pickedLesson, setPickedLesson] = useState<PracticeResource>();
  const [mode, setMode] = useState(initial?.quizMode ?? 'NONE');
  const [quiz, setQuiz] = useState<PracticeQuiz>(
    initial?.customQuiz ?? { title: '', questions: [] },
  );
  const [minutes, setMinutes] = useState(initial?.expectedMinutes ?? 30);
  const [targetDate, setTargetDate] = useState(initial?.targetDate ?? suggestedDate);
  const minutesEdited = useRef(Boolean(initial));
  const [file, setFile] = useState<File>();
  const fileInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [preview, setPreview] = useState(false);
  const [reportId, setReportId] = useState(initial?.sourceReportId ?? ai?.reportId ?? null);
  const [analysisRef, setAnalysisRef] = useState(ai?.analysisRef ?? '');
  const [sourceIndex, setSourceIndex] = useState(initial?.recommendationIndex ?? ai?.index ?? -1);
  const [sourceText, setSourceText] = useState(ai?.description ?? '');
  const [expired, setExpired] = useState(false);
  const [newAnalysis, setNewAnalysis] = useState<Analysis>();
  const requestId = useRef<string | null>(null);
  const students = useQuery({
    queryKey: ['teacher', 'class', classId, 'students'],
    queryFn: () => apiRequest<Students>(`${base}/students`),
    retry: false,
  });
  const resources = useQuery({
    queryKey: ['teacher', 'practice-topics', classId],
    queryFn: () => apiRequest<Resources>(`${base}/practice-resources?limit=1`),
    retry: false,
  });
  const lessonDetail = useQuery({
    queryKey: ['teacher', 'practice-resource', classId, lessonId],
    queryFn: () => apiRequest<ResourceDetail>(`${base}/practice-resources/lessons/${lessonId}`),
    enabled: Boolean(lessonId),
    retry: false,
  });
  const lesson =
    pickedLesson?.id === lessonId
      ? pickedLesson
      : lessonDetail.data?.id === lessonId
        ? lessonDetail.data
        : undefined;
  const editable = !record || record.status === 'DRAFT';
  function saved(row: TeacherPractice) {
    setRecord(row);
    onSaved(row);
  }
  async function action(fn: () => Promise<unknown>) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await fn();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  async function saveDraft() {
    let source = reportId;
    if (analysisRef && !source) {
      if (sourceIndex < 0) throw new Error('Chọn đề xuất trong kết quả AI mới trước khi lưu.');
      try {
        const report = saveAiReport
          ? await saveAiReport(analysisRef)
          : await apiRequest<SavedReport>(`${base}/analysis-reports`, {
              method: 'POST',
              body: JSON.stringify({ analysisRef }),
            });
        source = report.id;
        setReportId(report.id);
      } catch (e) {
        if (e instanceof ApiError && e.code === 'CONTEXT_INVALID_OR_EXPIRED') setExpired(true);
        throw e;
      }
    }
    const input = {
      studentId,
      topicId,
      title,
      instructions,
      lessonId,
      quizMode: mode,
      customQuiz: quiz,
      expectedMinutes: minutes,
      targetDate,
      selectedQuizId:
        mode === 'LESSON'
          ? (lesson?.quiz?.id ?? (lessonId === record?.lessonId ? record?.selectedQuizId : null))
          : null,
      sourceReportId: source,
      recommendationIndex: source ? sourceIndex : null,
    };
    requestId.current ??= crypto.randomUUID();
    let row: TeacherPractice;
    try {
      row = await apiRequest<TeacherPractice>(
        `${base}/practice-recommendations${record ? `/${record.id}` : ''}`,
        {
          method: record ? 'PATCH' : 'POST',
          body: JSON.stringify(
            record
              ? { ...input, version: record.version }
              : { ...input, requestId: requestId.current },
          ),
        },
      );
    } catch (e) {
      if (source)
        setNotice(
          'Báo cáo AI đã lưu. Bản nháp chưa lưu thành công; thử lại sẽ dùng báo cáo đã lưu.',
        );
      throw e;
    }
    saved(row);
    if (file) {
      const data = new FormData();
      data.append('file', file);
      try {
        row = await apiRequest<TeacherPractice>(
          `${base}/practice-recommendations/${row.id}/attachment`,
          { method: 'PUT', body: data },
        );
        saved(row);
        clearFile();
      } catch (e) {
        setNotice(
          'Bản nháp đã lưu. PDF chưa tải lên thành công; tệp đang chọn được giữ để thử lại.',
        );
        throw e;
      }
    }
    setNotice('Đã lưu bản nháp.');
    return row;
  }
  function clearFile() {
    setFile(undefined);
    if (fileInput.current) fileInput.current.value = '';
  }
  async function transition(status: 'DRAFT' | 'READY') {
    if (!record) return;
    saved(
      await apiRequest<TeacherPractice>(`${base}/practice-recommendations/${record.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ version: record.version, status }),
      }),
    );
    setNotice(status === 'READY' ? 'Đã hoàn tất nội dung đề xuất.' : 'Đã chuyển về bản nháp.');
  }
  const timeInputs = (
    <div className="grid gap-4 sm:grid-cols-2">
      <label>
        Thời lượng dự kiến (phút)
        <input
          type="number"
          min={1}
          max={10080}
          className={practiceInput}
          value={minutes}
          onChange={(e) => {
            minutesEdited.current = true;
            setMinutes(Number(e.target.value));
          }}
        />
      </label>
      <label>
        Ngày mục tiêu đề xuất
        <input
          type="date"
          className={practiceInput}
          value={targetDate}
          onChange={(e) => setTargetDate(e.target.value)}
        />
      </label>
    </div>
  );
  if (preview)
    return (
      <section className="mt-6 space-y-5 border border-teal bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-bold">Xem trước cho sinh viên</h2>
          <button type="button" className={practiceButton} onClick={() => setPreview(false)}>
            Quay lại chỉnh sửa
          </button>
        </div>
        <h3 className="text-lg font-bold">{title || 'Đề xuất đang soạn'}</h3>
        <p className="whitespace-pre-wrap break-words">{instructions}</p>
        <p>
          {minutes} phút · Ngày mục tiêu {targetDate}
        </p>
        {lessonId && (
          <details className="space-y-3 border border-ink/30 p-3">
            <summary className="cursor-pointer font-semibold">
              Xem bài học · {lesson?.title ?? 'Bài học đã chọn'}
            </summary>
            {lessonDetail.isPending && <p role="status">Đang tải nội dung bài học…</p>}
            {lessonDetail.isError && <p role="alert">{errorText(lessonDetail.error)}</p>}
            {lessonDetail.data && (
              <>
                <p className="whitespace-pre-wrap break-words">{lessonDetail.data.theoryContent}</p>
                <p className="whitespace-pre-wrap break-words">
                  {lessonDetail.data.exampleContent}
                </p>
                <p className="whitespace-pre-wrap break-words">{lessonDetail.data.practiceGuide}</p>
              </>
            )}
          </details>
        )}
        {file ? (
          <button
            type="button"
            className={practiceButton}
            onClick={() => {
              const url = URL.createObjectURL(file);
              const anchor = document.createElement('a');
              anchor.href = url;
              anchor.download = file.name;
              anchor.click();
              window.setTimeout(() => URL.revokeObjectURL(url), 1000);
            }}
          >
            Tải thử PDF · {file.name}
          </button>
        ) : (
          record?.attachment && (
            <PracticeDownload
              path={`${base}/practice-recommendations/${record.id}/attachment`}
              filename={record.attachment.filename}
            />
          )
        )}
        {mode === 'LESSON' && <p>Quiz của bài học · {lesson?.quiz?.title ?? 'Quiz đã chọn'}</p>}
        {mode === 'CUSTOM' && (
          <QuizPlayer
            quiz={quiz}
            preview
            grade={(answers) =>
              apiRequest<PracticeGrade>(`${base}/practice-quiz-preview`, {
                method: 'POST',
                body: JSON.stringify({ customQuiz: quiz, answers }),
              })
            }
          />
        )}
      </section>
    );
  return (
    <section className="mt-6 space-y-5 border border-teal bg-white p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-bold">
          {record ? 'Chi tiết đề xuất luyện tập' : 'Tạo đề xuất luyện tập'}
        </h2>
        <button
          type="button"
          className={practiceButton}
          disabled={busy}
          onClick={() => {
            if (!editable || window.confirm('Đóng form? Hãy lưu nháp trước để giữ nội dung.'))
              onClose();
          }}
        >
          Đóng
        </button>
      </div>
      {record && (
        <p>
          {practiceStatus[record.status]} ·{' '}
          {record.completedAt
            ? `Sinh viên tự xác nhận lúc ${new Date(record.completedAt).toLocaleString('vi-VN')}`
            : 'Sinh viên chưa tự xác nhận'}{' '}
          · Điểm quiz {record.latestScore ?? 'N/A'}/100
        </p>
      )}
      {record?.status === 'PUBLISHED' && record.quizMode !== 'NONE' && (
        <PracticeAttemptHistory
          key={record.id}
          classId={classId}
          recommendationId={record.id}
          lessonQuiz={record.quizMode === 'LESSON'}
          onRefresh={async () => {
            saved(await apiRequest<TeacherPractice>(`${base}/practice-recommendations/${record.id}`));
          }}
        />
      )}
      {(sourceText || reportId || analysisRef) && (
        <aside className="space-y-2 border border-teal bg-teal/5 p-4">
          <h3 className="font-bold">Tham khảo từ phân tích AI</h3>
          <p className="whitespace-pre-wrap">
            {sourceText || 'Đề xuất liên kết báo cáo AI đã lưu.'}
          </p>
          {newAnalysis && (
            <label>
              Chọn đề xuất trong kết quả mới
              <select
                className={practiceInput}
                value={sourceIndex}
                onChange={(e) => {
                  const i = Number(e.target.value);
                  setSourceIndex(i);
                  setSourceText(newAnalysis.result.recommendations[i]?.description ?? '');
                }}
              >
                <option value={-1}>Chọn đề xuất</option>
                {newAnalysis.result.recommendations.map((r, i) => (
                  <option key={i} value={i}>
                    {r.title}
                  </option>
                ))}
              </select>
            </label>
          )}
          {expired && (
            <div role="alert" className="space-y-2">
              <p>Kết quả AI đã hết hạn. Nội dung bạn đang soạn được giữ trong form.</p>
              <div className="flex flex-wrap gap-2">
                {reanalyze && (
                  <button
                    type="button"
                    className={practiceButton}
                    disabled={busy}
                    onClick={() =>
                      void action(async () => {
                        const result = await reanalyze();
                        setNewAnalysis(result);
                        setAnalysisRef(result.analysisRef);
                        setReportId(null);
                        setSourceIndex(-1);
                        setExpired(false);
                      })
                    }
                  >
                    Phân tích lại
                  </button>
                )}
                <button
                  type="button"
                  className={practiceButton}
                  disabled={busy}
                  onClick={() => {
                    setAnalysisRef('');
                    setReportId(null);
                    setSourceIndex(-1);
                    setSourceText('');
                    setExpired(false);
                    setNotice('Đã chọn nguồn thủ công. Bấm Lưu nháp để lưu.');
                  }}
                >
                  Lưu thành đề xuất thủ công
                </button>
              </div>
            </div>
          )}
        </aside>
      )}
      {(students.isPending || resources.isPending) && (
        <p role="status">Đang tải sinh viên và chủ đề…</p>
      )}
      {(students.isError || resources.isError) && (
        <div role="alert">
          {errorText(students.error ?? resources.error)}{' '}
          <button
            type="button"
            className={practiceButton}
            onClick={() => {
              void students.refetch();
              void resources.refetch();
            }}
          >
            Thử lại
          </button>
        </div>
      )}
      <fieldset disabled={!editable || busy} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <label>
            Sinh viên
            <select
              className={practiceInput}
              value={studentId}
              onChange={(e) => setStudentId(e.target.value)}
            >
              <option value="">Chọn sinh viên</option>
              {students.data?.items.map((s) => (
                <option key={s.student.id} value={s.student.id}>
                  {s.student.fullName}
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
                setLessonId(null);
                setPickedLesson(undefined);
                if (mode === 'LESSON') setMode('NONE');
              }}
            >
              <option value="">Chọn chủ đề</option>
              {resources.data?.topics.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.course.name} · {t.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="block">
          Tiêu đề
          <input
            className={practiceInput}
            maxLength={200}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>
        <label className="block">
          Hướng dẫn luyện tập
          <textarea
            className={`${practiceInput} min-h-28`}
            maxLength={10000}
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
          />
        </label>
        <PracticeLessonPicker
          classId={classId}
          topicId={topicId}
          selectedId={lessonId}
          onSelect={(selected) => {
            setPickedLesson(selected ?? undefined);
            setLessonId(selected?.id ?? null);
            if (mode !== 'CUSTOM') setMode(selected?.quiz ? 'LESSON' : 'NONE');
            if (!minutesEdited.current) setMinutes(selected?.expectedMinutes ?? 30);
          }}
        />
        <div className="space-y-2">
          <p>Tài liệu PDF (tối đa 10 MiB)</p>
          <input
            ref={fileInput}
            type="file"
            accept="application/pdf,.pdf"
            hidden
            onChange={(e) => {
              const selected = e.target.files?.[0];
              if (selected) setFile(selected);
              e.target.value = '';
            }}
          />
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className={practiceButton} onClick={() => fileInput.current?.click()}>
              Chọn tệp PDF
            </button>
            <span role="status" className="break-all text-sm">{file?.name ?? 'Chưa chọn tệp mới'}</span>
          </div>
        </div>
        {file && (
          <p>
            Tệp chờ lưu: {file.name}{' '}
            <button type="button" className={practiceButton} onClick={clearFile}>
              Bỏ tệp đang chọn
            </button>
          </p>
        )}
        <label className="block">
          Quiz luyện tập
          <select
            className={practiceInput}
            value={mode}
            onChange={(e) => setMode(e.target.value as 'NONE' | 'LESSON' | 'CUSTOM')}
          >
            <option value="NONE">Tự luyện</option>
            <option
              value="LESSON"
              disabled={!lesson?.quiz && !(record?.selectedQuizId && lessonId === record.lessonId)}
            >
              Dùng quiz của bài học
            </option>
            <option value="CUSTOM">Tự tạo quiz</option>
          </select>
        </label>
        {mode === 'LESSON' && (
          <p>
            {lesson?.quiz?.title ?? 'Quiz của bài học'} · {lesson?.quiz?.questionCount ?? '—'} câu
          </p>
        )}
        {mode === 'CUSTOM' && <PracticeQuizEditor value={quiz} onChange={setQuiz} />}
        {timeInputs}
      </fieldset>
      {record?.attachment && (
        <div className="flex flex-wrap gap-2">
          <PracticeDownload
            path={`${base}/practice-recommendations/${record.id}/attachment`}
            filename={record.attachment.filename}
          />
          {editable && (
            <button
              type="button"
              className={practiceButton}
              disabled={busy}
              onClick={() =>
                void action(async () => {
                  saved(
                    await apiRequest<TeacherPractice>(
                      `${base}/practice-recommendations/${record.id}/attachment`,
                      { method: 'DELETE' },
                    ),
                  );
                })
              }
            >
              Xóa tệp đã lưu
            </button>
          )}
        </div>
      )}
      {record?.status === 'PUBLISHED' && !record.completedAt && (
        <section className="space-y-3 border border-ink/30 p-3">
          <h3 className="font-bold">Điều chỉnh lịch khuyến nghị</h3>
          {timeInputs}
          <button
            type="button"
            className={practiceButton}
            disabled={busy}
            onClick={() =>
              void action(async () => {
                saved(
                  await apiRequest<TeacherPractice>(
                    `${base}/practice-recommendations/${record.id}/schedule`,
                    {
                      method: 'PATCH',
                      body: JSON.stringify({
                        version: record.version,
                        expectedMinutes: minutes,
                        targetDate,
                      }),
                    },
                  ),
                );
                setNotice('Đã cập nhật lịch khuyến nghị.');
              })
            }
          >
            Lưu lịch
          </button>
        </section>
      )}
      {record?.status === 'READY' && (
        <section className="space-y-2 border border-ink/30 p-3">
          <h3 className="font-bold">Nội dung chuẩn bị gửi</h3>
          <p>
            {record.student.fullName} · {record.topic.name} · {record.expectedMinutes} phút · Mục
            tiêu {record.targetDate}
          </p>
          <p>
            {record.quizMode === 'CUSTOM'
              ? `Quiz tự tạo · ${record.customQuiz.questions.length} câu`
              : record.quizMode === 'LESSON'
                ? `Quiz bài học · ${lesson?.quiz?.questionCount ?? '—'} câu`
                : 'Tự luyện'}
          </p>
        </section>
      )}
      <div className="flex flex-wrap gap-2">
        {editable && (
          <button
            type="button"
            className={`${practiceButton} bg-accent`}
            disabled={busy || !studentId || !topicId}
            onClick={() => void action(saveDraft)}
          >
            {busy ? 'Đang lưu…' : analysisRef && !reportId ? 'Lưu báo cáo và lưu nháp' : 'Lưu nháp'}
          </button>
        )}
        {editable && (
          <button
            type="button"
            className={practiceButton}
            disabled={busy || !studentId || !topicId}
            onClick={() =>
              void action(async () => {
                const row = await saveDraft();
                saved(
                  await apiRequest<TeacherPractice>(`${base}/practice-recommendations/${row.id}`, {
                    method: 'PATCH',
                    body: JSON.stringify({ version: row.version, status: 'READY' }),
                  }),
                );
                setNotice('Đã hoàn tất nội dung đề xuất.');
              })
            }
          >
            Hoàn tất đề xuất
          </button>
        )}
        {record?.status === 'READY' && (
          <>
            <button
              type="button"
              className={practiceButton}
              disabled={busy}
              onClick={() => void action(() => transition('DRAFT'))}
            >
              Chỉnh sửa bản nháp
            </button>
            <button
              type="button"
              className={`${practiceButton} bg-accent`}
              disabled={busy}
              onClick={() => {
                if (window.confirm('Gửi nội dung đã chuẩn bị cho sinh viên này?'))
                  void action(async () => {
                    const published = await apiRequest<TeacherPractice>(
                      `${base}/practice-recommendations/${record.id}/publish`,
                      { method: 'POST', body: JSON.stringify({ version: record.version }) },
                    );
                    saved(published);
                    onPublished(published);
                  });
              }}
            >
              Gửi cho sinh viên
            </button>
          </>
        )}
        <button
          type="button"
          className={practiceButton}
          disabled={busy}
          onClick={() => setPreview(true)}
        >
          Xem trước cho sinh viên
        </button>
      </div>
      {notice && <p role="status">{notice}</p>}
      {error && (
        <p role="alert" className="border-l-4 border-red-800 p-3">
          {error}
        </p>
      )}
    </section>
  );
}
