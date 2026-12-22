import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiRequest } from '../../../auth/api';
import { renderQuery } from '../../test-support';
import { AdminFeedbackAnalysis } from './admin-feedback-analysis';

const navigation = vi.hoisted(() => ({ params: 'tag=UI_UX' }));
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(navigation.params) }));
vi.mock('../../../auth/api', () => ({ apiRequest: vi.fn() }));
afterEach(cleanup);
beforeEach(() => { navigation.params = 'tag=UI_UX'; vi.mocked(apiRequest).mockReset(); });

function feedbackDataset(total: number) {
  return {
    items: [],
    tagStatistics: { AI_PERFORMANCE: 0, STUDY_PLAN: 0, UI_UX: total, LEARNING_ANALYTICS: 0, OTHER: 0 },
    meta: { page: 1, limit: 1, total, totalPages: total },
  };
}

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
    expect(screen.getByText('UI')).toBeInTheDocument();
    expect(screen.getByText('Không có đề xuất.')).toBeInTheDocument();
    expect(apiRequest).toHaveBeenNthCalledWith(2, '/admin/feedback/analysis', { method: 'POST', body: JSON.stringify({ filter: { tag: 'UI_UX' } }) });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu kết quả' }));
    expect(await screen.findByText(/Đã lưu kết quả/)).toBeInTheDocument();
    expect(apiRequest).toHaveBeenNthCalledWith(3, '/admin/feedback/analyses', { method: 'POST', body: JSON.stringify({ analysisRef: 'opaque-ref' }) });
    expect(screen.getByRole('link', { name: 'Xem lịch sử' })).toHaveAttribute('href', '/quan-tri/phan-hoi/lich-su-phan-tich');
  });

  it('links to each result section and shows the backend count beside each group title', async () => {
    const groupTitles = ['Khó tìm nút lưu khi đọc báo cáo phân tích trên thiết bị di động', 'Chờ phân tích lâu'];
    vi.mocked(apiRequest)
      .mockResolvedValueOnce(feedbackDataset(7))
      .mockResolvedValueOnce({
        dataset: { totalFeedback: 7, tagStatistics: feedbackDataset(7).tagStatistics },
        issueGroups: groupTitles.map((title, index) => ({
          title, summary: 'Tóm tắt nhóm ' + (index + 1), count: index + 2, feedbackIds: ['ref-' + index],
        })),
        summary: 'Nội dung tóm tắt',
        priorityAreas: ['Giao diện di động'],
        recommendations: [{ title: 'Làm rõ nút lưu', description: 'Đặt nút lưu cạnh kết quả.' }],
      });

    renderQuery(<AdminFeedbackAnalysis />);
    expect(screen.queryByRole('navigation', { name: 'Đọc nhanh kết quả' })).not.toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: 'Bắt đầu phân tích' }));

    const quickLinks = await screen.findByRole('navigation', { name: 'Đọc nhanh kết quả' });
    const dataset = screen.getByRole('heading', { name: 'Tập dữ liệu' }).closest('section');
    expect(dataset?.nextElementSibling).toBe(quickLinks);
    expect(within(quickLinks).getAllByRole('link')).toHaveLength(3);
    for (const name of ['Tóm tắt', 'Khu vực ưu tiên', 'Đề xuất cải thiện']) {
      const heading = screen.getByRole('heading', { name });
      expect(heading.id).not.toBe('');
      expect(heading).toHaveAttribute('tabindex', '-1');
      expect(within(quickLinks).getByRole('link', { name })).toHaveAttribute('href', '#' + heading.id);
    }
    expect(screen.getAllByRole('heading', { level: 2 }).map(heading => heading.textContent)).toEqual([
      'Tập dữ liệu', 'Nhóm vấn đề', 'Tóm tắt', 'Khu vực ưu tiên', 'Đề xuất cải thiện',
    ]);

    groupTitles.forEach((title, index) => {
      const heading = screen.getByRole('heading', { name: title });
      expect(heading.nextElementSibling).toHaveTextContent(index + 2 + ' phản hồi');
      const group = within(heading.closest('li')!);
      expect(group.getByText('Tóm tắt nhóm ' + (index + 1))).toBeInTheDocument();
      expect(group.getByText('Xem mã phản hồi').closest('details')).toContainElement(group.getByText('ref-' + index));
    });
    expect(screen.getByRole('heading', { name: 'Làm rõ nút lưu' }).nextElementSibling).toHaveTextContent('Đặt nút lưu cạnh kết quả.');
  });

  it('submits only edited text for the current analysis reference', async () => {
    vi.mocked(apiRequest)
      .mockResolvedValueOnce(feedbackDataset(1))
      .mockResolvedValueOnce({
        dataset: { totalFeedback: 1, tagStatistics: feedbackDataset(1).tagStatistics },
        analysisRef: 'ref-edit', summary: 'Bản gốc', priorityAreas: ['Di động'],
        recommendations: [{ title: 'Sửa', description: 'Gốc' }], issueGroups: [],
      })
      .mockResolvedValueOnce({ id: 'saved', createdAt: '2026-12-22T05:00:00Z' });
    renderQuery(<AdminFeedbackAnalysis />);
    fireEvent.click(await screen.findByRole('button', { name: 'Bắt đầu phân tích' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Chỉnh sửa nội dung' }));
    fireEvent.change(screen.getByLabelText('Tóm tắt'), {target: {value: 'Đã chỉnh'}});
    fireEvent.change(screen.getByLabelText('Mô tả đề xuất 1'), {target: {value: 'Mô tả mới'}});
    fireEvent.click(screen.getByRole('button', { name: 'Lưu kết quả' }));
    expect(await screen.findByText(/Đã lưu kết quả/)).toBeInTheDocument();
    const [, options] = vi.mocked(apiRequest).mock.calls[2];
    expect(JSON.parse(String(options?.body))).toEqual({analysisRef: 'ref-edit', edits: {
      summary: 'Đã chỉnh', priorityAreas: [], recommendations: [{index: 0, description: 'Mô tả mới'}],
    }});
    expect(screen.queryByText('Bản gốc')).not.toBeInTheDocument();
  });
  it('explains an empty dataset beside the total and prevents analysis', async () => {
    vi.mocked(apiRequest).mockResolvedValueOnce(feedbackDataset(0));
    renderQuery(<AdminFeedbackAnalysis />);

    const total = await screen.findByText('0 phản hồi phù hợp với bộ lọc hiện tại.');
    expect(total.nextElementSibling).toHaveTextContent('Không có phản hồi phù hợp với bộ lọc.');
    const analyze = screen.getByRole('button', { name: 'Bắt đầu phân tích' });
    expect(analyze).toBeDisabled();
    fireEvent.click(analyze);
    expect(apiRequest).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('heading', { name: 'Nhóm vấn đề' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Lưu kết quả' })).not.toBeInTheDocument();
  });
});
