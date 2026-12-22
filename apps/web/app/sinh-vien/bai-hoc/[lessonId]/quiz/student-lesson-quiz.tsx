'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import type { components } from '@dacn/contracts';
import { apiRequest } from '../../../../auth/api';
import { StudentNavigation } from '../../../student-navigation';

type Quiz = components['schemas']['StudentQuizDto'];
type Attempt = components['schemas']['QuizAttemptResultDto'];

export function StudentLessonQuiz({ lessonId }: Readonly<{ lessonId: string }>) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const quiz = useQuery({ queryKey: ['student', 'lesson-quiz', lessonId], queryFn: () => apiRequest<Quiz>('/student/lessons/' + lessonId + '/quiz'), retry: false });
  const submit = useMutation({
    mutationFn: () => apiRequest<Attempt>('/student/quizzes/' + quiz.data!.id + '/attempts', {
      method: 'POST',
      body: JSON.stringify({ answers: Object.entries(answers).map(([questionId, optionId]) => ({ questionId, optionId })) }),
    }),
    onSuccess: async (attempt) => {
      await Promise.all(['dashboard', 'assessment-results', 'lessons', 'quiz-attempts'].map((key) => queryClient.invalidateQueries({ queryKey: ['student', key] })));
      router.push('/sinh-vien/bai-hoc/' + lessonId + '/ket-qua/' + attempt.id);
    },
  });
  const allAnswered = !!quiz.data?.questions.length && quiz.data.questions.every((question) => answers[question.id]);
  return <div className="grid w-full gap-8 px-5 py-8 sm:px-6 lg:grid-cols-[15rem_minmax(0,1fr)] lg:px-6">
    <StudentNavigation currentPath="/sinh-vien/bai-hoc" />
    <section aria-labelledby="quiz-title" className="min-w-0">
      {quiz.isPending && <p role="status" className="border border-ink bg-white p-5">Đang tải Quiz…</p>}
      {quiz.isError && <div role="alert" className="border border-ink bg-white p-5"><p>Không thể tải Quiz.</p><Link className="mt-3 inline-block underline" href={'/sinh-vien/bai-hoc/' + lessonId}>Quay lại bài học</Link></div>}
      {quiz.data && <>
        <header className="border-b border-ink pb-6"><p className="text-sm font-bold uppercase tracking-widest text-teal">Bài học</p><h1 id="quiz-title" className="mt-2 text-3xl font-bold sm:text-4xl">{quiz.data.title}</h1></header>
        <form className="mt-6 grid max-w-3xl gap-5" onSubmit={(event) => { event.preventDefault(); if (allAnswered && !submit.isPending) submit.mutate(); }}>
          {quiz.data.questions.map((question, index) => <fieldset key={question.id} className="grid gap-3 border border-ink bg-white p-5">
            <legend className="px-2 font-bold">{index + 1}. {question.prompt}</legend>
            {question.options.map((option) => <label key={option.id} className="flex min-h-11 cursor-pointer items-center gap-3 border border-ink/30 p-3">
              <input type="radio" name={question.id} value={option.id} checked={answers[question.id] === option.id} onChange={() => setAnswers((current) => ({ ...current, [question.id]: option.id }))} />
              <span>{option.label}</span>
            </label>)}
          </fieldset>)}
          {submit.isError && <p role="alert">Không thể nộp Quiz. Kết quả chưa được ghi nhận; hãy thử lại.</p>}
          <div className="flex flex-wrap gap-3">
            <button type="submit" disabled={!allAnswered || submit.isPending} className="min-h-11 border border-ink bg-accent px-4 py-2 font-semibold hover:bg-teal hover:text-white disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2">{submit.isPending ? 'Đang chấm bài…' : 'Nộp Quiz'}</button>
            <Link href={'/sinh-vien/bai-hoc/' + lessonId} className="inline-flex min-h-11 items-center border border-ink px-4 py-2 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2">Quay lại bài học</Link>
          </div>
        </form>
      </>}
    </section>
  </div>;
}
