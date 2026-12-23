import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiRequest } from '../auth/api';
import { renderQuery } from '../quan-tri/test-support';
import { ClassHistory } from './lop-hoc/[classId]/lich-su-phan-tich/class-history';

vi.mock('../auth/api', async (original) => ({ ...await original<object>(), apiRequest: vi.fn() }));
vi.mock('./practice-form', () => ({
  PracticeForm: ({ ai }: { ai: { reportId: string; index: number; title: string; description: string } }) =>
    <div data-testid="history-practice-form">{`${ai.reportId}:${ai.index}:${ai.title}:${ai.description}`}</div>,
}));

const report = { id: 'report-1', classId: 'class-1', createdAt: '2026-12-01T00:00:00.000Z', summary: 'Saved insight' };
function mockHistory(recommendations: unknown) {
  vi.mocked(apiRequest).mockImplementation(async (path) => {
    if (path === '/teacher/classes') return { items: [{ id: 'class-1', name: 'Class' }] } as never;
    if (path.endsWith('/report-1')) return { ...report, inputSnapshot: {}, analysisResult: { summary: report.summary, recommendations } } as never;
    return { items: [report], meta: { page: 1, limit: 20, total: 1, totalPages: 1 } } as never;
  });
}

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe('Create practice from saved Teacher report', () => {
  it('opens a separate form with the exact saved report and recommendation index without calling AI', async () => {
    mockHistory([{ title: 'Review SQL', description: 'Practice JOIN' }, { title: '', description: 'Invalid' }]);
    renderQuery(<ClassHistory classId="class-1" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Xem chi tiết' }));
    expect(await screen.findByText('Review SQL')).toBeVisible();
    const action = screen.getByRole('button', { name: 'Tạo đề xuất luyện tập' });
    fireEvent.click(action);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByTestId('history-practice-form')).toHaveTextContent('report-1:0:Review SQL:Practice JOIN');
    expect(vi.mocked(apiRequest).mock.calls.every(([path]) => !path.endsWith('/analysis'))).toBe(true);
  });

  it('does not render practice actions from malformed historical recommendation data', async () => {
    mockHistory('corrupt data');
    renderQuery(<ClassHistory classId="class-1" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Xem chi tiết' }));
    expect(await screen.findByText('Saved insight')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Tạo đề xuất luyện tập' })).not.toBeInTheDocument();
  });
});
