import { expect, test } from '@playwright/test';

test('Teacher analyzes, saves, reopens history, publishes practice, then Student reads it', async ({ page }) => {
  let role: 'TEACHER' | 'STUDENT' = 'TEACHER';
  let row: Record<string, unknown> | undefined;
  let createBody: Record<string, unknown> | undefined;
  let analysisCalls = 0;
  let reportSaved = false;
  const createdAt = '2026-12-01T00:00:00.000Z';
  const topic = { id: 'topic-1', name: 'SQL', course: { id: 'course-1', name: 'Database' } };
  const student = { id: 'student-1', fullName: 'Student One' };
  const teacher = { id: 'teacher-1', fullName: 'Teacher One' };
  await page.addInitScript(() => sessionStorage.setItem('accessToken', 'mock-e2e-token'));
  page.on('dialog', (dialog) => void dialog.accept());
  await page.route('**/api/v1/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace('/api/v1', '');
    const method = request.method();
    const json = (value: unknown, status = 200) => route.fulfill({ status, json: value });
    if (path === '/me') return json({ id: role === 'TEACHER' ? teacher.id : student.id, fullName: role === 'TEACHER' ? teacher.fullName : student.fullName, email: 'e2e@example.test', role, status: 'ACTIVE' });
    if (path === '/teacher/classes') return json({ items: [{ id: 'class-1', name: 'Class One' }] });
    if (path === '/teacher/classes/class-1/dashboard') return json({ class: { id: 'class-1', name: 'Class One' },
      studentCount: 1, classAverageScore: 55, classCompletionRate: null, overdueTaskCount: 0,
      topicAverageScores: [], needsAttentionStudents: [], progressWarnings: [] });
    if (path === '/teacher/classes/class-1/analysis' && method === 'POST') {
      analysisCalls += 1;
      return json({ analysisRef: 'analysis-ref-1', expiresAt: '2099-01-01T00:00:00.000Z', result: {
        summary: 'Saved insight', weakTopics: [], progressIssues: [], attentionGroups: [],
        recommendations: [{ title: 'Review SQL', description: 'Practice JOIN' }],
      } });
    }
    if (path === '/teacher/classes/class-1/analysis-reports' && method === 'POST') {
      expect(request.postDataJSON()).toEqual({ analysisRef: 'analysis-ref-1' });
      reportSaved = true;
      return json({ id: 'report-1', replayed: false }, 201);
    }
    if (path === '/teacher/classes/class-1/analysis-reports/report-1') {
      return json({ id: 'report-1', classId: 'class-1', createdAt, summary: 'Saved insight',
        inputSnapshot: {}, analysisResult: { summary: 'Saved insight', recommendations: [
          { title: 'Review SQL', description: 'Practice JOIN' },
        ] } });
    }
    if (path === '/teacher/classes/class-1/analysis-reports') {
      return json({ items: reportSaved ? [{ id: 'report-1', classId: 'class-1', createdAt, summary: 'Saved insight' }] : [],
        meta: { page: 1, limit: 20, total: reportSaved ? 1 : 0, totalPages: reportSaved ? 1 : 0 } });
    }
    if (path.endsWith('/students')) return json({ items: [{ student }] });
    if (path.endsWith('/practice-resources')) return json({ topics: [topic], items: [], meta: { page: 1, limit: 1, total: 0, totalPages: 0 } });
    if (path === '/teacher/classes/class-1/practice-recommendations' && method === 'POST') {
      createBody = request.postDataJSON() as Record<string, unknown>;
      row = { ...createBody, id: 'practice-1', classId: 'class-1', student, teacher, topic,
        status: 'DRAFT', version: 1, createdAt, updatedAt: createdAt, publishedAt: null,
        completedAt: null, latestScore: null, attachment: null, customQuiz: { title: '', questions: [] } };
      return json(row, 201);
    }
    if (path === '/teacher/classes/class-1/practice-recommendations/practice-1' && method === 'PATCH' && row) {
      row = { ...row, ...request.postDataJSON(), version: Number(row.version) + 1 };
      return json(row);
    }
    if (path === '/teacher/classes/class-1/practice-recommendations/practice-1/publish' && method === 'POST' && row) {
      row = { ...row, status: 'PUBLISHED', publishedAt: createdAt, version: Number(row.version) + 1 };
      return json(row);
    }
    if (path === '/student/practice-recommendations/practice-1' && row?.status === 'PUBLISHED') {
      const publicRow = Object.fromEntries(Object.entries(row).filter(([key]) =>
        key !== 'sourceReportId' && key !== 'recommendationIndex'));
      return json(publicRow);
    }
    return json({ code: 'UNEXPECTED_ROUTE', path, method }, 500);
  });

  await page.goto('/giao-vien/lop-hoc/class-1/phan-tich-ai');
  await page.getByRole('button', { name: 'Phân tích lớp bằng AI' }).click();
  await expect(page.getByText('Review SQL')).toBeVisible();
  await page.getByRole('button', { name: 'Lưu báo cáo' }).click();
  await page.getByRole('link', { name: 'Xem lịch sử' }).click();
  await expect(page).toHaveURL(/\/lich-su-phan-tich$/);
  await page.reload();
  await page.getByRole('button', { name: 'Xem chi tiết' }).click();
  await expect(page.getByText('Practice JOIN')).toBeVisible();
  await page.getByRole('button', { name: 'Tạo đề xuất luyện tập' }).click();
  await expect(page.getByRole('textbox', { name: 'Tiêu đề', exact: true })).toHaveValue('Review SQL');
  await page.getByLabel('Sinh viên').selectOption('student-1');
  await page.getByLabel('Chủ đề').selectOption('topic-1');
  await page.getByLabel('Hướng dẫn luyện tập').fill('Read the saved SQL report and practice JOIN.');
  await page.getByRole('button', { name: 'Lưu nháp', exact: true }).click();
  await expect(page.getByText('Đã lưu bản nháp.')).toBeVisible();
  expect(createBody).toMatchObject({ sourceReportId: 'report-1', recommendationIndex: 0,
    studentId: 'student-1', topicId: 'topic-1', title: 'Review SQL' });
  await page.getByRole('button', { name: 'Hoàn tất đề xuất' }).click();
  await expect(page.getByRole('button', { name: 'Gửi cho sinh viên' })).toBeEnabled();
  await page.getByRole('button', { name: 'Gửi cho sinh viên' }).click();
  await expect(page.getByText('Đã gửi đề xuất cho sinh viên.')).toBeVisible();
  expect(analysisCalls).toBe(1);

  role = 'STUDENT';
  await page.goto('/sinh-vien/de-xuat-luyen-tap/practice-1');
  await expect(page.getByRole('heading', { name: 'Review SQL' })).toBeVisible();
  await expect(page.getByText('Read the saved SQL report and practice JOIN.')).toBeVisible();
});
