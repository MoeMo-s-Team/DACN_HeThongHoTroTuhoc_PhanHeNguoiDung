import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { components } from '@dacn/contracts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiRequest } from '../../auth/api';
import { AuthenticatedHome } from '../../auth/authenticated-home';
import { StudentDashboard } from './student-dashboard';

const auth = vi.hoisted(() => ({ logout: vi.fn(), replace: vi.fn() }));
vi.mock('../../auth/auth-context', () => ({
  useAuth: () => ({
    user: { id: 'student-1', fullName: 'Student One', email: 'student@example.test', role: 'STUDENT', status: 'ACTIVE' },
    status: 'authenticated',
    logout: auth.logout,
    retry: vi.fn(),
    login: vi.fn(),
  }),
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: auth.replace }) }));
vi.mock('../../auth/api', () => ({ apiRequest: vi.fn() }));

type DashboardResponse = components['schemas']['StudentDashboardResponseDto'];

const response: DashboardResponse = {
  assessmentResults: [{
    topic: { id: 'topic-1', name: 'Algorithms' },
    score: 80,
    assessmentScore: 80,
    quizAverageScore: null,
    quizzedLessons: null,
    totalLessons: null,
    classification: 'GOOD',
    evaluatedAt: '2026-10-31T00:00:00.000Z',
  }],
  currentPlan: {
    id: 'plan-1',
    title: 'Weekly plan',
    goal: 'Review algorithms',
    status: 'ACTIVE',
    startDate: '2026-10-25T00:00:00.000Z',
    endDate: '2026-11-08T00:00:00.000Z',
  },
  progress: {
    completedTasks: 1,
    totalTasks: 2,
    completionPercentage: 50,
    actualProgress: 50,
    expectedProgress: 100,
    overdueTasks: 1,
    slowProgress: true,
  },
  nearDueTasks: [{
    id: 'task-near',
    topic: { id: 'topic-1', name: 'Algorithms' },
    lessonId: null,
    lessonTitle: null,
    title: 'Practice trees',
    goal: 'Understand binary trees',
    expectedMinutes: 45,
    dueDate: '2026-11-01T00:00:00.000Z',
    priority: 'HIGH',
    status: 'TODO',
    completedAt: null,
  }],
  overdueTaskItems: [{
    id: 'task-overdue',
    topic: { id: 'topic-1', name: 'Algorithms' },
    lessonId: null,
    lessonTitle: null,
    title: 'Review sorting',
    goal: 'Compare sorting algorithms',
    expectedMinutes: 30,
    dueDate: '2026-10-30T00:00:00.000Z',
    priority: 'MEDIUM',
    status: 'TODO',
    completedAt: null,
  }],
};

function renderDashboard() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={queryClient}>
    <AuthenticatedHome role="STUDENT"><StudentDashboard /></AuthenticatedHome>
  </QueryClientProvider>);
}

