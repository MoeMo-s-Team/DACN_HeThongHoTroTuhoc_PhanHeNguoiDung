import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { components } from '@dacn/contracts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiRequest } from '../../auth/api';
import { StudentQuizHistory } from './student-quiz-history';

vi.mock('../../auth/api', () => ({ apiRequest: vi.fn() }));
vi.mock('../student-navigation', () => ({ StudentNavigation: ({ currentPath }: { currentPath: string }) => <nav>{currentPath}</nav> }));

type History = components['schemas']['StudentQuizAttemptHistoryResponseDto'];
const history: History = {
  lessons: [{ id: 'lesson-1', title: 'Câu lệnh SELECT' }, { id: 'lesson-2', title: 'JOIN' }],
  items: [
    { id: 'attempt-2', lessonId: 'lesson-1', lessonTitle: 'Câu lệnh SELECT', attemptNumber: 2, score: 90, submittedAt: '2026-12-22T12:30:00.000Z', classification: 'GOOD' },
    { id: 'attempt-1', lessonId: 'lesson-1', lessonTitle: 'Câu lệnh SELECT', attemptNumber: 1, score: 60, submittedAt: '2026-12-21T12:30:00.000Z', classification: 'NEEDS_REINFORCEMENT' },
  ],
};

function renderHistory() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={queryClient}><StudentQuizHistory /></QueryClientProvider>);
}

describe('StudentQuizHistory', () => {
  beforeEach(() => vi.mocked(apiRequest).mockReset());
  afterEach(cleanup);

  it('renders newest-first attempts with the existing result links', async () => {
    vi.mocked(apiRequest).mockResolvedValue(history);
    renderHistory();

    const rows = await screen.findAllByRole('listitem');
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent('Lần 2');
    expect(rows[0]).toHaveTextContent('Câu lệnh SELECT');
    expect(rows[0]).toHaveTextContent(new Date(history.items[0].submittedAt).toLocaleString('vi-VN'));
    expect(rows[0]).toHaveTextContent('90%');
    expect(rows[0]).toHaveTextContent('Tốt');
    expect(rows[1]).toHaveTextContent('Lần 1');
    expect(screen.getAllByRole('link', { name: 'Xem kết quả' })[0]).toHaveAttribute('href', '/sinh-vien/bai-hoc/lesson-1/ket-qua/attempt-2');
  });

  it('applies lesson, local date range, and classification filters', async () => {
    vi.mocked(apiRequest).mockResolvedValue(history);
    renderHistory();
    await screen.findAllByRole('listitem');

    fireEvent.change(screen.getByLabelText('Bài học'), { target: { value: 'lesson-1' } });
    fireEvent.change(screen.getByLabelText('Từ ngày'), { target: { value: '2026-12-21' } });
    fireEvent.change(screen.getByLabelText('Đến ngày'), { target: { value: '2026-12-22' } });
    fireEvent.change(screen.getByLabelText('Mức kết quả'), { target: { value: 'GOOD' } });
    fireEvent.click(screen.getByRole('button', { name: 'Áp dụng bộ lọc' }));

    await waitFor(() => expect(apiRequest).toHaveBeenCalledTimes(2));
    const requestPath = vi.mocked(apiRequest).mock.calls[1][0];
    const params = new URL(requestPath, 'http://local').searchParams;
    expect(params.get('lessonId')).toBe('lesson-1');
    expect(params.get('submittedFrom')).toBe(new Date('2026-12-21T00:00:00').toISOString());
    expect(params.get('submittedTo')).toBe(new Date('2026-12-22T23:59:59.999').toISOString());
    expect(params.get('classification')).toBe('GOOD');
  });

  it('rejects a reversed date range without sending another request', async () => {
    vi.mocked(apiRequest).mockResolvedValue(history);
    renderHistory();
    await screen.findAllByRole('listitem');
    const requestCount = vi.mocked(apiRequest).mock.calls.length;

    fireEvent.change(screen.getByLabelText('Từ ngày'), { target: { value: '2026-12-22' } });
    fireEvent.change(screen.getByLabelText('Đến ngày'), { target: { value: '2026-12-21' } });
    fireEvent.click(screen.getByRole('button', { name: 'Áp dụng bộ lọc' }));

    expect(screen.getByRole('alert')).toHaveTextContent('Ngày bắt đầu không được sau ngày kết thúc.');
    expect(apiRequest).toHaveBeenCalledTimes(requestCount);
  });

  it('clears applied filters and restores the full history request', async () => {
    vi.mocked(apiRequest).mockResolvedValue(history);
    renderHistory();
    await screen.findAllByRole('listitem');
    fireEvent.change(screen.getByLabelText('Bài học'), { target: { value: 'lesson-1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Áp dụng bộ lọc' }));
    await waitFor(() => expect(apiRequest).toHaveBeenCalledTimes(2));

    fireEvent.click(screen.getByRole('button', { name: 'Xóa bộ lọc' }));

    await waitFor(() => expect(apiRequest).toHaveBeenCalledTimes(3));
    expect(vi.mocked(apiRequest).mock.calls[2][0]).toBe('/student/quiz-attempts');
    expect(screen.getByLabelText('Bài học')).toHaveValue('');
  });

  it('distinguishes no attempts from no matches and keeps all lesson options', async () => {
    vi.mocked(apiRequest).mockResolvedValueOnce({ items: [], lessons: [] }).mockResolvedValueOnce(history).mockResolvedValueOnce({ items: [], lessons: history.lessons });
    const { unmount } = renderHistory();
    expect(await screen.findByText('Chưa có lượt làm Quiz.')).toBeInTheDocument();
    unmount();

    renderHistory();
    await screen.findByRole('option', { name: 'Câu lệnh SELECT' });
    fireEvent.change(screen.getByLabelText('Bài học'), { target: { value: 'lesson-1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Áp dụng bộ lọc' }));
    expect(await screen.findByText('Không có lượt làm Quiz phù hợp với bộ lọc.')).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'JOIN' })).toBeInTheDocument();
  });

  it('offers retry after a history request fails', async () => {
    vi.mocked(apiRequest).mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(history);
    renderHistory();
    fireEvent.click(await screen.findByRole('button', { name: 'Thử lại' }));
    expect(await screen.findAllByRole('listitem')).toHaveLength(2);
  });
});
