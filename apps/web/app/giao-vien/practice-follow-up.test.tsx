import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiRequest } from '../auth/api';
import { PracticeAssignments } from './lop-hoc/[classId]/de-xuat-luyen-tap/practice-assignments';

vi.mock('../auth/api', async (original) => ({ ...await original<object>(), apiRequest: vi.fn() }));
vi.mock('next/navigation', () => ({
  usePathname: () => '/giao-vien/lop-hoc/class/de-xuat-luyen-tap',
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }),
}));

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(apiRequest).mockImplementation(async (path) => path.includes('practice-resources')
    ? { topics: [], items: [], meta: { page: 1, limit: 1, total: 0, totalPages: 0 } } as never
    : { items: [], meta: { page: 1, limit: 10, total: 0, totalPages: 0 } } as never);
});

describe('Teacher practice follow-up', () => {
  it('offers three follow-up filters and keeps the class list query server-side', async () => {
    vi.mocked(apiRequest).mockImplementation(async (path) => path.includes('practice-resources')
      ? { topics: [], items: [], meta: { page: 1, limit: 1, total: 0, totalPages: 0 } } as never
      : { items: [], meta: { page: path.includes('page=2') ? 2 : 1, limit: 10,
        total: path.includes('followUp=') ? 0 : 12, totalPages: path.includes('followUp=') ? 0 : 2 } } as never);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={client}><PracticeAssignments classId="class" /></QueryClientProvider>);
    const filter = await screen.findByRole('combobox', { name: 'Theo dõi' });
    const next = await screen.findByRole('button', { name: 'Trang sau' });
    await waitFor(() => expect(next).toBeEnabled());
    fireEvent.click(next);
    await waitFor(() => expect(vi.mocked(apiRequest).mock.calls.some(([path]) => path.includes('page=2'))).toBe(true));
    expect(screen.getByRole('option', { name: 'Chưa tự xác nhận' })).toHaveValue('AWAITING_CONFIRMATION');
    expect(screen.getByRole('option', { name: 'Quiz tự tạo chưa có lượt làm' })).toHaveValue('CUSTOM_NOT_ATTEMPTED');
    expect(screen.getByRole('option', { name: 'Đã tự xác nhận' })).toHaveValue('CONFIRMED');
    for (const value of ['AWAITING_CONFIRMATION', 'CUSTOM_NOT_ATTEMPTED', 'CONFIRMED']) {
      fireEvent.change(filter, { target: { value } });
      await waitFor(() => expect(vi.mocked(apiRequest).mock.calls.some(([path]) => path.includes(`followUp=${value}`))).toBe(true));
    }
    expect(vi.mocked(apiRequest).mock.calls.some(([path]) => path.includes('followUp=AWAITING_CONFIRMATION') && path.includes('page=1'))).toBe(true);
    expect(screen.getByText('0 kết quả')).toBeVisible();
  });
});