describe('StudentDashboard', () => {
  beforeEach(() => {
    auth.logout.mockReset();
    auth.replace.mockReset();
    vi.mocked(apiRequest).mockReset();
  });
  afterEach(cleanup);

  it('shows a loading state while dashboard data is requested', () => {
    vi.mocked(apiRequest).mockReturnValue(new Promise(() => {}));
    renderDashboard();
    expect(screen.getByRole('status')).toHaveTextContent('Đang tải tổng quan học tập');
  });

  it('shows a retry action after an API failure', async () => {
    vi.mocked(apiRequest).mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(response);
    renderDashboard();
    fireEvent.click(await screen.findByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByText('Weekly plan')).toBeInTheDocument();
  });

  it('shows empty and N/A states without fabricating scores or plan metrics', async () => {
    vi.mocked(apiRequest).mockResolvedValue({
      assessmentResults: [], currentPlan: null, progress: null, nearDueTasks: [], overdueTaskItems: [],
    });
    renderDashboard();
    expect(await screen.findByText('Chưa có kết quả học tập.')).toBeInTheDocument();
    expect(screen.getByText('Chưa có kế hoạch hiện tại.')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Hôm nay nên học gì?' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Tạo mục tiêu học tập' })).toHaveAttribute('href', '/sinh-vien/muc-tieu-hoc-tap');
    expect(screen.getAllByText('N/A').length).toBeGreaterThan(0);
    expect(screen.queryByText('0%')).not.toBeInTheDocument();
  });

  it('keeps results visible when the Student has no current StudyPlan', async () => {
    vi.mocked(apiRequest).mockResolvedValue({
      ...response, currentPlan: null, progress: null, nearDueTasks: [], overdueTaskItems: [],
    });
    renderDashboard();
    expect(await screen.findByText('Algorithms')).toBeInTheDocument();
    expect(screen.getByText('Tốt')).toBeInTheDocument();
    expect(screen.getByText('Chưa có kế hoạch hiện tại.')).toBeInTheDocument();
  });

  it('renders backend metrics, task lists, and Student navigation', async () => {
    vi.mocked(apiRequest).mockResolvedValue(response);
    renderDashboard();
    expect(await screen.findByText('Weekly plan')).toBeInTheDocument();
    expect(apiRequest).toHaveBeenCalledWith('/student/dashboard');
    expect(screen.getByText('50.0%')).toBeInTheDocument();
    expect(screen.getByText('1 / 2')).toBeInTheDocument();
    expect(screen.getByText('Practice trees')).toBeInTheDocument();
    expect(screen.getByText('Review sorting')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Kết quả học tập' })).toHaveAttribute('href', '/sinh-vien/ket-qua-hoc-tap');
    expect(screen.getByRole('link', { name: 'Nhiệm vụ' })).toHaveAttribute('href', '/sinh-vien/nhiem-vu');
    expect(screen.getByRole('link', { name: 'Tiến độ' })).toHaveAttribute('href', '/sinh-vien/tien-do');
    expect(screen.getByRole('region', { name: 'Cảnh báo chậm tiến độ' })).toBeInTheDocument();
  });

  it('shows the API PRIORITY classification with the Vietnamese label', async () => {
    vi.mocked(apiRequest).mockResolvedValue({
      ...response,
      assessmentResults: [{ ...response.assessmentResults[0], score: 0, classification: 'PRIORITY' }],
    });
    renderDashboard();
    expect(await screen.findByText('Cần ưu tiên')).toBeInTheDocument();
  });

  it('prioritizes an overdue task with its actual title', async () => {
    vi.mocked(apiRequest).mockResolvedValue(response);
    renderDashboard();
    const recommendation = await screen.findByRole('region', { name: 'Hôm nay nên học gì?' });
    expect(recommendation).toHaveTextContent('Review sorting');
    expect(screen.getByRole('link', { name: 'Xử lý nhiệm vụ quá hạn' })).toHaveAttribute('href', '/sinh-vien/nhiem-vu');
  });

  it('recommends the nearest upcoming task when none is overdue', async () => {
    vi.mocked(apiRequest).mockResolvedValue({ ...response, overdueTaskItems: [] });
    renderDashboard();
    const recommendation = await screen.findByRole('region', { name: 'Hôm nay nên học gì?' });
    expect(recommendation).toHaveTextContent('Practice trees');
    expect(screen.getByRole('link', { name: 'Xem nhiệm vụ ưu tiên' })).toHaveAttribute('href', '/sinh-vien/nhiem-vu');
  });

  it('celebrates a completed plan and points to weak topics when available', async () => {
    vi.mocked(apiRequest).mockResolvedValue({
      ...response,
      currentPlan: { ...response.currentPlan!, status: 'COMPLETED' },
      progress: { ...response.progress!, completedTasks: 2, totalTasks: 2, overdueTasks: 0 },
      overdueTaskItems: [], nearDueTasks: [],
      assessmentResults: [
        { ...response.assessmentResults[0], topic: { id: 'topic-1', name: 'Algorithms' }, score: 72, classification: 'NEEDS_REINFORCEMENT' },
        { ...response.assessmentResults[0], topic: { id: 'topic-2', name: 'Databases' }, score: 45, classification: 'PRIORITY' },
      ],
    });
    renderDashboard();
    const recommendation = await screen.findByRole('region', { name: 'Hôm nay nên học gì?' });
    expect(recommendation).toHaveTextContent('Chúc mừng');
    expect(recommendation).toHaveTextContent('Databases');
    expect(recommendation).toHaveTextContent('45');
    expect(recommendation).toHaveTextContent('Cần ưu tiên');
    expect(screen.getByRole('link', { name: 'Xem chủ đề cần củng cố' })).toHaveAttribute('href', '/sinh-vien/ket-qua-hoc-tap');
  });

  it('suggests a new plan after all tasks are complete and no weak topic is recorded', async () => {
    vi.mocked(apiRequest).mockResolvedValue({
      ...response,
      progress: { ...response.progress!, completedTasks: 2, totalTasks: 2, overdueTasks: 0 },
      overdueTaskItems: [], nearDueTasks: [],
    });
    renderDashboard();
    expect(await screen.findByRole('link', { name: 'Tạo kế hoạch mới' })).toHaveAttribute('href', '/sinh-vien/muc-tieu-hoc-tap');
  });

  it('places the recommendation before metrics on mobile and preserves desktop order', async () => {
    vi.mocked(apiRequest).mockResolvedValue(response);
    renderDashboard();
    await screen.findByRole('region', { name: 'Hôm nay nên học gì?' });
    const metrics = screen.getByRole('region', { name: 'Chỉ số học tập' });
    const recommendation = screen.getByRole('region', { name: 'Hôm nay nên học gì?' });
    expect(recommendation.compareDocumentPosition(metrics) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(recommendation).toHaveClass('order-first', 'lg:order-2');
    expect(metrics).toHaveClass('order-none', 'lg:order-1');
  });

  it('retains logout when AuthenticatedHome renders Student children', async () => {
    vi.mocked(apiRequest).mockReturnValue(new Promise(() => {}));
    auth.logout.mockResolvedValue(undefined);
    renderDashboard();
    fireEvent.click(screen.getByRole('button', { name: 'Đăng xuất' }));
    await waitFor(() => expect(auth.logout).toHaveBeenCalledOnce());
    expect(auth.replace).toHaveBeenCalledWith('/dang-nhap');
  });

  it('renders priority badges on their own row rather than sharing a row with the task title', async () => {
    vi.mocked(apiRequest).mockResolvedValue(response);
    renderDashboard();
    expect(await screen.findByText('Weekly plan')).toBeInTheDocument();
    const heading = screen.getByRole('heading', { name: 'Review sorting' });
    const priorityBadge = screen.getByText('Ưu tiên Trung bình');
    expect(priorityBadge).toBeInTheDocument();
    expect(heading.parentElement).not.toBe(priorityBadge.parentElement);
  });

  it('renders the logout button inside the sidebar', async () => {
    vi.mocked(apiRequest).mockResolvedValue(response);
    renderDashboard();
    const aside = screen.getByRole('complementary');
    const logoutBtn = screen.getByRole('button', { name: 'Đăng xuất' });
    expect(aside).toContainElement(logoutBtn);
  });

  it('renders user name and email in separate lines in the header on the right', async () => {
    vi.mocked(apiRequest).mockResolvedValue(response);
    renderDashboard();
    expect(screen.getByText('Student One')).toBeInTheDocument();
    expect(screen.getByText('student@example.test')).toBeInTheDocument();
    expect(screen.queryByText(/Student One · student@example\.test/)).not.toBeInTheDocument();
  });

  it('does not center the dashboard layout with large blank margins on large screens', async () => {
    vi.mocked(apiRequest).mockResolvedValue(response);
    const { container } = renderDashboard();
    const dashboardGrid = container.querySelector('main > div');
    expect(dashboardGrid).not.toHaveClass('mx-auto');
    expect(dashboardGrid).not.toHaveClass('max-w-[1440px]');
    expect(dashboardGrid).toHaveClass('lg:px-6');
  });
});
