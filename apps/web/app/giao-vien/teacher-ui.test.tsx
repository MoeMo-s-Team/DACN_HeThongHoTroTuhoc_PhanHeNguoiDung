import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiRequest } from '../auth/api';
import { renderQuery } from '../quan-tri/test-support';
import { TeacherShell } from './teacher-shell';
import TeacherClassesPage from './lop-hoc/page';
import { ClassDashboard } from './lop-hoc/[classId]/tong-quan/class-dashboard';
import { ClassStudents } from './lop-hoc/[classId]/sinh-vien/class-students';
import { TeacherStudentDetail } from './lop-hoc/[classId]/sinh-vien/[studentId]/student-detail';
import { ClassHistory } from './lop-hoc/[classId]/lich-su-phan-tich/class-history';
import { ClassAnalysis } from './lop-hoc/[classId]/phan-tich-ai/class-analysis';
import { StudentFeedback } from '../phan-hoi/gui/student-feedback';

const auth = vi.hoisted(() => ({
  user: {
    id: 'teacher-1',
    fullName: 'Cô Nguyễn Thị Hoa',
    email: 'teacher@example.test',
    role: 'TEACHER',
    status: 'ACTIVE',
  },
  status: 'authenticated',
  logout: vi.fn(),
  replace: vi.fn(),
}));

vi.mock('../auth/auth-context', () => ({ useAuth: () => auth }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: auth.replace }),
  usePathname: () => window.location.pathname,
  useSearchParams: () => new URLSearchParams(window.location.search),
}));
vi.mock('../auth/api', async (importOriginal) => ({ ...await importOriginal<typeof import('../auth/api')>(), apiRequest: vi.fn() }));

