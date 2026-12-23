import { expect, test } from '@playwright/test';

test.use({ timezoneId: 'Asia/Ho_Chi_Minh' });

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
  const savedTasks = [
    { id: 'task-1', topic: { id: 'topic-1', name: 'Cây' }, lessonId: 'lesson-z-avl', lessonTitle: 'Cây AVL',
      title: 'Ôn cây AVL', goal: 'Hiểu cây cân bằng AVL', expectedMinutes: 75, dueDate: '2098-11-20T16:59:59.999Z',
      priority: 'LOW', status: 'TODO', completedAt: null },
    { id: 'task-2', topic: { id: 'topic-2', name: 'Đồ thị' }, lessonId: 'lesson-graph-path', lessonTitle: 'Đường đi trên đồ thị',
      title: 'Tìm đường đi ngắn nhất', goal: 'Dùng thuật toán Dijkstra', expectedMinutes: 90, dueDate: '2098-11-25T16:59:59.999Z',
      priority: 'HIGH', status: 'TODO', completedAt: null },
  ];
  await page.route('**/api/v1/student/study-plans/current', (route) => route.fulfill({ json: applied ? {
    plan: { id: 'plan-2', title: 'Kế hoạch cây AVL', goal: 'Học cây mới', availableMinutesPerWeek: 300,
      startDate: '2098-01-01T00:00:00.000Z', endDate: '2098-12-01T00:00:00.000Z', status: 'ACTIVE' },
    tasks: savedTasks,
  } : { plan: { id: 'plan-1', title: 'Kế hoạch cũ', goal: 'Mục tiêu cũ', availableMinutesPerWeek: 120,
    startDate: '2098-01-01T00:00:00.000Z', endDate: '2098-12-01T00:00:00.000Z', status: 'ACTIVE' }, tasks: [] } }));
  await page.route('**/api/v1/student/study-plans', (route) => route.fulfill({ json: { items: applied ? [{
    id: 'plan-2', title: 'Kế hoạch cây AVL', goal: 'Học cây mới', availableMinutesPerWeek: 300,
    startDate: '2098-01-01T00:00:00.000Z', endDate: '2098-12-01T00:00:00.000Z', status: 'ACTIVE', createdAt: '2098-01-01T00:00:00.000Z',
    tasks: savedTasks,
  }] : [] } }));
  await page.route('**/api/v1/student/study-context/validate', (route) => route.fulfill({ json: {
    goal: 'Học cây mới', availableMinutesPerWeek: 300, targetDeadline: '2098-12-01T16:59:59.999Z',
  } }));
  await page.route('**/api/v1/student/lessons', (route) => route.fulfill({ json: { items: [
    { id: 'lesson-a-basic', title: 'Cây nhị phân', description: 'Cây trong cấu trúc dữ liệu', expectedMinutes: 45,
      topic: { id: 'topic-1', name: 'Cây', course: { id: 'course-1', name: 'Tin học' } }, quizId: null, status: 'NOT_STARTED', lastScore: null },
    { id: 'lesson-z-avl', title: 'Cây AVL', description: 'Cây cân bằng và phép xoay', expectedMinutes: 45,
      topic: { id: 'topic-1', name: 'Cây', course: { id: 'course-1', name: 'Tin học' } }, quizId: null, status: 'NOT_STARTED', lastScore: null },
    { id: 'lesson-graph-path', title: 'Đường đi trên đồ thị', description: 'Đường đi ngắn nhất bằng Dijkstra', expectedMinutes: 45,
      topic: { id: 'topic-2', name: 'Đồ thị', course: { id: 'course-1', name: 'Tin học' } }, quizId: null, status: 'NOT_STARTED', lastScore: null },
  ] } }));
  let generateCount = 0;
  await page.route('**/api/v1/student/study-plans/generate', (route) => {
    generateCount += 1;
    return route.fulfill({ json: {
      planPreviewRef: 'preview-1', expiresAt: '2098-01-01T00:00:00.000Z', preview: {
        planTitle: 'Kế hoạch cây mới', goal: 'Học cây mới', availableMinutesPerWeek: 300, targetDeadline: '2098-12-01T16:59:59.999Z',
        tasks: [
          { previewTaskId: 'preview-task-1', topic: { id: 'topic-1', name: 'Cây' }, title: 'Ôn cây', goal: 'Nắm khái niệm',
            expectedMinutes: 60, dueDate: '2098-11-01T00:00:00.000Z', priority: 'HIGH', reason: null },
          { previewTaskId: 'preview-task-2', topic: { id: 'topic-2', name: 'Đồ thị' }, title: 'Ôn đồ thị', goal: 'Hiểu đường đi',
            expectedMinutes: 45, dueDate: '2098-12-01T09:00:00.000Z', priority: 'MEDIUM', reason: null },
        ],
      },
    } });
  });
  let applyCount = 0;
  let applyBody: unknown;
  await page.route('**/api/v1/student/study-plans/apply', async (route) => {
    applyCount += 1;
    applyBody = route.request().postDataJSON();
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
  await expect(page.getByRole('heading', { name: 'Tạo mục tiêu mới' })).not.toBeVisible();
  await page.getByRole('button', { name: 'Đóng bản xem trước' }).click();
  await expect(page.getByRole('heading', { name: 'Tạo mục tiêu mới' })).toBeVisible();
  expect(applyCount).toBe(0);

  await page.getByRole('button', { name: 'Tạo kế hoạch mới bằng AI' }).click();
  await page.getByRole('button', { name: 'Từ chối đề xuất' }).click();
  await expect(page.getByRole('heading', { name: 'Tạo mục tiêu mới' })).toBeVisible();
  expect(applyCount).toBe(0);

  await page.getByRole('button', { name: 'Tạo kế hoạch mới bằng AI' }).click();
  await expect(page.getByLabel('Tên kế hoạch')).toBeVisible();
  await expect(page.getByText('Cây nhị phân')).toBeVisible();
  await page.getByRole('button', { name: 'Xác nhận áp dụng' }).click();
  await expect(page.getByRole('dialog', { name: 'Xác nhận lưu kế hoạch' })).toBeVisible();
  await page.getByRole('button', { name: 'Hủy' }).click();

  const tabOrder = [
    'Tên kế hoạch', 'Nhiệm vụ: Cây', 'Mô tả / mục tiêu: Cây', 'Thời lượng (phút): Cây', 'Hạn hoàn thành: Cây', 'Mức ưu tiên: Cây',
    'Nhiệm vụ: Đồ thị', 'Mô tả / mục tiêu: Đồ thị', 'Thời lượng (phút): Đồ thị', 'Hạn hoàn thành: Đồ thị', 'Mức ưu tiên: Đồ thị',
    'Xác nhận áp dụng', 'Từ chối đề xuất',
  ];
  for (const viewport of [{ width: 1280, height: 900 }, { width: 375, height: 812 }]) {
    await page.setViewportSize(viewport);
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.getByRole('button', { name: 'Đóng bản xem trước' }).focus();
    for (const label of tabOrder) {
      const target = label === 'Tên kế hoạch' ? page.getByLabel(label)
        : label === 'Xác nhận áp dụng' || label === 'Từ chối đề xuất' ? page.getByRole('button', { name: label })
          : page.getByLabel(label);
      for (let attempt = 0; attempt < 4; attempt += 1) {
        await page.keyboard.press('Tab');
        if (await target.evaluate((element) => element === document.activeElement)) break;
      }
      await expect(target).toBeFocused();
    }
  }

  await expect(page.getByLabel('Tên kế hoạch')).toBeVisible();
  await expect(page.getByLabel('Nhiệm vụ: Cây')).toBeVisible();
  await expect(page.getByLabel('Mức ưu tiên: Đồ thị')).toBeVisible();
  await page.getByLabel('Tên kế hoạch').fill('Kế hoạch cây AVL');
  await page.getByLabel('Nhiệm vụ: Cây').fill('Ôn cây AVL');
  await page.getByLabel('Mô tả / mục tiêu: Cây').fill('Hiểu cây cân bằng AVL');
  await page.getByLabel('Thời lượng (phút): Cây').fill('75');
  await page.getByLabel('Hạn hoàn thành: Cây').fill('2098-11-20');
  await page.getByLabel('Mức ưu tiên: Cây').selectOption('LOW');
  await page.getByLabel('Nhiệm vụ: Đồ thị').fill('Tìm đường đi ngắn nhất');
  await page.getByLabel('Mô tả / mục tiêu: Đồ thị').fill('Dùng thuật toán Dijkstra');
  await page.getByLabel('Thời lượng (phút): Đồ thị').fill('90');
  await page.getByLabel('Hạn hoàn thành: Đồ thị').fill('2098-11-25');
  await page.getByLabel('Mức ưu tiên: Đồ thị').selectOption('HIGH');
  await expect(page.getByText('Cây AVL', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Xác nhận áp dụng' }).click();
  expect(applyCount).toBe(0);
  await page.getByRole('button', { name: 'Lưu kế hoạch' }).click();
  await expect.poll(() => applyBody).toEqual({
    planPreviewRef: 'preview-1', planTitle: 'Kế hoạch cây AVL', taskEdits: [
      { previewTaskId: 'preview-task-1', title: 'Ôn cây AVL', goal: 'Hiểu cây cân bằng AVL', expectedMinutes: 75,
        dueDate: '2098-11-20T16:59:59.999Z', priority: 'LOW' },
      { previewTaskId: 'preview-task-2', title: 'Tìm đường đi ngắn nhất', goal: 'Dùng thuật toán Dijkstra', expectedMinutes: 90,
        dueDate: '2098-11-25T16:59:59.999Z', priority: 'HIGH' },
    ],
  });
  await expect(page).toHaveURL(/\/sinh-vien\/ke-hoach-hoc-tap$/);
  const savedPlanRow = page.getByRole('row', { name: /Kế hoạch cây AVL/ });
  await expect(savedPlanRow).toBeVisible();
  await savedPlanRow.getByRole('button', { name: 'Xem chi tiết' }).click();
  await expect(page.getByRole('region', { name: 'Chi tiết Kế hoạch cây AVL' }).getByRole('heading', { name: 'Ôn cây AVL' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tạo kế hoạch mới bằng AI' })).not.toBeVisible();
  await expect(page.getByText('Tạo kế hoạch mới từ mục tiêu hiện tại')).not.toBeVisible();
  expect(generateCount).toBe(3);
  expect(applyCount).toBe(1);
});

test('Student study-plan list expands one row on mobile without adjustment actions', async ({ page }) => {
  await loginAsStudent(page);
  await page.setViewportSize({ width: 375, height: 812 });
  await page.route('**/api/v1/student/study-plans', (route) => route.fulfill({ json: { items: [
    { id: 'plan-1', title: 'Kế hoạch hiện tại', goal: 'Học cây', availableMinutesPerWeek: 300,
      startDate: '2098-01-01T00:00:00.000Z', endDate: '2098-12-01T00:00:00.000Z', status: 'ACTIVE', createdAt: '2098-01-01T00:00:00.000Z',
      tasks: [{ id: 'task-1', topic: { id: 'topic-1', name: 'Cây' }, lessonId: null, lessonTitle: null, title: 'Ôn cây', goal: 'Nắm khái niệm',
        expectedMinutes: 60, dueDate: '2098-11-01T00:00:00.000Z', priority: 'HIGH', status: 'TODO', completedAt: null }] },
    { id: 'plan-archived', title: 'Kế hoạch lưu trữ', goal: 'Ôn đại số', availableMinutesPerWeek: 120,
      startDate: '2097-01-01T00:00:00.000Z', endDate: '2097-06-01T00:00:00.000Z', status: 'ARCHIVED', createdAt: '2097-01-01T00:00:00.000Z', tasks: [] },
  ] } }));
  await page.goto('/sinh-vien/ke-hoach-hoc-tap');
  await expect(page.getByRole('table', { name: 'Danh sách kế hoạch học tập' })).toBeVisible();
  const plansTable = page.getByRole('table', { name: 'Danh sách kế hoạch học tập' });
  await expect(page.getByRole('heading', { name: 'Kế hoạch học tập', level: 1 })).toHaveCSS('color', 'rgb(25, 97, 92)');
  await expect(plansTable.locator('thead')).toHaveCSS('background-color', 'rgb(25, 97, 92)');
  await expect(plansTable.locator('thead')).toHaveCSS('color', 'rgb(255, 255, 255)');
  const activeRow = plansTable.getByRole('row').filter({ hasText: 'Kế hoạch hiện tại' }).first();
  const activeActionCell = activeRow.locator('td').last();
  const activeToggle = activeRow.getByRole('button', { name: 'Xem chi tiết' });
  await activeToggle.focus();
  await expect(activeActionCell.getByRole('tooltip')).toBeVisible();
  await activeToggle.click();
  await expect(activeRow.getByRole('button', { name: 'Thu gọn' })).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('region', { name: 'Chi tiết Kế hoạch hiện tại' })).toContainText('Ôn cây');
  await expect(page.getByRole('region', { name: 'Chi tiết Kế hoạch hiện tại' })
    .getByRole('link', { name: 'Điều chỉnh kế hoạch bằng AI' })).toHaveCount(0);

  const archivedRow = plansTable.getByRole('row').filter({ hasText: 'Kế hoạch lưu trữ' }).first();
  const archivedToggle = archivedRow.getByRole('button', { name: 'Xem chi tiết' });
  await archivedToggle.click();
  await expect(page.getByRole('region', { name: 'Chi tiết Kế hoạch hiện tại' })).not.toBeVisible();
  const archivedDetails = page.getByRole('region', { name: 'Chi tiết Kế hoạch lưu trữ' });
  await expect(archivedDetails.getByRole('button', { name: 'Điều chỉnh kế hoạch bằng AI' })).toHaveCount(0);
  await archivedRow.getByRole('button', { name: 'Thu gọn' }).click();
  await expect(archivedDetails).not.toBeVisible();

  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('Student study-plan adjustment route is no longer available', async ({ page }) => {
  await loginAsStudent(page);
  const response = await page.goto('/sinh-vien/ke-hoach-hoc-tap/dieu-chinh');
  expect(response?.status()).toBe(404);
});
