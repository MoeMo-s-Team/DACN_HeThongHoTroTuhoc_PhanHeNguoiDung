import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiRequest } from '../../auth/api';
import type { StudyContextDraft } from './study-context-draft';
import { StudyPlanGeneration } from './study-plan-generation';

const router = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('../../auth/api', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../auth/api')>(),
  apiRequest: vi.fn(),
}));

const draft: StudyContextDraft = {
  goal: 'Học cấu trúc dữ liệu', availableMinutesPerWeek: 450, targetDeadline: '2099-12-01T00:00:00.000Z',
};
const previewResponse = { planPreviewRef: 'preview-1', expiresAt: '2099-01-01T00:00:00.000Z', preview: {
  planTitle: 'Kế hoạch cấu trúc dữ liệu', goal: draft.goal, availableMinutesPerWeek: 450,
  targetDeadline: draft.targetDeadline,
  tasks: [{ previewTaskId: 'task-preview-1', topic: { id: 'topic-1', name: 'Cây' }, title: 'Ôn cây', goal: 'Hiểu cây',
    expectedMinutes: 60, dueDate: '2099-11-01T00:00:00.000Z', priority: 'HIGH', reason: 'Cần củng cố' }],
} };
const cp002PreviewResponse = { ...previewResponse, textEditsAllowed: false };
const lessonsResponse = { items: [
  { id: 'lesson-1', title: 'Cây nhị phân', description: 'Ôn cây trong cấu trúc dữ liệu', expectedMinutes: 45,
    topic: { id: 'topic-1', name: 'Cây', course: { id: 'course-1', name: 'Tin học' } }, quizId: null, status: 'NOT_STARTED', lastScore: null },
  { id: 'lesson-2', title: 'Cây AVL', description: 'Cây cân bằng và phép xoay', expectedMinutes: 60,
    topic: { id: 'topic-1', name: 'Cây', course: { id: 'course-1', name: 'Tin học' } }, quizId: null, status: 'NOT_STARTED', lastScore: null },
] };

function renderGeneration(props: {
  currentPlan?: { goal: string; availableMinutesPerWeek: number; endDate: string } | null;
  draft?: StudyContextDraft | null;
  onApplied?: () => void;
  onPreviewOpenChange?: (open: boolean) => void;
} = {}) {
  return render(<QueryClientProvider client={new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })}>
    <StudyPlanGeneration currentPlan={props.currentPlan ?? null} draft={props.draft === undefined ? draft : props.draft}
      onApplied={props.onApplied ?? vi.fn()} onPreviewOpenChange={props.onPreviewOpenChange ?? vi.fn()} />
  </QueryClientProvider>);
}

