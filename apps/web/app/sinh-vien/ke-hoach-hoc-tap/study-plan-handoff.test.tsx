import { cleanup, render, screen } from '@testing-library/react';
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

describe('StudyPlanHandoff', () => {
  beforeEach(() => { vi.mocked(apiRequest).mockReset(); });
  afterEach(() => { cleanup(); sessionStorage.clear(); });

  it('shows the current plan and tasks without generation controls', async () => {
    vi.mocked(apiRequest).mockResolvedValue({ plan: {
      id: 'plan-1', title: 'Kế hoạch hiện tại', goal: 'Học cấu trúc dữ liệu', availableMinutesPerWeek: 300,
      startDate: '2098-01-01T00:00:00.000Z', endDate: '2098-12-01T00:00:00.000Z', status: 'ACTIVE',
    }, tasks: [{
      id: 'task-1', topic: { id: 'topic-1', name: 'Cây' }, lessonId: null, lessonTitle: null,
      title: 'Ôn cây', goal: 'Hiểu cây', expectedMinutes: 60, dueDate: '2098-11-01T00:00:00.000Z',
      priority: 'HIGH', status: 'TODO', completedAt: null,
    }] } as never);
    renderHandoff();

    expect(await screen.findByRole('heading', { name: 'Kế hoạch hiện tại' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Kế hoạch hiện tại' })).toHaveTextContent('Học cấu trúc dữ liệu');
    expect(screen.getByRole('heading', { name: 'Ôn cây' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Điều chỉnh kế hoạch bằng AI' })).toHaveAttribute('href', '/sinh-vien/ke-hoach-hoc-tap/dieu-chinh');
    expect(screen.queryByRole('button', { name: 'Tạo kế hoạch bằng AI' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Tạo kế hoạch mới bằng AI' })).not.toBeInTheDocument();
  });

  it('links an existing study plan to AI adjustment', async () => {
    vi.mocked(apiRequest).mockImplementation(async (path) => {
      if (path === '/student/study-plans/current') return { plan: {
        id: 'plan-1', title: 'Kế hoạch hiện tại', goal: 'Ôn cây', availableMinutesPerWeek: 120,
        startDate: '2098-01-01T00:00:00.000Z', endDate: '2098-12-01T00:00:00.000Z', status: 'ACTIVE',
      }, tasks: [] } as never;
      throw new Error(`Unexpected API path ${path}`);
    });
    renderHandoff();

    expect(await screen.findByRole('link', { name: 'Điều chỉnh kế hoạch bằng AI' })).toHaveAttribute('href', '/sinh-vien/ke-hoach-hoc-tap/dieu-chinh');
  });
});
