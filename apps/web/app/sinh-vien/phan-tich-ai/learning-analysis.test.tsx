import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiRequest } from '../../auth/api';
import { LearningAnalysis } from './learning-analysis';

vi.mock('../../auth/api', () => ({ apiRequest: vi.fn() }));
vi.mock('../../auth/auth-context', () => ({ useAuth: () => ({ logout: vi.fn() }) }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: vi.fn() }) }));

function renderPage() {
  return render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}>
    <LearningAnalysis />
  </QueryClientProvider>);
}

describe('LearningAnalysis', () => {
  beforeEach(() => vi.mocked(apiRequest).mockReset());
  afterEach(() => { cleanup(); sessionStorage.clear(); });

  it('sends a request through NestJS and renders validated AI insights', async () => {
    vi.mocked(apiRequest).mockImplementation(async (path, options) => {
      if (path === '/student/assessment-results') return { items: [{ topic: { id: 'topic-1', name: 'Cây' }, score: 58, classification: 'PRIORITY', evaluatedAt: '2098-01-01T00:00:00.000Z' }] } as never;
      if (path === '/student/progress') return { hasCurrentPlan: true, metrics: { completedTasks: 2, totalTasks: 4, completionPercentage: 50, actualProgress: 45, expectedProgress: 60, overdueTasks: 1, slowProgress: true } } as never;
      if (path === '/student/ai/learning-analysis') return { summary: 'Bạn đã có nền tảng ban đầu.', suggestions: ['Ôn cây bằng ví dụ nhỏ.'], strengths: ['Mảng'], areasToImprove: ['Cây'], priorityTopics: [{ topicId: 'topic-1', topicName: 'Cây', reason: 'Kết quả đánh giá thuộc nhóm cần ưu tiên.' }], reasons: ['Bạn đã có nền tảng ban đầu.', 'Ôn cây bằng ví dụ nhỏ.'] } as never;
      if (path == null) return { items: [] } as never;
      throw new Error(`Unexpected request ${JSON.stringify([path, options])}`);
    });
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Phân tích bằng AI' }));
    expect(await screen.findByText('Bạn đã có nền tảng ban đầu.')).toBeInTheDocument();
    expect(screen.getByText('Ôn cây bằng ví dụ nhỏ.')).toBeInTheDocument();
    expect(screen.getByText('Đã hoàn thành: 2/4 nhiệm vụ (50.0%)')).toBeInTheDocument();
    expect(screen.getByText('Tiến độ hiện thấp hơn mức dự kiến.')).toBeInTheDocument();
    expect(screen.getByText('Chủ đề ưu tiên').closest('article')).toHaveTextContent('Kết quả đánh giá thuộc nhóm cần ưu tiên.');
    expect(apiRequest).toHaveBeenCalledWith('/student/ai/learning-analysis', expect.objectContaining({ method: 'POST' }));
  });

  it('does not round a score across its backend classification threshold', async () => {
    vi.mocked(apiRequest).mockImplementation(async (path) => path === '/student/progress'
      ? { hasCurrentPlan: false, metrics: null } as never
      : { items: [
        { topic: { id: 'topic-priority', name: 'JavaScript' }, score: 59.99999999999999, classification: 'PRIORITY', evaluatedAt: '2098-01-01T00:00:00.000Z' },
        { topic: { id: 'topic-needs', name: 'Testing' }, score: 79.99999999999999, classification: 'NEEDS_REINFORCEMENT', evaluatedAt: '2098-01-01T00:00:00.000Z' },
        { topic: { id: 'topic-good', name: 'Database/API' }, score: 80, classification: 'GOOD', evaluatedAt: '2098-01-01T00:00:00.000Z' },
      ] } as never);

    renderPage();

    expect(await screen.findByText('JavaScript · < 60 · Cần ưu tiên')).toBeInTheDocument();
    expect(screen.getByText('Chưa có kế hoạch học tập hiện tại để tính tiến độ.')).toBeInTheDocument();
    expect(screen.getByText('Testing · < 80 · Cần củng cố')).toBeInTheDocument();
    expect(screen.getByText('Database/API · 80.0 · Tốt')).toBeInTheDocument();
  });
});
