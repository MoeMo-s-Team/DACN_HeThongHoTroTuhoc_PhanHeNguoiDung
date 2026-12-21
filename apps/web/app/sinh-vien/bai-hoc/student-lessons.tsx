'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import type { components } from '@dacn/contracts';
import { apiRequest } from '../../auth/api';
import { StudentNavigation } from '../student-navigation';

type Lesson = components['schemas']['LessonSummaryDto'];

export function StudentLessons() {
  const [topic, setTopic] = useState('');
  const query = useQuery({ queryKey: ['student', 'lessons'], queryFn: () => apiRequest<{ items: Lesson[] }>('/student/lessons'), retry: false });
  const topics = [...new Map((query.data?.items ?? []).map((lesson) => [lesson.topic.id, lesson.topic])).values()];
  const lessons = (query.data?.items ?? []).filter((lesson) => !topic || lesson.topic.id === topic);
  return <div className="grid w-full gap-8 px-5 py-8 sm:px-6 lg:grid-cols-[15rem_minmax(0,1fr)] lg:px-6">
    <StudentNavigation currentPath="/sinh-vien/bai-hoc" />
    <section aria-labelledby="lessons-title" className="min-w-0">
      <header className="border-b border-ink pb-6">
        <p className="text-sm font-bold uppercase tracking-widest text-teal">Student · Học tập</p>
        <h1 id="lessons-title" className="mt-2 text-3xl font-bold sm:text-4xl">Bài học</h1>
        <p className="mt-3 max-w-2xl">Chọn bài học để đọc nội dung và tự kiểm tra kiến thức.</p>
      </header>
      {query.isPending && <p role="status" className="mt-6 border border-ink bg-white p-5">Đang tải bài học…</p>}
      {query.isError && <p role="alert" className="mt-6 border border-ink bg-white p-5">Không thể tải danh sách bài học.</p>}
      {query.data && <label className="mt-5 grid max-w-sm gap-2 font-semibold">Lọc theo chủ đề
        <select value={topic} onChange={(event) => setTopic(event.target.value)} className="min-h-11 border border-ink bg-white px-3 font-normal">
          <option value="">Tất cả chủ đề</option>{topics.map((item) => <option key={item.id} value={item.id}>{item.course.name} · {item.name}</option>)}
        </select>
      </label>}
      {query.data && (lessons.length ? <ul className="mt-6 grid gap-4 sm:grid-cols-2">
        {lessons.map((lesson) => <li key={lesson.id} className="grid content-start gap-3 border border-ink bg-white p-5">
          <p className="text-sm font-semibold text-teal">{lesson.topic.course.name} · {lesson.topic.name}</p>
          <h2 className="text-xl font-bold">{lesson.title}</h2>
          <p>{lesson.description}</p>
          <p className="text-sm">{lesson.expectedMinutes ? lesson.expectedMinutes + ' phút' : 'Thời lượng linh hoạt'} · {lesson.status === 'COMPLETED' ? 'Đã làm quiz · ' + lesson.lastScore + '%' : 'Chưa làm quiz'}</p>
          <Link href={'/sinh-vien/bai-hoc/' + lesson.id} className="inline-flex min-h-11 w-fit items-center border border-ink bg-accent px-4 py-2 font-semibold hover:bg-teal hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2">Vào học</Link>
        </li>)}
      </ul> : <p className="mt-6">{query.data.items.length ? 'Không có bài học trong chủ đề này.' : 'Hiện chưa có bài học được phát hành.'}</p>)}
    </section>
  </div>;
}
