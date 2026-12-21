import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiRequest } from '../../auth/api';
import { StudyPlanHandoff } from './study-plan-handoff';

vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: vi.fn() }) }));
vi.mock('../../auth/auth-context', () => ({ useAuth: () => ({ logout: vi.fn() }) }));
vi.mock('../../auth/api', () => ({ apiRequest: vi.fn() }));

function renderHandoff() {
  return render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <StudyPlanHandoff />
  </QueryClientProvider>);
}

const plans = [
  {
    id: 'plan-active', title: 'Kế hoạch hiện tại', goal: 'Học cấu trúc dữ liệu', availableMinutesPerWeek: 300,
    startDate: '2098-01-01T00:00:00.000Z', endDate: '2098-12-01T00:00:00.000Z', status: 'ACTIVE',
    tasks: [
      { id: 'task-todo', topic: { id: 'topic-1', name: 'Cây' }, lessonId: null, lessonTitle: null,
        title: 'Ôn cây', goal: 'Hiểu cây', expectedMinutes: 60, dueDate: '2098-11-01T00:00:00.000Z', priority: 'HIGH', status: 'TODO', completedAt: null },
      { id: 'task-done', topic: { id: 'topic-2', name: 'Đồ thị' }, lessonId: null, lessonTitle: null,
        title: 'Ôn BFS', goal: 'Nắm BFS', expectedMinutes: 45, dueDate: '2098-11-02T00:00:00.000Z', priority: 'MEDIUM', status: 'COMPLETED', completedAt: '2098-11-02T00:00:00.000Z' },
    ],
  },
  {
    id: 'plan-completed', title: 'Kế hoạch nền tảng', goal: 'Ôn nền tảng', availableMinutesPerWeek: 180,
    startDate: '2097-01-01T00:00:00.000Z', endDate: '2097-06-01T00:00:00.000Z', status: 'COMPLETED', tasks: [],
  },
  {
    id: 'plan-archived', title: 'Kế hoạch lưu trữ', goal: 'Ôn đại số', availableMinutesPerWeek: 120,
    startDate: '2096-01-01T00:00:00.000Z', endDate: '2096-04-01T00:00:00.000Z', status: 'ARCHIVED', tasks: [],
  },
];

describe('StudyPlanHandoff', () => {
  beforeEach(() => { vi.mocked(apiRequest).mockReset(); });
  afterEach(() => { cleanup(); sessionStorage.clear(); });

  it('shows all plans and their actual statuses with a responsive list layout', async () => {
    vi.mocked(apiRequest).mockResolvedValue({ items: plans } as never);
    renderHandoff();

    expect(await screen.findByRole('table', { name: 'Danh sách kế hoạch học tập' })).toBeInTheDocument();
    expect(apiRequest).toHaveBeenCalledWith('/student/study-plans');
    expect(screen.getByRole('columnheader', { name: 'Kế hoạch' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Thời lượng' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Hạn hoàn thành' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Trạng thái' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Thao tác' })).toBeInTheDocument();
    expect(screen.getByText('Kế hoạch đang thực hiện')).toBeInTheDocument();
    expect(screen.getByText('Kế hoạch đã hoàn thành')).toBeInTheDocument();
    expect(screen.getByText('Kế hoạch đã lưu trữ')).toBeInTheDocument();
    expect(screen.getByText('300 phút/tuần')).toBeInTheDocument();

    const activeButton = screen.getAllByRole('button', { name: 'Xem chi tiết' })[0];
    const activeRow = activeButton.closest('tr')!;
    expect(activeRow).toHaveClass('grid-cols-2');
    expect(activeButton).toHaveAttribute('aria-expanded', 'false');
    expect(activeButton).toHaveTextContent('');
    expect(within(activeRow).getByRole('tooltip', { name: 'Xem chi tiết' })).toHaveClass('group-focus-within:opacity-100');
    activeButton.focus();
    expect(activeButton).toHaveFocus();
  });

  it('opens one plan at a time, closes it on repeat, and preserves current-plan adjustment only', async () => {
    vi.mocked(apiRequest).mockResolvedValue({ items: plans } as never);
    renderHandoff();

    const activeToggle = (await screen.findAllByRole('button', { name: 'Xem chi tiết' }))[0];
    const activeRow = activeToggle.closest('tr')!;
    const archivedToggle = screen.getAllByRole('button', { name: 'Xem chi tiết' })[2];
    fireEvent.click(activeToggle);

    const activeDetails = screen.getByRole('region', { name: 'Chi tiết Kế hoạch hiện tại' });
    expect(activeToggle).toHaveAttribute('aria-expanded', 'true');
    expect(within(activeRow).getByRole('tooltip', { name: 'Thu gọn' })).toBeInTheDocument();
    expect(activeDetails).toHaveTextContent('Học cấu trúc dữ liệu');
    expect(within(activeDetails).getByRole('heading', { name: 'Ôn cây' })).toBeInTheDocument();
    expect(activeDetails).toHaveTextContent('60 phút');
    expect(activeDetails).toHaveTextContent('Chưa thực hiện');
    expect(activeDetails).toHaveTextContent('Hoàn thành');
    expect(within(activeDetails).getByRole('link', { name: 'Điều chỉnh kế hoạch bằng AI' }))
      .toHaveAttribute('href', '/sinh-vien/ke-hoach-hoc-tap/dieu-chinh');

    const archivedRow = archivedToggle.closest('tr')!;
    fireEvent.click(archivedToggle);
    expect(screen.queryByRole('region', { name: 'Chi tiết Kế hoạch hiện tại' })).not.toBeInTheDocument();
    const archivedDetails = screen.getByRole('region', { name: 'Chi tiết Kế hoạch lưu trữ' });
    expect(within(archivedDetails).getByRole('button', { name: 'Điều chỉnh kế hoạch bằng AI' })).toBeDisabled();

    fireEvent.click(within(archivedRow).getByRole('button', { name: 'Thu gọn' }));
    expect(screen.queryByRole('region', { name: 'Chi tiết Kế hoạch lưu trữ' })).not.toBeInTheDocument();
  });

  it('shows an empty state when the Student has no plans', async () => {
    vi.mocked(apiRequest).mockResolvedValue({ items: [] } as never);
    renderHandoff();

    expect(await screen.findByText('Chưa có kế hoạch học tập nào.')).toBeInTheDocument();
    expect(within(screen.getByRole('status')).getByRole('link', { name: 'Mục tiêu học tập' }))
      .toHaveAttribute('href', '/sinh-vien/muc-tieu-hoc-tap');
    expect(screen.queryByRole('table', { name: 'Danh sách kế hoạch học tập' })).not.toBeInTheDocument();
  });
});
