import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiRequest } from '../../../auth/api';
import { renderQuery } from '../../test-support';
import { AdminFeedbackAnalysis } from './admin-feedback-analysis';

const navigation = vi.hoisted(() => ({ params: 'tag=UI_UX' }));
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(navigation.params) }));
vi.mock('../../../auth/api', () => ({ apiRequest: vi.fn() }));
afterEach(cleanup);
beforeEach(() => { navigation.params = 'tag=UI_UX'; vi.mocked(apiRequest).mockReset(); });

describe('Administrator feedback AI analysis', () => {
  it('uses the real analysis API and saves the returned analysis reference', async () => {
    vi.mocked(apiRequest)
      .mockResolvedValueOnce({ items: [], tagStatistics: { AI_PERFORMANCE: 0, STUDY_PLAN: 0, UI_UX: 2, LEARNING_ANALYTICS: 0, OTHER: 0 }, meta: { page: 1, limit: 1, total: 2, totalPages: 2 } })
      .mockResolvedValueOnce({ analysisRef: 'opaque-ref', expiresAt: '2026-12-13T00:00:00Z', dataset: { totalFeedback: 2, tagStatistics: {} }, issueGroups: [], summary: 'Kết quả AI thật', priorityAreas: ['UI'], recommendations: [] })
      .mockResolvedValueOnce({ replayed: false, id: 'saved-analysis', createdAt: '2026-12-13T00:00:00Z' });
    renderQuery(<AdminFeedbackAnalysis />);
    await screen.findByText('2 phản hồi phù hợp với bộ lọc hiện tại.');
    fireEvent.click(screen.getByRole('button', { name: 'Bắt đầu phân tích' }));
    expect(await screen.findByText('Kết quả AI thật')).toBeInTheDocument();
    expect(screen.getByText('Chưa phát hiện nhóm vấn đề nổi bật.')).toBeInTheDocument();
    expect(apiRequest).toHaveBeenNthCalledWith(2, '/admin/feedback/analysis', { method: 'POST', body: JSON.stringify({ filter: { tag: 'UI_UX' } }) });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu kết quả' }));
    expect(await screen.findByText(/Đã lưu kết quả/)).toBeInTheDocument();
    expect(apiRequest).toHaveBeenNthCalledWith(3, '/admin/feedback/analyses', { method: 'POST', body: JSON.stringify({ analysisRef: 'opaque-ref' }) });
    expect(screen.getByRole('link', { name: 'Xem lịch sử' })).toHaveAttribute('href', '/quan-tri/phan-hoi/lich-su-phan-tich');
  });
});
