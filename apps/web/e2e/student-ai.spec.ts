import { expect, test } from '@playwright/test';

async function loginAsStudent(page: import('@playwright/test').Page) {
  await page.goto('/dang-nhap');
  await page.getByLabel('Email').fill('student.one@example.test');
  await page.getByLabel('Mật khẩu').fill(process.env.SEED_PASSWORD ?? '');
  await page.getByRole('button', { name: 'Đăng nhập' }).click();
  await expect(page).toHaveURL(/\/sinh-vien\/tong-quan$/);
}

test('Student learning analysis renders the API AI response', async ({ page }) => {
  await loginAsStudent(page);
  await page.route('**/api/v1/student/assessment-results', (route) => route.fulfill({ json: {
    items: [{ topic: { id: 'topic-1', name: 'Cấu trúc dữ liệu' }, score: 58, classification: 'PRIORITY', evaluatedAt: '2026-11-10T00:00:00.000Z' }],
  } }));
  await page.route('**/api/v1/student/ai/learning-analysis', (route) => route.fulfill({ json: {
    summary: 'Kết quả hiện tại cho thấy bạn nên củng cố kiến thức cây nhị phân.',
    suggestions: ['Luyện thêm bài tập về cây nhị phân.'],
    strengths: ['Duy trì tiến độ ôn tập'], areasToImprove: ['Ôn cây nhị phân'],
    priorityTopics: [{ topicId: 'topic-1', topicName: 'Cấu trúc dữ liệu', reason: 'Kết quả đánh giá thuộc nhóm cần ưu tiên.' }],
    reasons: ['Kết quả hiện tại cho thấy bạn nên củng cố kiến thức cây nhị phân.', 'Luyện thêm bài tập về cây nhị phân.'],
  } }));

  await page.goto('/sinh-vien/phan-tich-ai');
  await page.getByRole('button', { name: 'Phân tích bằng AI' }).click();
  await expect(page.getByRole('heading', { name: 'Nhận định học tập' })).toBeVisible();
  await expect(page.getByText('Kết quả hiện tại cho thấy bạn nên củng cố kiến thức cây nhị phân.')).toBeVisible();
  await expect(page.getByText('Luyện thêm bài tập về cây nhị phân.')).toBeVisible();
});

