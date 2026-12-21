'use client';

import { useRef, useState } from 'react';
import type { components } from '@dacn/contracts';
import { apiDownload } from '../auth/api';

export type TeacherPractice = components['schemas']['PracticeTeacherViewDto'];
export type StudentPractice = components['schemas']['PracticeStudentViewDto'];
export type PracticeQuiz = components['schemas']['PracticeQuizDto'];
export type StudentQuiz = components['schemas']['PracticeStudentQuizDto'];
export type PracticeAnswer = components['schemas']['PracticeAnswerDto'];
export type PracticeGrade = components['schemas']['PracticeGradeDto'];
export const practiceInput =
  'min-h-11 w-full border border-ink bg-white px-3 py-2 focus-visible:outline-2 focus-visible:outline-offset-2';
export const practiceButton =
  'min-h-11 border border-ink px-4 py-2 text-sm font-semibold hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50';
export const practiceStatus: Record<string, string> = {
  DRAFT: 'Bản nháp',
  READY: 'Đã chuẩn bị',
  PUBLISHED: 'Đã gửi',
};
export function errorText(error: unknown): string {
  return error instanceof Error ? error.message : 'Không thể xử lý. Vui lòng thử lại.';
}

export function QuizPlayer({
  quiz,
  grade,
  preview = false,
}: Readonly<{
  quiz: StudentQuiz;
  grade: (answers: PracticeAnswer[], requestId: string) => Promise<PracticeGrade>;
  preview?: boolean;
}>) {
  const [answers, setAnswers] = useState<Record<string, string[]>>({});
  const [result, setResult] = useState<PracticeGrade>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const request = useRef<{ signature: string; id: string } | undefined>(undefined);
  async function submit() {
    const values = quiz.questions.map((q) => ({
      questionId: q.id,
      optionIds: answers[q.id] ?? [],
    }));
    const signature = JSON.stringify(values);
    if (request.current?.signature !== signature)
      request.current = { signature, id: crypto.randomUUID() };
    setBusy(true);
    setError('');
    try {
      setResult(await grade(values, request.current.id));
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="space-y-4 border border-ink bg-white p-4">
      <h3 className="text-lg font-bold">{quiz.title || 'Quiz luyện tập'}</h3>
      {result ? (
        <>
          <p role="status" className="font-bold">
            {result.score}/100 · {result.correctAnswers}/{result.totalQuestions} câu đúng
          </p>
          {result.review.map((q, i) => (
            <article key={q.id ?? i} className="border border-ink/30 p-3">
              <p className="font-semibold">
                {i + 1}. {q.prompt} · {q.isCorrect ? 'Đúng' : 'Chưa đúng'}
              </p>
              <p>
                Đã chọn: {q.selectedOptionIds.join(', ')} · Đáp án: {q.correctOptionIds.join(', ')}
              </p>
              <p className="mt-2 whitespace-pre-wrap">{q.explanation}</p>
            </article>
          ))}
          <button
            type="button"
            className={practiceButton}
            onClick={() => {
              setAnswers({});
              setResult(undefined);
              request.current = undefined;
            }}
          >
            {preview ? 'Làm thử lại' : 'Làm lại quiz'}
          </button>
        </>
      ) : (
        <>
          {quiz.questions.map((q, i) => (
            <fieldset key={q.id} disabled={busy} className="space-y-2 border border-ink/30 p-3">
              <legend className="break-words font-semibold">
                {i + 1}. {q.prompt || 'Câu hỏi đang soạn'}
              </legend>
              <p id={`help-${q.id}`} className="text-sm text-ink/70">
                {q.type === 'MULTIPLE'
                  ? 'Câu hỏi có nhiều đáp án đúng. Chọn tất cả đáp án đúng.'
                  : 'Chọn một đáp án đúng.'}
              </p>
              {q.options.map((option) => (
                <label
                  key={option.id}
                  className="flex min-h-11 cursor-pointer items-center gap-3 border border-ink/20 px-3 py-2"
                >
                  <input
                    type={q.type === 'MULTIPLE' ? 'checkbox' : 'radio'}
                    name={`question-${q.id}`}
                    aria-describedby={`help-${q.id}`}
                    checked={(answers[q.id] ?? []).includes(option.id)}
                    onChange={(event) =>
                      setAnswers((old) => ({
                        ...old,
                        [q.id]:
                          q.type === 'SINGLE'
                            ? [option.id]
                            : event.target.checked
                              ? [...(old[q.id] ?? []), option.id]
                              : (old[q.id] ?? []).filter((id) => id !== option.id),
                      }))
                    }
                  />
                  <span className="break-words">
                    {option.id}. {option.text}
                  </span>
                </label>
              ))}
            </fieldset>
          ))}
          <button
            type="button"
            className={`${practiceButton} bg-accent`}
            disabled={
              busy || !quiz.questions.length || quiz.questions.some((q) => !answers[q.id]?.length)
            }
            onClick={() => void submit()}
          >
            {busy ? 'Đang chấm…' : preview ? 'Chấm thử' : 'Nộp quiz'}
          </button>
        </>
      )}
      {error && (
        <p role="alert" className="text-red-800">
          {error}
        </p>
      )}
    </section>
  );
}

export function PracticeDownload({ path, filename }: Readonly<{ path: string; filename: string }>) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <div>
      <button
        type="button"
        className={practiceButton}
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError('');
          try {
            await apiDownload(path, filename);
          } catch (e) {
            setError(errorText(e));
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? 'Đang tải…' : `Tải PDF · ${filename}`}
      </button>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
