import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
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

  it('validates through the API and stores the normalized draft without leaving the goal page', async () => {
    vi.mocked(apiRequest).mockImplementation((path) => Promise.resolve(path === '/student/study-plans/current'
      ? { plan: null, tasks: [] }
      : { goal: 'Học cấu trúc dữ liệu', availableMinutesPerWeek: 450, targetDeadline: '2099-12-01T00:00:00.000Z' }) as never);
    renderForm();
    fireEvent.change(screen.getByLabelText('Mục tiêu học tập *'), { target: { value: '  Học cấu trúc dữ liệu  ' } });
    fireEvent.change(screen.getByLabelText('Số giờ có thể học / tuần *'), { target: { value: '7.5' } });
    fireEvent.change(screen.getByLabelText('Deadline mục tiêu *'), { target: { value: '2099-12-01' } });
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận & tiếp tục' }));

    await waitFor(() => expect(JSON.parse(sessionStorage.getItem('studyContextDraft') ?? 'null')).toEqual({
      goal: 'Học cấu trúc dữ liệu', availableMinutesPerWeek: 450, targetDeadline: '2099-12-01T00:00:00.000Z',
    }));
    expect(router.push).not.toHaveBeenCalled();
    expect(apiRequest).toHaveBeenCalledWith('/student/study-context/validate', expect.objectContaining({ method: 'POST' }));
    expect(JSON.parse(sessionStorage.getItem('studyContextDraft') ?? 'null')).toEqual({
      goal: 'Học cấu trúc dữ liệu', availableMinutesPerWeek: 450, targetDeadline: '2099-12-01T00:00:00.000Z',
    });
  });

  it('keeps normalized validated context on the goal page and uses it for generation', async () => {
    const preview = { planPreviewRef: 'preview-1', expiresAt: '2099-01-01T00:00:00.000Z', preview: {
      planTitle: 'Kế hoạch mới', goal: 'Học cấu trúc dữ liệu', availableMinutesPerWeek: 450,
      targetDeadline: '2099-12-01T00:00:00.000Z', tasks: [],
    } };
    vi.mocked(apiRequest).mockImplementation(async (path) => {
      if (path === '/student/study-plans/current') return { plan: {
        id: 'plan-old', title: 'Kế hoạch cũ', goal: 'Mục tiêu cũ', availableMinutesPerWeek: 120,
        startDate: '2099-01-01T00:00:00.000Z', endDate: '2099-12-31T00:00:00.000Z', status: 'ACTIVE',
      }, tasks: [] } as never;
      if (path === '/student/study-plans/generate') return preview as never;
      if (path === '/student/lessons') return { items: [] } as never;
      return { goal: 'Học cấu trúc dữ liệu', availableMinutesPerWeek: 450, targetDeadline: '2099-12-01T00:00:00.000Z' } as never;
    });
    renderForm();
    fireEvent.change(screen.getByLabelText('Mục tiêu học tập *'), { target: { value: '  Học cấu trúc dữ liệu  ' } });
    fireEvent.change(screen.getByLabelText('Số giờ có thể học / tuần *'), { target: { value: '7.5' } });
    fireEvent.change(screen.getByLabelText('Deadline mục tiêu *'), { target: { value: '2099-12-01' } });
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận & tiếp tục' }));

    expect(await screen.findByText('Mục tiêu đã được xác nhận.')).toHaveAttribute('role', 'status');
    expect(router.push).not.toHaveBeenCalled();
    expect(screen.getByRole('region', { name: 'Mục tiêu hiện tại' })).toHaveTextContent('Học cấu trúc dữ liệu');
    expect(screen.getByRole('region', { name: 'Mục tiêu hiện tại' })).not.toHaveTextContent('Mục tiêu cũ');
    expect(screen.getByRole('button', { name: 'Tạo kế hoạch mới bằng AI' })).toBeInTheDocument();
    expect(JSON.parse(sessionStorage.getItem('studyContextDraft') ?? 'null')).toEqual({
      goal: 'Học cấu trúc dữ liệu', availableMinutesPerWeek: 450, targetDeadline: '2099-12-01T00:00:00.000Z',
    });

    fireEvent.click(screen.getByRole('button', { name: 'Tạo kế hoạch mới bằng AI' }));
    await waitFor(() => expect(apiRequest).toHaveBeenCalledWith('/student/study-plans/generate', expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({ goal: 'Học cấu trúc dữ liệu', availableHoursPerWeek: 7.5, targetDeadline: '2099-12-01T00:00:00.000Z' }),
    })));
  });

  it('hides the goal form during preview and restores it on close, reject, and apply', async () => {
    const preview = { planPreviewRef: 'preview-visibility', expiresAt: '2099-01-01T00:00:00.000Z', preview: {
      planTitle: 'Kế hoạch mới', goal: 'Học cấu trúc dữ liệu', availableMinutesPerWeek: 450,
      targetDeadline: '2099-12-01T00:00:00.000Z', tasks: [],
    } };
    vi.mocked(apiRequest).mockImplementation(async (path) => {
      if (path === '/student/study-plans/current') return { plan: null, tasks: [] } as never;
      if (path === '/student/study-context/validate') return {
        goal: 'Học cấu trúc dữ liệu', availableMinutesPerWeek: 450, targetDeadline: '2099-12-01T00:00:00.000Z',
      } as never;
      if (path === '/student/study-plans/generate') return preview as never;
      if (path === '/student/lessons') return { items: [] } as never;
      if (path === '/student/study-plans/apply') return { replayed: false, plan: { id: 'plan-1' }, tasks: [] } as never;
      throw new Error(`Unexpected API path ${path}`);
    });
    renderForm();

    fireEvent.change(screen.getByLabelText('Mục tiêu học tập *'), { target: { value: 'Học cấu trúc dữ liệu' } });
    fireEvent.change(screen.getByLabelText('Deadline mục tiêu *'), { target: { value: '2099-12-01' } });
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận & tiếp tục' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Tạo kế hoạch bằng AI' }));
    expect(await screen.findByRole('textbox', { name: 'Tên kế hoạch' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Tạo mục tiêu mới' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Đóng bản xem trước' }));
    expect(await screen.findByRole('heading', { name: 'Tạo mục tiêu mới' })).toBeInTheDocument();
    expect(apiRequest).not.toHaveBeenCalledWith('/student/study-plans/apply', expect.anything());

    fireEvent.click(screen.getByRole('button', { name: 'Tạo kế hoạch bằng AI' }));
    expect(await screen.findByRole('textbox', { name: 'Tên kế hoạch' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Từ chối đề xuất' }));
    expect(await screen.findByRole('heading', { name: 'Tạo mục tiêu mới' })).toBeInTheDocument();
    expect(apiRequest).not.toHaveBeenCalledWith('/student/study-plans/apply', expect.anything());

    fireEvent.click(screen.getByRole('button', { name: 'Tạo kế hoạch bằng AI' }));
    expect(await screen.findByRole('textbox', { name: 'Tên kế hoạch' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận áp dụng' }));
    fireEvent.click(screen.getByRole('button', { name: 'Lưu kế hoạch' }));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/sinh-vien/ke-hoach-hoc-tap'));
    expect(await screen.findByRole('heading', { name: 'Tạo mục tiêu mới' })).toBeInTheDocument();
  });

  it('discards a generated preview when a different goal is validated', async () => {
    let validatedGoal = '';
    vi.mocked(apiRequest).mockImplementation(async (path, options) => {
      if (path === '/student/study-plans/current') return { plan: null, tasks: [] } as never;
      if (path === '/student/study-context/validate') {
        validatedGoal = (JSON.parse(options?.body as string) as { goal: string }).goal;
        return { goal: validatedGoal, availableMinutesPerWeek: 480, targetDeadline: '2099-12-01T23:59:59.999Z' } as never;
      }
      if (path === '/student/study-plans/generate') return { planPreviewRef: 'preview-old', expiresAt: '2099-01-01T00:00:00.000Z', preview: {
        planTitle: 'Kế hoạch Mục tiêu A', goal: 'Mục tiêu A', availableMinutesPerWeek: 480,
        targetDeadline: '2099-12-01T23:59:59.999Z', tasks: [],
      } } as never;
      if (path === '/student/lessons') return { items: [] } as never;
      throw new Error(`Unexpected API path ${path}`);
    });
    renderForm();

    fireEvent.change(screen.getByLabelText('Mục tiêu học tập *'), { target: { value: 'Mục tiêu A' } });
    fireEvent.change(screen.getByLabelText('Deadline mục tiêu *'), { target: { value: '2099-12-01' } });
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận & tiếp tục' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Tạo kế hoạch bằng AI' }));
    expect(await screen.findByRole('textbox', { name: 'Tên kế hoạch' })).toHaveValue('Kế hoạch Mục tiêu A');

    fireEvent.click(screen.getByRole('button', { name: 'Đóng bản xem trước' }));
    fireEvent.change(screen.getByLabelText('Mục tiêu học tập *'), { target: { value: 'Mục tiêu B' } });
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận & tiếp tục' }));

    expect(await screen.findByRole('region', { name: 'Mục tiêu hiện tại' })).toHaveTextContent('Mục tiêu B');
    expect(screen.queryByRole('textbox', { name: 'Tên kế hoạch' })).not.toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Tạo kế hoạch bằng AI' })).toBeEnabled();
  });

  it('ignores a generation response started for an earlier goal', async () => {
    let validatedGoal = '';
    let finishGeneration: ((value: unknown) => void) | undefined;
    vi.mocked(apiRequest).mockImplementation(async (path, options) => {
      if (path === '/student/study-plans/current') return { plan: null, tasks: [] } as never;
      if (path === '/student/study-context/validate') {
        validatedGoal = (JSON.parse(options?.body as string) as { goal: string }).goal;
        return { goal: validatedGoal, availableMinutesPerWeek: 480, targetDeadline: '2099-12-01T23:59:59.999Z' } as never;
      }
      if (path === '/student/study-plans/generate') {
        return new Promise((resolve) => { finishGeneration = resolve; }) as never;
      }
      if (path === '/student/lessons') return { items: [] } as never;
      throw new Error(`Unexpected API path ${path}`);
    });
    renderForm();

    fireEvent.change(screen.getByLabelText('Mục tiêu học tập *'), { target: { value: 'Mục tiêu A' } });
    fireEvent.change(screen.getByLabelText('Deadline mục tiêu *'), { target: { value: '2099-12-01' } });
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận & tiếp tục' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Tạo kế hoạch bằng AI' }));
    expect(await screen.findByRole('button', { name: 'Đang tạo bản xem trước…' })).toBeDisabled();

    fireEvent.change(screen.getByLabelText('Mục tiêu học tập *'), { target: { value: 'Mục tiêu B' } });
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận & tiếp tục' }));
    await waitFor(() => expect(screen.getByRole('region', { name: 'Mục tiêu hiện tại' })).toHaveTextContent('Mục tiêu B'));
    expect(await screen.findByRole('button', { name: 'Tạo kế hoạch bằng AI' })).toBeEnabled();

    await act(async () => finishGeneration?.({ planPreviewRef: 'preview-old', expiresAt: '2099-01-01T00:00:00.000Z', preview: {
      planTitle: 'Kế hoạch Mục tiêu A', goal: 'Mục tiêu A', availableMinutesPerWeek: 480,
      targetDeadline: '2099-12-01T23:59:59.999Z', tasks: [],
    } }));
    expect(screen.queryByRole('textbox', { name: 'Tên kế hoạch' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tạo kế hoạch bằng AI' })).toBeEnabled();
  });

  it('shows current goal and generation action after loading a current plan', async () => {
    vi.mocked(apiRequest).mockImplementation((path) => Promise.resolve(path === '/student/study-plans/current' ? {
      plan: {
        id: 'plan-current', title: 'Kế hoạch hiện tại', goal: 'Học cấu trúc dữ liệu', availableMinutesPerWeek: 450,
        startDate: '2099-01-01T00:00:00.000Z', endDate: '2099-12-01T00:00:00.000Z', status: 'ACTIVE',
      }, tasks: [],
    } : undefined) as never);
    renderForm();

    expect(await screen.findByRole('region', { name: 'Mục tiêu hiện tại' })).toHaveTextContent('Học cấu trúc dữ liệu');
    expect(await screen.findByRole('button', { name: 'Tạo kế hoạch mới bằng AI' })).toBeInTheDocument();
  });

  it('shows expired-plan guidance without a generate action until a fresh context exists', async () => {
    vi.mocked(apiRequest).mockImplementation((path) => Promise.resolve(path === '/student/study-plans/current' ? {
      plan: {
        id: 'plan-old', title: 'Kế hoạch cũ', goal: 'Mục tiêu cũ', availableMinutesPerWeek: 120,
        startDate: '2020-01-01T00:00:00.000Z', endDate: '2020-01-02T00:00:00.000Z', status: 'ACTIVE',
      }, tasks: [],
    } : undefined) as never);
    renderForm();

    expect(await screen.findByText(/Kế hoạch hiện tại đã quá hạn/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Tạo kế hoạch mới bằng AI' })).not.toBeInTheDocument();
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
