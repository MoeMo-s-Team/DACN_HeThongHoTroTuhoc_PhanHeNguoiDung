import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiRequest } from '../../auth/api';
import { StudyContextForm } from './study-context-form';

const router = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('../../auth/api', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../auth/api')>(),
  apiRequest: vi.fn(),
}));

function renderForm() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={queryClient}><StudyContextForm /></QueryClientProvider>);
}

describe('StudyContextForm', () => {
  beforeEach(() => {
    router.push.mockReset();
    vi.mocked(apiRequest).mockReset();
    vi.mocked(apiRequest).mockImplementation((path) => Promise.resolve(
      path === '/student/study-plans/current' ? { plan: null, tasks: [] } : {
        goal: 'Học cấu trúc dữ liệu', availableMinutesPerWeek: 450, targetDeadline: '2099-12-01T00:00:00.000Z',
      },
    ) as never);
    sessionStorage.clear();
  });
  afterEach(() => { cleanup(); vi.unstubAllEnvs(); });

  it('starts with the wireframe default and disables submit while validating', async () => {
    vi.mocked(apiRequest).mockImplementation((path) => path === '/student/study-plans/current'
      ? Promise.resolve({ plan: null, tasks: [] }) as never
      : new Promise(() => {}));
    renderForm();
    expect(screen.getByLabelText('Số giờ có thể học / tuần *')).toHaveValue(8);
    fireEvent.change(screen.getByLabelText('Mục tiêu học tập *'), { target: { value: 'Goal' } });
    fireEvent.change(screen.getByLabelText('Deadline mục tiêu *'), { target: { value: '2099-12-01' } });
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận & tiếp tục' }));
    expect(await screen.findByRole('button', { name: 'Đang xác nhận…' })).toBeDisabled();
  });

  it('shows field errors and does not call the API for invalid values', async () => {
    renderForm();
    fireEvent.change(screen.getByLabelText('Số giờ có thể học / tuần *'), { target: { value: '0' } });
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận & tiếp tục' }));
    expect(await screen.findByText('Nhập mục tiêu học tập.')).toBeInTheDocument();
    expect(screen.getByText('Số giờ học mỗi tuần phải lớn hơn 0.')).toBeInTheDocument();
    expect(screen.getByText('Chọn thời hạn trong tương lai.')).toBeInTheDocument();
    expect(apiRequest).not.toHaveBeenCalledWith('/student/study-context/validate', expect.anything());
  });

  it.each(['0.001', String(2_147_483_648 / 60)])('maps the server range error for %s hours to the hours field', async (hours) => {
    vi.mocked(apiRequest).mockImplementation((path) => path === '/student/study-plans/current'
      ? Promise.resolve({ plan: null, tasks: [] }) as never
      : Promise.reject(new ApiError(400, 'VALIDATION_ERROR', 'Dữ liệu đầu vào không hợp lệ.', [
        'availableHoursPerWeek must normalize to between 1 and 2147483647 whole minutes',
      ])) as never);
    renderForm();
    fireEvent.change(screen.getByLabelText('Mục tiêu học tập *'), { target: { value: 'Goal' } });
    fireEvent.change(screen.getByLabelText('Số giờ có thể học / tuần *'), { target: { value: hours } });
    fireEvent.change(screen.getByLabelText('Deadline mục tiêu *'), { target: { value: '2099-12-01' } });
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận & tiếp tục' }));

    expect(await screen.findByText('Số phút sau khi làm tròn phải từ 1 đến 2.147.483.647.')).toBeInTheDocument();
    expect(apiRequest).toHaveBeenCalledWith('/student/study-context/validate', expect.objectContaining({ method: 'POST' }));
  });

  it('validates through the API, stores the normalized draft and continues', async () => {
    vi.mocked(apiRequest).mockImplementation((path) => Promise.resolve(path === '/student/study-plans/current'
      ? { plan: null, tasks: [] }
      : { goal: 'Học cấu trúc dữ liệu', availableMinutesPerWeek: 450, targetDeadline: '2099-12-01T00:00:00.000Z' }) as never);
    renderForm();
    fireEvent.change(screen.getByLabelText('Mục tiêu học tập *'), { target: { value: '  Học cấu trúc dữ liệu  ' } });
    fireEvent.change(screen.getByLabelText('Số giờ có thể học / tuần *'), { target: { value: '7.5' } });
    fireEvent.change(screen.getByLabelText('Deadline mục tiêu *'), { target: { value: '2099-12-01' } });
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận & tiếp tục' }));

    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/sinh-vien/ke-hoach-hoc-tap'));
    expect(apiRequest).toHaveBeenCalledWith('/student/study-context/validate', expect.objectContaining({ method: 'POST' }));
    expect(JSON.parse(sessionStorage.getItem('studyContextDraft') ?? 'null')).toEqual({
      goal: 'Học cấu trúc dữ liệu', availableMinutesPerWeek: 450, targetDeadline: '2099-12-01T00:00:00.000Z',
    });
  });

  it('maps the approved Vietnam-local deadline date to its exact synthetic fixture timestamp', async () => {
    vi.stubEnv('TZ', 'Asia/Ho_Chi_Minh');
    renderForm();
    fireEvent.change(screen.getByLabelText('Mục tiêu học tập *'), { target: { value: 'Build core computing knowledge' } });
    fireEvent.change(screen.getByLabelText('Số giờ có thể học / tuần *'), { target: { value: '4' } });
    fireEvent.change(screen.getByLabelText('Deadline mục tiêu *'), { target: { value: '2027-01-01' } });
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận & tiếp tục' }));

    await waitFor(() => expect(apiRequest).toHaveBeenCalledWith('/student/study-context/validate', expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({
        goal: 'Build core computing knowledge',
        availableHoursPerWeek: 4,
        targetDeadline: '2026-12-31T23:59:59.000Z',
      }),
    })));
  });

  it('shows an API error and stays on the form', async () => {
    vi.mocked(apiRequest).mockImplementation((path) => path === '/student/study-plans/current'
      ? Promise.resolve({ plan: null, tasks: [] }) as never
      : Promise.reject(new Error('offline')) as never);
    renderForm();
    fireEvent.change(screen.getByLabelText('Mục tiêu học tập *'), { target: { value: 'Học' } });
    fireEvent.change(screen.getByLabelText('Số giờ có thể học / tuần *'), { target: { value: '1' } });
    fireEvent.change(screen.getByLabelText('Deadline mục tiêu *'), { target: { value: '2099-12-01' } });
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận & tiếp tục' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Không thể xác nhận dữ liệu lúc này.');
    expect(router.push).not.toHaveBeenCalled();
  });

  it('shows a saved goal read-only with its weekly hours and deadline', async () => {
    vi.mocked(apiRequest).mockImplementation((path) => Promise.resolve(path === '/student/study-plans/current' ? {
      plan: {
        id: 'plan-1', title: 'Kế hoạch JavaScript', goal: 'Đạt 80 điểm JavaScript', availableMinutesPerWeek: 480,
        startDate: '2099-01-01T00:00:00.000Z', endDate: '2099-12-01T00:00:00.000Z', status: 'ACTIVE',
      }, tasks: [],
    } : undefined) as never);
    renderForm();
    expect(await screen.findByRole('region', { name: 'Mục tiêu hiện tại' })).toHaveTextContent('Đạt 80 điểm JavaScript');
    expect(screen.getByRole('region', { name: 'Mục tiêu hiện tại' })).toHaveTextContent('8 giờ / tuần');
    expect(screen.getByRole('region', { name: 'Mục tiêu hiện tại' })).toHaveTextContent(/1\/12\/2099/);
    expect(screen.queryByText(/Chưa có chức năng chỉnh sửa mục tiêu/)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Đi tới kế hoạch học tập' })).toHaveAttribute('href', '/sinh-vien/ke-hoach-hoc-tap');
    expect(screen.getByRole('heading', { name: 'Tạo mục tiêu mới' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /chỉnh sửa/i })).not.toBeInTheDocument();
    expect(apiRequest).toHaveBeenCalledWith('/student/study-plans/current');
  });
});
