'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import type { components } from '@dacn/contracts';
import { apiRequest } from '../../../auth/api';
import { StudentNavigation } from '../../student-navigation';

type Lesson = components['schemas']['StudentLessonDetailDto'];

export function StudentLessonDetail({ lessonId }: Readonly<{ lessonId: string }>) {
  const query = useQuery({ queryKey: ['student', 'lesson', lessonId], queryFn: () => apiRequest<Lesson>('/student/lessons/' + lessonId), retry: false });
  return <div className="grid w-full gap-8 px-5 py-8 sm:px-6 lg:grid-cols-[15rem_minmax(0,1fr)] lg:px-6">
    <StudentNavigation currentPath="/sinh-vien/bai-hoc" />
    <section aria-labelledby="lesson-title" className="min-w-0">
      {query.isPending && <p role="status" className="border border-ink bg-white p-5">Đang tải bài học…</p>}
      {query.isError && <div role="alert" className="border border-ink bg-white p-5"><p>Không thể tải bài học này.</p><Link className="mt-3 inline-block underline" href="/sinh-vien/bai-hoc">Quay lại danh sách bài học</Link></div>}
      {query.data && <>
        <header className="border-b border-ink pb-6">
          <p className="text-sm font-bold uppercase tracking-widest text-teal">{query.data.topic.course.name} · {query.data.topic.name}</p>
          <h1 id="lesson-title" className="mt-2 text-3xl font-bold sm:text-4xl">{query.data.title}</h1>
          <p className="mt-3 max-w-2xl">{query.data.description}</p>
          {query.data.expectedMinutes && <p className="mt-2 text-sm">Thời lượng dự kiến: {query.data.expectedMinutes} phút</p>}
        </header>
        <article className="mt-6 grid max-w-3xl gap-6">
          <section><h2 className="text-xl font-bold">Lý thuyết</h2><p className="mt-2 whitespace-pre-line leading-7">{query.data.theoryContent}</p></section>
          <section><h2 className="text-xl font-bold">Ví dụ</h2><pre className="mt-2 overflow-x-auto border border-ink bg-white p-4 text-sm leading-6"><code>{query.data.exampleContent}</code></pre></section>
          {query.data.practiceGuide && <section><h2 className="text-xl font-bold">Thực hành</h2><p className="mt-2 leading-7">{query.data.practiceGuide}</p></section>}
          {query.data.quiz && <div className="flex flex-wrap gap-3">
            <Link href={'/sinh-vien/bai-hoc/' + lessonId + '/quiz'} className="inline-flex min-h-11 items-center border border-ink bg-accent px-4 py-2 font-semibold hover:bg-teal hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2">Làm Quiz</Link>
            <Link href="/sinh-vien/bai-hoc" className="inline-flex min-h-11 items-center border border-ink px-4 py-2 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2">Danh sách bài học</Link>
          </div>}
          {!!query.data.quiz?.attempts.length && <section>
            <h2 className="text-xl font-bold">Lịch sử Quiz</h2>
            <ul className="mt-3 grid gap-2">{query.data.quiz.attempts.map((attempt, index) => <li key={attempt.id} className="flex flex-wrap items-center justify-between gap-3 border border-ink bg-white p-3">
              <span>Lần {query.data.quiz!.attempts.length - index} · {new Date(attempt.submittedAt).toLocaleString('vi-VN')} · {attempt.score}%</span>
              <Link className="min-h-11 content-center underline" href={'/sinh-vien/bai-hoc/' + lessonId + '/ket-qua/' + attempt.id}>Xem kết quả</Link>
            </li>)}</ul>
          </section>}
        </article>
      </>}
    </section>
  </div>;
}