describe('StudyPlanGeneration', () => {
  beforeEach(() => {
    router.push.mockReset();
    vi.mocked(apiRequest).mockReset();
  });
  afterEach(() => { cleanup(); sessionStorage.clear(); });

  it('generates a preview from the validated context and applies only after confirmation', async () => {
    sessionStorage.setItem('studyContextDraft', JSON.stringify(draft));
    vi.mocked(apiRequest).mockImplementation(async (path) => {
      if (path === '/student/study-plans/generate') return previewResponse as never;
      if (path === '/student/study-plans/apply') return { replayed: false, plan: { id: 'plan-1' }, tasks: [] } as never;
      if (path === '/student/lessons') return lessonsResponse as never;
      throw new Error(`Unexpected API path ${path}`);
    });
    const onApplied = vi.fn();
    renderGeneration({ draft, onApplied });

    fireEvent.click(screen.getByRole('button', { name: 'Tạo kế hoạch bằng AI' }));
    expect(await screen.findByText(/Cần củng cố/)).toBeInTheDocument();
    expect(apiRequest).toHaveBeenCalledWith('/student/study-plans/generate', expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({ goal: draft.goal, availableHoursPerWeek: 7.5, targetDeadline: draft.targetDeadline }),
    }));
    expect(screen.getByText(/Bản xem trước do AI đề xuất · Chưa lưu/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận áp dụng' }));
    expect(apiRequest).not.toHaveBeenCalledWith('/student/study-plans/apply', expect.anything());
    fireEvent.click(screen.getByRole('button', { name: 'Lưu kế hoạch' }));
    await waitFor(() => expect(apiRequest).toHaveBeenCalledWith('/student/study-plans/apply', expect.objectContaining({ method: 'POST' })));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/sinh-vien/ke-hoach-hoc-tap'));
    expect(onApplied).toHaveBeenCalledOnce();
    expect(sessionStorage.getItem('studyContextDraft')).toBeNull();
  });

  it('locks free-text edits for CP-002 previews', async () => {
    vi.mocked(apiRequest).mockImplementation(async (path) => {
      if (path === '/student/study-plans/generate') return cp002PreviewResponse as never;
      if (path === '/student/study-plans/apply') return { replayed: false, plan: { id: 'plan-1' }, tasks: [] } as never;
      if (path === '/student/lessons') return lessonsResponse as never;
      throw new Error(`Unexpected API path ${path}`);
    });
    renderGeneration();

    fireEvent.click(screen.getByRole('button', { name: 'Tạo kế hoạch bằng AI' }));
    expect(await screen.findByText('Kế hoạch cấu trúc dữ liệu')).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'Tên kế hoạch' })).not.toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'Nhiệm vụ: Cây' })).not.toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'Mô tả / mục tiêu: Cây' })).not.toBeInTheDocument();
    expect(screen.queryByRole('spinbutton', { name: 'Thời lượng (phút): Cây' })).not.toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'Hạn hoàn thành: Cây' })).not.toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'Mức ưu tiên: Cây' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận áp dụng' }));
    fireEvent.click(screen.getByRole('button', { name: 'Lưu kế hoạch' }));
    await waitFor(() => expect(apiRequest).toHaveBeenCalledWith('/student/study-plans/apply', {
      method: 'POST', body: JSON.stringify({ planPreviewRef: 'preview-1' }),
    }));
  });

  it('edits all supported fields, updates linked lesson, and sends only changed values', async () => {
    vi.mocked(apiRequest).mockImplementation(async (path) => {
      if (path === '/student/study-plans/generate') return previewResponse as never;
      if (path === '/student/lessons') return lessonsResponse as never;
      if (path === '/student/study-plans/apply') return { replayed: false, plan: { id: 'plan-1' }, tasks: [] } as never;
      throw new Error(`Unexpected API path ${path}`);
    });
    renderGeneration();

    fireEvent.click(screen.getByRole('button', { name: 'Tạo kế hoạch bằng AI' }));
    expect(await screen.findByRole('textbox', { name: 'Tên kế hoạch' })).toHaveValue('Kế hoạch cấu trúc dữ liệu');
    expect(await screen.findByText('Cây nhị phân')).toBeInTheDocument();
    fireEvent.change(screen.getByRole('textbox', { name: 'Tên kế hoạch' }), { target: { value: 'Kế hoạch cây AVL' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Nhiệm vụ: Cây' }), { target: { value: 'Ôn cây AVL' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Mô tả / mục tiêu: Cây' }), { target: { value: 'Hiểu cây cân bằng AVL' } });
    fireEvent.change(screen.getByLabelText('Thời lượng (phút): Cây'), { target: { value: '75' } });
    fireEvent.change(screen.getByLabelText('Hạn hoàn thành: Cây'), { target: { value: '2099-11-15' } });
    fireEvent.change(screen.getByLabelText('Mức ưu tiên: Cây'), { target: { value: 'LOW' } });

    expect(await screen.findByText('Cây AVL')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận áp dụng' }));
    fireEvent.click(screen.getByRole('button', { name: 'Lưu kế hoạch' }));
    await waitFor(() => expect(apiRequest).toHaveBeenCalledWith('/student/study-plans/apply', {
      method: 'POST', body: JSON.stringify({
        planPreviewRef: 'preview-1', planTitle: 'Kế hoạch cây AVL', taskEdits: [{
          previewTaskId: 'task-preview-1', title: 'Ôn cây AVL', goal: 'Hiểu cây cân bằng AVL', expectedMinutes: 75,
          dueDate: new Date(2099, 10, 15, 23, 59, 59, 999).toISOString(), priority: 'LOW',
        }],
      }),
    }));
  });

  it.each([
    ['blank plan title', 'Tên kế hoạch', ''],
    ['blank task title', 'Nhiệm vụ: Cây', '   '],
    ['blank task goal', 'Mô tả / mục tiêu: Cây', '  '],
    ['zero duration', 'Thời lượng (phút): Cây', '0'],
    ['fractional duration', 'Thời lượng (phút): Cây', '1.5'],
    ['blank priority', 'Mức ưu tiên: Cây', ''],
    ['invalid priority', 'Mức ưu tiên: Cây', 'INVALID'],
    ['due date after preview deadline', 'Hạn hoàn thành: Cây', '2099-12-02'],
  ])('blocks Apply and associates a visible error for %s', async (_caseName, label, value) => {
    vi.mocked(apiRequest).mockImplementation(async (path) => {
      if (path === '/student/study-plans/generate') return previewResponse as never;
      if (path === '/student/lessons') return lessonsResponse as never;
      throw new Error(`Unexpected API path ${path}`);
    });
    renderGeneration();

    fireEvent.click(screen.getByRole('button', { name: 'Tạo kế hoạch bằng AI' }));
    const field = await screen.findByLabelText(label);
    fireEvent.change(field, { target: { value } });
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận áp dụng' }));

    await waitFor(() => expect(field).toHaveAttribute('aria-invalid', 'true'));
    const errorId = field.getAttribute('aria-describedby');
    expect(errorId).toBeTruthy();
    expect(document.getElementById(errorId!)).toBeVisible();
    expect(screen.getByRole('button', { name: 'Từ chối đề xuất' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(apiRequest).not.toHaveBeenCalledWith('/student/study-plans/apply', expect.anything());
  });

  it('shows pending and API error states', async () => {
    let rejectGeneration: ((error: Error) => void) | undefined;
    vi.mocked(apiRequest).mockImplementation((path) => path === '/student/study-plans/generate'
      ? new Promise((_, reject) => { rejectGeneration = reject; }) as never
      : Promise.reject(new Error(`Unexpected API path ${path}`)) as never);
    renderGeneration();

    fireEvent.click(screen.getByRole('button', { name: 'Tạo kế hoạch bằng AI' }));
    expect(await screen.findByRole('button', { name: 'Đang tạo bản xem trước…' })).toBeDisabled();
    await act(async () => rejectGeneration?.(new ApiError(502, 'AI_CONNECTION_FAILURE', 'AI runtime unavailable.', [])));

    expect(await screen.findByRole('alert')).toHaveTextContent('AI runtime unavailable.');
    expect(screen.getByRole('button', { name: 'Tạo kế hoạch bằng AI' })).toBeEnabled();
  });

  it('shows expired-plan guidance without a generate action until a fresh context exists', () => {
    renderGeneration({
      currentPlan: { goal: 'Mục tiêu cũ', availableMinutesPerWeek: 120, endDate: '2020-01-02T00:00:00.000Z' },
      draft: null,
    });

    expect(screen.getByText(/Kế hoạch hiện tại đã quá hạn/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Tạo kế hoạch mới bằng AI' })).not.toBeInTheDocument();
  });
});
