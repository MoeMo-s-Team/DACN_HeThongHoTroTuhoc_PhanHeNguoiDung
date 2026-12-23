import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiRequest } from '../auth/api';
import { TeacherPractice } from '../practice/practice-ui';
import { PracticeForm } from './practice-form';
import { StudentPracticeDetail } from '../sinh-vien/de-xuat-luyen-tap/[recommendationId]/student-practice-detail';

vi.mock('../auth/api', async (original) => ({ ...await original<object>(), apiRequest: vi.fn() }));
const original = {
  id: 'rec', classId: 'class', studentId: 'student', topicId: 'topic', lessonId: 'lesson', selectedQuizId: 'quiz',
  quizMode: 'LESSON', title: 'Ôn vòng lặp', instructions: 'Đọc tài liệu rồi tự luyện.', expectedMinutes: 30,
  targetDate: '2027-01-10', status: 'DRAFT', version: 1, createdAt: '2026-12-23T00:00:00Z', updatedAt: '2026-12-23T00:00:00Z',
  publishedAt: null, completedAt: null, sourceReportId: null, recommendationIndex: null, latestScore: null,
  teacher: { id: 'teacher', fullName: 'Giáo viên' }, student: { id: 'student', fullName: 'Học sinh' },
  topic: { id: 'topic', name: 'Vòng lặp', course: { id: 'course', name: 'Lập trình' } },
  attachment: { filename: 'on-tap.pdf', size: 100 }, customQuiz: { title: 'Quiz riêng', questions: [] },
} as TeacherPractice;
let row: TeacherPractice;
const onSaved = vi.fn();
function mount(element: React.ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(<QueryClientProvider client={client}>{element}</QueryClientProvider>);
}
function form() {
  return mount(<PracticeForm classId="class" initial={row} onSaved={onSaved} onPublished={vi.fn()} onClose={vi.fn()} />);
}
beforeEach(() => {
  vi.clearAllMocks();
  HTMLDialogElement.prototype.close = vi.fn();
  HTMLDialogElement.prototype.showModal = vi.fn();
  row = { ...original };
  vi.mocked(apiRequest).mockImplementation(async (path, options) => {
    if (path.endsWith('/students')) return { items: [{ student: row.student }] } as never;
    if (path.includes('practice-resources/lessons')) return { id: 'lesson', title: 'Bài học cũ', theoryContent: '', exampleContent: '', quiz: { id: 'quiz', title: 'Quiz bài học', questionCount: 1 } } as never;
    if (path.includes('practice-resources')) return { topics: [row.topic], items: [], meta: { totalPages: 1 } } as never;
    if (path.includes('quiz-attempts')) return { items: [], meta: { total: 0, totalPages: 0 } } as never;
    if (options?.method === 'PATCH') { row = { ...row, ...JSON.parse(options.body as string), version: row.version + 1 }; }
    return row as never;
  });
});
afterEach(cleanup);