describe('Teacher UI Flow', () => {
  beforeEach(() => {
    vi.mocked(apiRequest).mockReset();
    auth.logout.mockReset();
    auth.replace.mockReset();
    auth.user.role = 'TEACHER';
    auth.status = 'authenticated';
  });

  afterEach(cleanup);

  const analysisDashboard = {
    class: { id: 'cls-1', name: 'Lớp SE' },
    studentCount: 1, classAverageScore: 55, classCompletionRate: null, overdueTaskCount: 0,
    topicAverageScores: [], needsAttentionStudents: [], progressWarnings: [],
  };
  const completedAnalysis = {
    analysisRef: 'opaque-ref', expiresAt: '2099-01-01T00:00:00.000Z',
    result: {
      summary: 'Cần củng cố chủ đề nền tảng.',
      weakTopics: [{ topicId: 'topic-1', topicName: 'Hàm số', reason: 'Điểm dưới 60.' }],
      progressIssues: [], attentionGroups: [],
      recommendations: [{ title: 'Ôn Hàm số', description: 'Ôn trong buổi tới.' }],
    },
  };

  it('analyzes once and saves only after the teacher chooses to save', async () => {
    vi.mocked(apiRequest)
      .mockResolvedValueOnce(analysisDashboard)
      .mockResolvedValueOnce(completedAnalysis)
      .mockResolvedValueOnce({ id: 'report-1', replayed: false });
    renderQuery(<ClassAnalysis classId="cls-1" />);

    fireEvent.click(await screen.findByRole('button', { name: 'Phân tích lớp bằng AI' }));
    expect(await screen.findByText(completedAnalysis.result.summary)).toBeVisible();
    expect(screen.getByText('Ôn Hàm số')).toBeVisible();
    expect(apiRequest).toHaveBeenCalledTimes(2);
    expect(apiRequest).toHaveBeenNthCalledWith(2, '/teacher/classes/cls-1/analysis', { method: 'POST' });

    fireEvent.click(screen.getByRole('button', { name: 'Lưu báo cáo' }));
    expect(await screen.findByRole('link', { name: 'Xem lịch sử' })).toHaveAttribute('href', '/giao-vien/lop-hoc/cls-1/lich-su-phan-tich');
    expect(apiRequest).toHaveBeenNthCalledWith(3, '/teacher/classes/cls-1/analysis-reports', {
      method: 'POST', body: JSON.stringify({ analysisRef: 'opaque-ref' }),
    });
  });

  it.each([
    [422, 'INSUFFICIENT_DATA', 'Chưa đủ dữ liệu để phân tích lớp.'],
    [422, 'AI_INPUT_TOO_LARGE', 'Dữ liệu lớp vượt giới hạn xử lý của AI.'],
    [502, 'AI_RUNTIME_FAILURE', 'AI tạm thời chưa thể phân tích lớp. Vui lòng thử lại sau.'],
  ])('reports analysis failure %i %s without a save action', async (status, code, message) => {
    vi.mocked(apiRequest).mockResolvedValueOnce(analysisDashboard).mockRejectedValueOnce(new ApiError(status, code, 'Error'));
    renderQuery(<ClassAnalysis classId="cls-1" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Phân tích lớp bằng AI' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(screen.queryByRole('button', { name: 'Lưu báo cáo' })).not.toBeInTheDocument();
  });

  it('requires a new analysis if the save reference has expired', async () => {
    vi.mocked(apiRequest).mockResolvedValueOnce(analysisDashboard).mockResolvedValueOnce(completedAnalysis)
      .mockRejectedValueOnce(new ApiError(409, 'CONTEXT_INVALID_OR_EXPIRED', 'Error'));
    renderQuery(<ClassAnalysis classId="cls-1" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Phân tích lớp bằng AI' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Lưu báo cáo' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Kết quả không còn khả dụng. Vui lòng phân tích lại.');
    expect(screen.getByRole('button', { name: 'Lưu báo cáo' })).toBeDisabled();
  });

  it('renders navigation and logout in TeacherShell', async () => {
    renderQuery(
      <TeacherShell currentPath="/giao-vien/lop-hoc">
        <p>Teacher Area</p>
      </TeacherShell>,
    );

    expect(screen.getByRole('link', { name: 'Danh sách lớp học' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Hồ sơ' })).toHaveAttribute('href', '/tai-khoan/ho-so');
    expect(screen.getByRole('link', { name: 'Gửi phản hồi' })).toHaveAttribute('href', '/phan-hoi/gui');

    fireEvent.click(screen.getByRole('button', { name: 'Đăng xuất' }));
    await waitFor(() => expect(auth.replace).toHaveBeenCalledWith('/dang-nhap'));
    expect(auth.logout).toHaveBeenCalledOnce();
  });

  it('lets a teacher submit feedback and confirms it without navigating', async () => {
    vi.mocked(apiRequest).mockResolvedValueOnce({
      id: 'feedback-1', tag: 'AI_PERFORMANCE', rating: 5, content: 'Phân tích hữu ích.',
      createdAt: '2026-12-11T08:00:00.000Z',
    });
    renderQuery(<StudentFeedback role="TEACHER" />);
    expect(screen.getByText(/Giáo viên · Giảng dạy/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Nhóm phản hồi *'), { target: { value: 'AI_PERFORMANCE' } });
    fireEvent.click(screen.getByRole('radio', { name: '5 sao' }));
    fireEvent.change(screen.getByLabelText('Nội dung phản hồi *'), { target: { value: 'Phân tích hữu ích.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Gửi phản hồi' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Đã gửi phản hồi. Cảm ơn bạn!');
    expect(apiRequest).toHaveBeenCalledWith('/feedback', {
      method: 'POST',
      body: JSON.stringify({ tag: 'AI_PERFORMANCE', rating: 5, content: 'Phân tích hữu ích.' }),
    });
    expect(auth.replace).not.toHaveBeenCalled();
  });

  it('redirects unauthorized student away from TeacherShell', async () => {
    auth.user.role = 'STUDENT';
    renderQuery(
      <TeacherShell currentPath="/giao-vien/lop-hoc">
        <p>Forbidden</p>
      </TeacherShell>,
    );

    expect(screen.queryByText('Forbidden')).not.toBeInTheDocument();
    await waitFor(() => expect(auth.replace).toHaveBeenCalledWith('/sinh-vien/tong-quan'));
  });

  it('renders class list and empty state for SCR-TEA-001', async () => {
    vi.mocked(apiRequest).mockResolvedValueOnce({
      items: [
        { id: 'cls-1', name: 'Lớp 10A1' },
        { id: 'cls-2', name: 'Lớp 11B2' },
      ],
    });

    renderQuery(<TeacherClassesPage />);
    expect(await screen.findByText('Lớp 10A1')).toBeInTheDocument();
    expect(screen.getByText('Lớp 11B2')).toBeInTheDocument();
    expect(screen.getAllByText('Bảng theo dõi lớp →')).toHaveLength(2);
  });

  it('renders dashboard metrics, weak topics, and needs attention students for SCR-TEA-002', async () => {
    vi.mocked(apiRequest).mockResolvedValueOnce({
      class: { id: 'cls-1', name: 'Lớp 10A1' },
      studentCount: 30,
      classAverageScore: 65.1,
      classCompletionRate: 55.8,
      overdueTaskCount: 5,
      dataCoverage: {
        assessedStudentCount: 18, latestAssessmentResultCount: 28,
        currentPlanStudentCount: 19, currentPlanWithTasksStudentCount: 17,
        completedTaskCount: 67, totalTaskCount: 120,
      },
      topicAverageScores: [
        { topic: { id: 'top-1', name: 'Hàm số bậc nhất' }, averageScore: 52.0, weakTopic: true, assessedStudentCount: 12 },
        { topic: { id: 'top-2', name: 'Hình học phẳng' }, averageScore: 75.0, weakTopic: false, assessedStudentCount: 16 },
      ],
      needsAttentionStudents: [
        {
          studentId: 'st-1',
          fullName: 'Trần Văn An',
          reasons: ['Điểm trung bình dưới 60 (52.0)', 'Có 3 nhiệm vụ quá hạn'],
        },
      ],
      progressWarnings: [
        {
          studentId: 'st-1',
          fullName: 'Trần Văn An',
          actualProgress: 40,
          expectedProgress: 65,
        },
      ],
    });

    renderQuery(<ClassDashboard classId="cls-1" />);

    expect(await screen.findByText('Bảng theo dõi: Lớp 10A1')).toBeInTheDocument();
    expect(screen.getByText('30')).toBeInTheDocument(); // studentCount
    expect(screen.getByText('65.1')).toBeInTheDocument(); // classAverageScore
    expect(screen.getByText('Hàm số bậc nhất')).toBeInTheDocument();
    expect(screen.getByText('18/30 sinh viên có điểm · 28 kết quả mới nhất')).toBeInTheDocument();
    expect(screen.getByText('19/30 sinh viên có kế hoạch · 17 có nhiệm vụ')).toBeInTheDocument();
    expect(screen.getByText('67/120 nhiệm vụ hoàn thành')).toBeInTheDocument();
    expect(screen.getByText('12 sinh viên có điểm')).toBeInTheDocument();
    expect(screen.getByText('Từ kế hoạch hiện tại')).toBeInTheDocument();
    expect(screen.getAllByText('Trần Văn An')).toHaveLength(2);
    expect(screen.getByText('Điểm trung bình dưới 60 (52.0)')).toBeInTheDocument();
  });

  it('identifies missing scores and plans on the class dashboard', async () => {
    vi.mocked(apiRequest).mockResolvedValueOnce({
      class: { id: 'cls-1', name: 'Lớp 10A1' },
      studentCount: 1,
      classAverageScore: null,
      classCompletionRate: null,
      overdueTaskCount: 0,
      dataCoverage: {
        assessedStudentCount: 0, latestAssessmentResultCount: 0,
        currentPlanStudentCount: 0, currentPlanWithTasksStudentCount: 0,
        completedTaskCount: 0, totalTaskCount: 0,
      },
      topicAverageScores: [],
      needsAttentionStudents: [],
      progressWarnings: [],
    });
    renderQuery(<ClassDashboard classId="cls-1" />);
    expect(await screen.findByText('Chưa có điểm theo chủ đề.')).toBeInTheDocument();
    expect(screen.getAllByText('N/A')).toHaveLength(2);
    expect(screen.getByText('0/1 sinh viên có điểm · 0 kết quả mới nhất')).toBeInTheDocument();
    expect(screen.getByText('0/1 sinh viên có kế hoạch · 0 có nhiệm vụ')).toBeInTheDocument();
    expect(screen.getByText('0/0 nhiệm vụ hoàn thành')).toBeInTheDocument();
    expect(screen.getByText('Chưa có cảnh báo tiến độ học tập.')).toBeInTheDocument();
  });

  it('renders student roster for SCR-TEA-003', async () => {
    vi.mocked(apiRequest).mockResolvedValueOnce({
      class: { id: 'cls-1', name: 'Lớp 10A1' },
      items: [
        {
          student: { id: 'st-1', fullName: 'Trần Văn An' },
          averageScore: 52.0,
          completionRate: 45.0,
          overdueTaskCount: 3,
          needsAttention: true,
        },
        {
          student: { id: 'st-2', fullName: 'Lê Thị Bình' },
          averageScore: 85.0,
          completionRate: 90.0,
          overdueTaskCount: 0,
          needsAttention: false,
        },
      ],
    });

    renderQuery(<ClassStudents classId="cls-1" />);

    expect(await screen.findByText('Danh sách sinh viên: Lớp 10A1')).toBeInTheDocument();
    expect(screen.getByText('Trần Văn An')).toBeInTheDocument();
    expect(screen.getByText('Lê Thị Bình')).toBeInTheDocument();
    expect(screen.getAllByText('Cần chú ý')).toHaveLength(2);
    expect(screen.getByText('Bình thường')).toBeInTheDocument();
  });

  it('renders student detail with read-only notice for SCR-TEA-004', async () => {
    vi.mocked(apiRequest).mockResolvedValueOnce({
      student: { id: 'st-1', fullName: 'Trần Văn An' },
      metrics: {
        averageScore: 52.0,
        completionRate: 33.3,
        completedTaskCount: 1,
        totalTaskCount: 3,
        overdueTaskCount: 1,
        actualProgress: 33.3,
        expectedProgress: 65,
      },
      assessmentResults: [
        {
          topic: { id: 'top-1', name: 'Hàm số bậc nhất' },
          course: { id: 'course-1', name: 'Toán đại cương' },
          score: 52.0,
          classification: 'PRIORITY',
          evaluatedAt: '2026-11-01T10:00:00.000Z',
        },
      ],
      overdueTasks: [
        {
          title: 'Ôn tập hàm số',
          courseName: 'Toán đại cương',
          topicName: 'Hàm số bậc nhất',
          dueDate: '2026-10-31T10:00:00.000Z',
        },
      ],
      studyPlanTasks: [
        {
          id: 'task-todo',
          title: 'Ôn tập hàm số',
          courseId: 'course-1',
          courseName: 'Toán đại cương',
          topicId: 'top-1',
          topicName: 'Hàm số bậc nhất',
          dueDate: '2026-10-31T10:00:00.000Z',
          status: 'TODO',
          isOverdue: true,
        },
        {
          id: 'task-completed',
          title: 'Bài tập đã xong',
          courseId: 'course-1',
          courseName: 'Toán đại cương',
          topicId: 'top-1',
          topicName: 'Hàm số bậc nhất',
          dueDate: '2026-10-30T10:00:00.000Z',
          status: 'COMPLETED',
          isOverdue: false,
        },
        {
          id: 'task-no-assessment',
          title: 'Bài tập chưa có điểm',
          courseId: 'course-1',
          courseName: 'Toán đại cương',
          topicId: 'top-2',
          topicName: 'Phương trình',
          dueDate: '2026-11-15T10:00:00.000Z',
          status: 'TODO',
          isOverdue: false,
        },
      ],
    });

    renderQuery(<TeacherStudentDetail classId="cls-1" studentId="st-1" />);

    expect(await screen.findByText('Hồ sơ sinh viên: Trần Văn An')).toBeInTheDocument();
    expect(screen.getByText(/Chế độ chỉ đọc/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Môn học: Toán đại cương' }));
    expect(screen.getByRole('button', { name: /Chủ đề: Phương trình/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Chủ đề: Phương trình/ }));
    expect(screen.getByText('Chưa có kết quả đánh giá gần nhất cho chủ đề này.')).toBeInTheDocument();
    expect(screen.getByText('Bài tập chưa có điểm')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Chủ đề: Hàm số bậc nhất/ }));
    expect(screen.getByRole('button', { name: /Chủ đề: Hàm số bậc nhất/ })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Ưu tiên')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Ôn tập hàm số/ }));
    expect(screen.getByText('Hạn:')).toBeInTheDocument();
    expect(screen.getByText('Trạng thái:')).toBeInTheDocument();
    expect(screen.getAllByText('Quá hạn').length).toBeGreaterThan(0);
  });

  it('renders saved analysis history for SCR-TEA-006', async () => {
    vi.mocked(apiRequest).mockResolvedValueOnce({
      items: [
        {
          id: 'rep-1',
          classId: 'cls-1',
          createdAt: '2026-11-05T08:00:00.000Z',
          summary: 'Báo cáo phân tích giữa kỳ',
        },
      ],
      meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
    });
    vi.mocked(apiRequest).mockResolvedValueOnce({ items: [{ id: 'cls-1', name: 'Lớp SE' }] });

    renderQuery(<ClassHistory classId="cls-1" />);

    expect(await screen.findByText('Báo cáo phân tích giữa kỳ')).toBeInTheDocument();
    expect(screen.getByText('Xem chi tiết')).toBeInTheDocument();
  });

  it.each([
    [<ClassDashboard classId="cls-1" />, 403, 'Bạn không có quyền truy cập dữ liệu này.'],
    [<ClassStudents classId="cls-1" />, 404, 'Không tìm thấy lớp học.'],
    [<TeacherStudentDetail classId="cls-1" studentId="st-1" />, 404, 'Không tìm thấy sinh viên trong lớp này.'],
  ] as const)('shows the read error for %s (%i)', async (component, status, message) => {
    vi.mocked(apiRequest).mockRejectedValueOnce(new ApiError(status, 'REQUEST_FAILED', 'Error'));
    renderQuery(component);
    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(screen.queryByRole('button', { name: 'Thử lại' })).not.toBeInTheDocument();
  });

  it('can retry loading a class after a temporary failure', async () => {
    vi.mocked(apiRequest).mockRejectedValue(new ApiError(500, 'DATABASE_FAILURE', 'Error'));
    renderQuery(<ClassDashboard classId="cls-1" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Thử lại' }));
    await waitFor(() => expect(apiRequest).toHaveBeenCalledTimes(2));
  });

  it('shows stored snapshot and result from a later history page', async () => {
    const report = { id: 'rep-2', classId: 'cls-1', createdAt: '2026-11-05T08:00:00.000Z', summary: 'Báo cáo trang hai' };
    vi.mocked(apiRequest).mockImplementation(async (path) => {
      if (path === '/teacher/classes') return { items: [{ id: 'cls-1', name: 'Lớp SE' }] };
      if (path.endsWith('/rep-2')) return {
        ...report,
        inputSnapshot: {
          studentCount: 12,
          classAverageScore: 54,
          topicAverageScores: [{ topic: { id: 'top-1', name: 'Hàm số' }, averageScore: 54, weakTopic: true }],
          needsAttentionStudents: [{ studentId: 'st-1', fullName: 'Nguyễn Văn An', reasons: ['LOW_SCORE'] }],
          progressWarnings: [{ studentId: 'st-1', fullName: 'Nguyễn Văn An', actualProgress: 25, expectedProgress: 60 }],
        },
        analysisResult: {
          summary: report.summary,
          weakTopics: [{ topicId: 'top-1', topicName: 'Hàm số', reason: 'Điểm thấp' }],
          progressIssues: [{ studentId: 'st-1', description: 'Chậm tiến độ' }],
          attentionGroups: [{ title: 'Nhóm cần củng cố', studentIds: ['st-1'], description: 'Cần ôn tập' }],
        },
      };
      const page = path.endsWith('?page=2') ? 2 : 1;
      return { items: [page === 2 ? report : { ...report, id: 'rep-1', summary: 'Báo cáo trang một' }], meta: { page, limit: 20, total: 21, totalPages: 2 } };
    });
    renderQuery(<ClassHistory classId="cls-1" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Trang sau' }));
    expect(await screen.findByText('Báo cáo trang hai')).toBeInTheDocument();
    expect(apiRequest).toHaveBeenCalledWith('/teacher/classes/cls-1/analysis-reports?page=2');
    fireEvent.click(screen.getByRole('button', { name: 'Xem chi tiết' }));
    expect(await screen.findByText('Chế độ chỉ đọc')).toBeInTheDocument();
    expect(screen.getByText('12')).toBeInTheDocument();
    expect(screen.getByText('Hàm số')).toBeInTheDocument();
    expect(screen.getByText(/Hàm số · 54.0/)).toBeInTheDocument();
    expect(screen.getByText(/Thực tế 25% · Kỳ vọng 60%/)).toBeInTheDocument();
    expect(screen.getByText(/Nguyễn Văn An \(ID: st-1\) · LOW_SCORE/)).toBeInTheDocument();
    expect(screen.getByText(/Chậm tiến độ/)).toBeInTheDocument();
    expect(screen.getByText(/Nhóm cần củng cố/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Đóng' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(apiRequest).toHaveBeenCalledTimes(4);
  });

  it.each([
    [403, 'Bạn không có quyền truy cập dữ liệu này.'],
    [404, 'Không tìm thấy báo cáo.'],
    [200, 'Chủ đề của báo cáo cũ'],
  ] as const)('handles saved report detail status %i', async (status, message) => {
    const report = { id: 'rep-1', classId: 'cls-1', createdAt: '2026-11-05T08:00:00.000Z', summary: 'Báo cáo đã lưu' };
    vi.mocked(apiRequest).mockImplementation(async (path) => {
      if (path === '/teacher/classes') return { items: [{ id: 'cls-1', name: 'Lớp SE' }] };
      if (path.endsWith('/rep-1')) {
        if (status !== 200) throw new ApiError(status, 'REQUEST_FAILED', 'Error');
        return { ...report, inputSnapshot: {}, analysisResult: { weakTopics: ['Chủ đề của báo cáo cũ'] } };
      }
      return { items: [report], meta: { page: 1, limit: 20, total: 1, totalPages: 1 } };
    });
    renderQuery(<ClassHistory classId="cls-1" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Xem chi tiết' }));
    expect(await screen.findByText(message)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Đóng' }));
    expect(screen.getByText('Báo cáo đã lưu')).toBeInTheDocument();
  });
});