test('StudyPlan Generation starts from goals and navigates to the saved plan after apply', async ({ page }) => {
  await loginAsStudent(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  let applied = false;
  await page.route('**/api/v1/student/study-plans/current', (route) => route.fulfill({ json: applied ? {
    plan: { id: 'plan-2', title: 'Kế hoạch cây mới', goal: 'Học cây mới', availableMinutesPerWeek: 300,
      startDate: '2098-01-01T00:00:00.000Z', endDate: '2098-12-01T00:00:00.000Z', status: 'ACTIVE' },
    tasks: [{ id: 'task-1', topic: { id: 'topic-1', name: 'Cây' }, lessonId: null, lessonTitle: null,
      title: 'Ôn cây', goal: 'Nắm khái niệm', expectedMinutes: 60, dueDate: '2098-11-01T00:00:00.000Z',
      priority: 'HIGH', status: 'TODO', completedAt: null }],
  } : { plan: { id: 'plan-1', title: 'Kế hoạch cũ', goal: 'Mục tiêu cũ', availableMinutesPerWeek: 120,
    startDate: '2098-01-01T00:00:00.000Z', endDate: '2098-12-01T00:00:00.000Z', status: 'ACTIVE' }, tasks: [] } }));
  await page.route('**/api/v1/student/study-context/validate', (route) => route.fulfill({ json: {
    goal: 'Học cây mới', availableMinutesPerWeek: 300, targetDeadline: '2098-12-01T00:00:00.000Z',
  } }));
  let generateCount = 0;
  await page.route('**/api/v1/student/study-plans/generate', (route) => {
    generateCount += 1;
    return route.fulfill({ json: {
      planPreviewRef: 'preview-1', expiresAt: '2098-01-01T00:00:00.000Z', preview: {
        planTitle: 'Kế hoạch cây mới', goal: 'Học cây mới', availableMinutesPerWeek: 300, targetDeadline: '2098-12-01T00:00:00.000Z',
        tasks: [{ previewTaskId: 'preview-task-1', topic: { id: 'topic-1', name: 'Cây' }, title: 'Ôn cây', goal: 'Nắm khái niệm',
          expectedMinutes: 60, dueDate: '2098-11-01T00:00:00.000Z', priority: 'HIGH', reason: null }],
      },
    } });
  });
  let applyCount = 0;
  await page.route('**/api/v1/student/study-plans/apply', async (route) => {
    applyCount += 1;
    applied = true;
    await route.fulfill({ json: { replayed: false, plan: { id: 'plan-2' }, tasks: [] } });
  });

  await page.goto('/sinh-vien/muc-tieu-hoc-tap');
  await page.getByLabel('Mục tiêu học tập *').fill('  Học cây mới  ');
  await page.getByLabel('Số giờ có thể học / tuần *').fill('5');
  await page.getByLabel('Deadline mục tiêu *').fill('2098-12-01');
  await page.getByRole('button', { name: 'Xác nhận & tiếp tục' }).click();
  await expect(page.getByText('Mục tiêu đã được xác nhận.')).toBeVisible();
  await expect(page).toHaveURL(/\/sinh-vien\/muc-tieu-hoc-tap$/);
  const currentGoal = page.getByRole('region', { name: 'Mục tiêu hiện tại', exact: true });
  await expect(currentGoal).toContainText('Học cây mới');
  const contextGrid = currentGoal.locator('..');
  await expect.poll(() => contextGrid.evaluate((element) => getComputedStyle(element).gridTemplateColumns.split(' ').length)).toBe(2);
  await page.setViewportSize({ width: 375, height: 812 });
  await expect.poll(() => contextGrid.evaluate((element) => getComputedStyle(element).gridTemplateColumns.split(' ').length)).toBe(1);
  await page.setViewportSize({ width: 1280, height: 900 });

  await page.getByRole('button', { name: 'Tạo kế hoạch mới bằng AI' }).click();
  await expect(page.getByText('Bản xem trước do AI đề xuất · Chưa lưu')).toBeVisible();
  await page.getByRole('button', { name: 'Xác nhận áp dụng' }).click();
  expect(applyCount).toBe(0);
  await page.getByRole('button', { name: 'Lưu kế hoạch' }).click();
  await expect(page).toHaveURL(/\/sinh-vien\/ke-hoach-hoc-tap$/);
  await expect(page.getByRole('heading', { name: 'Kế hoạch cây mới' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Ôn cây' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tạo kế hoạch mới bằng AI' })).not.toBeVisible();
  await expect(page.getByText('Tạo kế hoạch mới từ mục tiêu hiện tại')).not.toBeVisible();
  expect(generateCount).toBe(1);
  expect(applyCount).toBe(1);
});

test('StudyPlan Adjustment requires confirmation before applying the AI proposal', async ({ page }) => {
  await loginAsStudent(page);
  await page.route('**/api/v1/student/study-plans/current', (route) => route.fulfill({ json: {
    plan: { id: 'plan-1', title: 'Kế hoạch', goal: 'Học cây', availableMinutesPerWeek: 300,
      startDate: '2026-11-01T00:00:00.000Z', endDate: '2098-12-01T00:00:00.000Z', status: 'ACTIVE' },
    tasks: [{ id: 'task-1', title: 'Ôn cây', goal: 'Nắm khái niệm', topic: { id: 'topic-1', name: 'Cây' }, expectedMinutes: 60,
      dueDate: '2098-11-01T00:00:00.000Z', priority: 'MEDIUM', status: 'TODO', completedAt: null }],
  } }));
  await page.route('**/api/v1/student/study-plan-adjustments/generate', (route) => route.fulfill({ json: {
    adjustmentRef: 'adjustment-1', expiresAt: '2098-01-01T00:00:00.000Z', preview: { planId: 'plan-1', changes: [{
      taskId: 'task-1', title: 'Ôn cây', expectedMinutes: 45, dueDate: '2098-11-01T00:00:00.000Z', priority: 'HIGH', reason: 'Điều chỉnh tiến độ',
    }] },
  } }));
  let applyCount = 0;
  await page.route('**/api/v1/student/study-plan-adjustments/apply', async (route) => {
    applyCount += 1;
    await route.fulfill({ json: { replayed: false, updatedTasks: [], progress: {} } });
  });

  await page.goto('/sinh-vien/ke-hoach-hoc-tap/dieu-chinh');
  await page.getByRole('button', { name: 'Yêu cầu AI đề xuất điều chỉnh' }).click();
  await expect(page.getByText('Điều chỉnh tiến độ')).toBeVisible();
  await page.getByRole('button', { name: 'Chấp nhận điều chỉnh' }).click();
  expect(applyCount).toBe(0);
  await page.getByRole('button', { name: 'Xác nhận' }).click();
  await expect(page.getByText('Điều chỉnh đã được áp dụng.')).toBeVisible();
  expect(applyCount).toBe(1);
});