describe('Teacher practice isolation', () => {
  it('creates a draft from a saved report without an analysis reference or another AI call', async () => {
    mount(<PracticeForm classId="class" ai={{ reportId: 'report-1', index: 2, title: 'Review SQL', description: 'Practice JOIN' }} onSaved={onSaved} onPublished={vi.fn()} onClose={vi.fn()} />);
    await screen.findByRole('option', { name: 'Lập trình · Vòng lặp' });
    fireEvent.change(screen.getByLabelText('Sinh viên'), { target: { value: 'student' } });
    fireEvent.change(screen.getByLabelText('Chủ đề'), { target: { value: 'topic' } });
    expect(screen.getByLabelText('Tiêu đề')).toHaveValue('Review SQL');
    expect(screen.getByText('Practice JOIN')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: /^Lưu nháp$/ }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    const post = vi.mocked(apiRequest).mock.calls.find(([, options]) => options?.method === 'POST');
    expect(JSON.parse(post![1]!.body as string)).toMatchObject({ sourceReportId: 'report-1', recommendationIndex: 2, title: 'Review SQL', studentId: 'student', topicId: 'topic' });
    expect(vi.mocked(apiRequest).mock.calls.some(([path]) => path.endsWith('/analysis') || path.endsWith('/analysis-reports'))).toBe(false);
  });
  it('keeps topic selection but removes lesson quiz choice and saves explicit cleared references', async () => {
    form();
    await screen.findByRole('option', { name: 'Lập trình · Vòng lặp' });
    expect(screen.queryByRole('option', { name: 'Dùng quiz của bài học' })).not.toBeInTheDocument();
    expect(screen.getByLabelText('Quiz luyện tập')).toHaveValue('NONE');
    expect(screen.getByText(/liên kết bài học.*ngừng hỗ trợ/i)).toBeVisible();
    expect(vi.mocked(apiRequest).mock.calls.some(([path]) => path.includes('/practice-resources/lessons/'))).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: /^Lưu nháp$/ }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    const call = vi.mocked(apiRequest).mock.calls.find(([, options]) => options?.method === 'PATCH');
    expect(JSON.parse(call![1]!.body as string)).toMatchObject({ quizMode: 'NONE', lessonId: null, selectedQuizId: null });
  });
  it('does not publish legacy READY until explicitly converted and keeps the draft escape', async () => {
    row.status = 'READY';
    form();
    expect(screen.getByRole('button', { name: 'Gửi cho sinh viên' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Chỉnh sửa bản nháp' }));
    await waitFor(() => expect(screen.getByRole('button', { name: /^Lưu nháp$/ })).toBeEnabled());
    expect(row).toMatchObject({ status: 'DRAFT', quizMode: 'LESSON' });
    fireEvent.click(screen.getByRole('button', { name: 'Hoàn tất đề xuất' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Gửi cho sinh viên' })).toBeEnabled());
    expect(row).toMatchObject({ status: 'READY', quizMode: 'NONE', lessonId: null, selectedQuizId: null });
  });
  it('keeps legacy published preview free of lesson navigation/history and retains PDF', async () => {
    row.status = 'PUBLISHED'; row.publishedAt = row.createdAt;
    form();
    expect(screen.queryByRole('region', { name: 'Lịch sử làm quiz' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Xem trước cho sinh viên' }));
    expect(screen.queryByText(/Xem bài học/)).not.toBeInTheDocument();
    expect(screen.getByText(/liên kết bài học.*ngừng hỗ trợ/i)).toBeVisible();
    expect(screen.getByRole('button', { name: /on-tap.pdf/ })).toBeVisible();
  });
  it('shows the isolated score meaning for a custom quiz', async () => {
    row.quizMode = 'CUSTOM'; row.lessonId = null; row.selectedQuizId = null;
    form();
    expect(screen.getByText('Điểm luyện tập không tính vào điểm chủ đề.')).toBeVisible();
    expect(screen.getByLabelText('Quiz luyện tập')).toHaveValue('CUSTOM');
  });
});

describe('Student practice isolation', () => {
  it.each(['LESSON', 'CUSTOM', 'NONE'])('never links to a lesson from legacy %s recommendations', async (quizMode) => {
    row.quizMode = quizMode as TeacherPractice['quizMode']; row.status = 'PUBLISHED';
    mount(<StudentPracticeDetail id="rec" />);
    await screen.findByText('Ôn vòng lặp');
    expect(screen.queryByRole('link', { name: 'Mở bài học' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Làm quiz của bài học' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Xác nhận đã luyện tập' })).toBeEnabled();
    expect(screen.getByRole('button', { name: /on-tap.pdf/ })).toBeVisible();
    if (quizMode === 'CUSTOM') expect(screen.getByText('Điểm luyện tập không tính vào điểm chủ đề.')).toBeVisible();
    if (quizMode === 'LESSON') expect(screen.getByText(/liên kết bài học.*ngừng hỗ trợ/i)).toBeVisible();
  });
});
