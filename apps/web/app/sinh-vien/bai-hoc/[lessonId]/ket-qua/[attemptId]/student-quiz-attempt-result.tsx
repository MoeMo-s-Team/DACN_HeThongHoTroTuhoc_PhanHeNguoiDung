'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import type { components } from '@dacn/contracts';
import { apiRequest } from '../../../../../auth/api';
import { StudentNavigation } from '../../../../student-navigation';

type Attempt = components['schemas']['QuizAttemptDetailDto'];

export function StudentQuizAttemptResult({ lessonId, attemptId }: Readonly<{ lessonId: string; attemptId: string }>) {
  const query = useQuery({ queryKey: ['student', 'quiz-attempt', attemptId], queryFn: () => apiRequest<Attempt>('/student/quiz-attempts/' + attemptId), retry: false });
  return <div className="grid w-full gap-8 px-5 py-8 sm:px-6 lg:grid-cols-[15rem_minmax(0,1fr)] lg:px-6">
    <StudentNavigation currentPath="/sinh-vien/bai-hoc" />
    <section aria-labelledby="attempt-title" className="min-w-0">
      {query.isPending && <p role="status" className="border border-ink bg-white p-5">Đang tải kết quả…</p>}
      {query.isError && <p role="alert" className="border border-ink bg-white p-5">Không thể tải kết quả này.</p>}
      {query.data && <>
        <header className="border-b border-ink pb-6">
          <p className="text-sm font-bold uppercase tracking-widest text-teal">{query.data.lesson.title}</p>
          <h1 id="attempt-title" className="mt-2 text-3xl font-bold sm:text-4xl">Kết quả Quiz</h1>
          <p className="mt-3">{query.data.correctAnswers}/{query.data.totalQuestions} câu đúng · Điểm {query.data.score}%</p>
          <p className="mt-2 border-l-4 border-teal bg-white p-3">Năng lực chủ đề sau Quiz: {query.data.topicMastery.score}% · {query.data.topicMastery.classification}
            {query.data.topicMastery.quizzedLessons !== null && ` · Độ bao phủ ${query.data.topicMastery.quizzedLessons}/${query.data.topicMastery.totalLessons} bài`}</p>
          <p className="mt-1 text-sm">Nộp lúc {new Date(query.data.submittedAt).toLocaleString('vi-VN')}</p>
        </header>
        <ol className="mt-6 grid max-w-3xl gap-4">
          {query.data.review.map((item, index) => <li key={item.questionId} className="grid gap-2 border border-ink bg-white p-5">
            <h2 className="font-bold">{index + 1}. {item.prompt}</h2>
            <p className={item.isCorrect ? 'text-teal' : 'text-red-800'}>{item.isCorrect ? 'Đúng' : 'Chưa đúng'} · Bạn chọn: {item.selectedOptionLabel}</p>
            {!item.isCorrect && <p>Đáp án đúng: {item.correctOptionLabel}</p>}
            <p className="text-sm">{item.explanation}</p>
          </li>)}
        </ol>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href={'/sinh-vien/bai-hoc/' + lessonId} className="inline-flex min-h-11 items-center border border-ink px-4 py-2 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2">Quay lại bài học</Link>
          <Link href={'/sinh-vien/bai-hoc/' + lessonId + '/quiz'} className="inline-flex min-h-11 items-center border border-ink bg-accent px-4 py-2 font-semibold hover:bg-teal hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2">Làm lại Quiz</Link>
        </div>
      </>}
    </section>
  </div>;
}
