import { expect, test } from '@playwright/test';

async function login(page: import('@playwright/test').Page, email = 'student.one@example.test') {
  await page.goto('/dang-nhap');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Mật khẩu').fill(process.env.SEED_PASSWORD ?? '');
  await page.getByRole('button', { name: 'Đăng nhập' }).click();
  await expect(page).toHaveURL(/\/sinh-vien\/tong-quan$/);
}

test('Student learns a lesson, saves a quiz attempt, and opens the linked task lesson', async ({ page }) => {
  await login(page);
  await page.getByRole('link', { name: 'Bài học' }).click();
  await expect(page.getByRole('heading', { name: 'Bài học', exact: true })).toBeVisible();
  const lessonCard = page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: 'Câu lệnh SELECT' }) });
  await lessonCard.getByRole('link', { name: 'Vào học' }).click();
  await expect(page.getByRole('heading', { name: 'Câu lệnh SELECT' })).toBeVisible();
  await expect(page.getByText(/SELECT xác định cột cần lấy/)).toBeVisible();
  await page.getByRole('link', { name: 'Làm Quiz' }).click();
  await expect(page.getByRole('heading', { name: 'Quiz: Câu lệnh SELECT' })).toBeVisible();
  await page.getByRole('radio', { name: 'FROM' }).check();
  await page.getByRole('radio', { name: 'Mọi cột trong bảng' }).check();
  await page.getByRole('radio', { name: '*' }).check();
  const submitResponse = page.waitForResponse((response) => response.request().method() === 'POST' && response.url().includes('/student/quizzes/'));
  await page.getByRole('button', { name: 'Nộp Quiz' }).click();
  expect((await submitResponse).status()).toBe(201);
  await expect(page.getByText('2/3 câu đúng · Điểm 66.67%')).toBeVisible();
  await expect(page.getByText('Đáp án đúng: Hai cột name và email')).toBeVisible();
  const resultUrl = page.url();
  await page.reload();
  await expect(page.getByText('2/3 câu đúng · Điểm 66.67%')).toBeVisible();

  const secondPage = await page.context().newPage();
  await login(secondPage, 'student.two@example.test');
  await secondPage.goto(resultUrl);
  await expect(secondPage.getByText('Không thể tải kết quả này.', { exact: true })).toBeVisible();
  await secondPage.close();

  await page.getByRole('link', { name: 'Quay lại bài học' }).click();
  await expect(page.getByRole('heading', { name: 'Lịch sử Quiz' })).toBeVisible();
  await expect(page.getByText(/66\.67%/).first()).toBeVisible();

  await page.goto('/sinh-vien/nhiem-vu');
  const linkedLesson = page.getByRole('link', { name: 'Vào bài học: INNER JOIN và LEFT JOIN' });
  await expect(linkedLesson).toBeVisible();
  const sharedLessonPath = await linkedLesson.getAttribute('href');
  await linkedLesson.click();
  await expect(page).toHaveURL(new RegExp(sharedLessonPath!.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$'));
  await expect(page.getByRole('heading', { name: 'INNER JOIN và LEFT JOIN' })).toBeVisible();
});

test('Student receives no fake result when quiz submission fails', async ({ page }) => {
  await login(page);
  await page.goto('/sinh-vien/bai-hoc/21000000-0000-4000-8000-000000000001/quiz');
  await page.getByRole('radio', { name: 'FROM' }).check();
  await page.getByRole('radio', { name: 'Hai cột name và email' }).check();
  await page.getByRole('radio', { name: '*' }).check();
  await page.route('**/api/v1/student/quizzes/*/attempts', (route) => route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ code: 'FAILED', message: 'failed' }) }));
  await page.getByRole('button', { name: 'Nộp Quiz' }).click();
  await expect(page.getByText('Không thể nộp Quiz. Kết quả chưa được ghi nhận; hãy thử lại.', { exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\/quiz$/);
});

test('Student manually completes an unlinked task and Dashboard progress stays consistent', async ({ page }) => {
  await login(page);
  const listResponsePromise = page.waitForResponse((response) => response.request().method() === 'GET' && response.url().endsWith('/api/v1/student/study-tasks'));
  await page.goto('/sinh-vien/nhiem-vu');
  const { items } = await listResponsePromise.then((response) => response.json()) as { items: Array<{ id: string; title: string; status: 'TODO' | 'COMPLETED'; lessonId: string | null }> };
  const selected = items.find((item) => !item.lessonId);
  expect(selected).toBeDefined();
  const row = page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: selected!.title }) });
  if (selected!.status === 'COMPLETED') {
    const reopenResponse = page.waitForResponse((item) => item.request().method() === 'PATCH' && item.url().endsWith('/student/study-tasks/' + selected!.id + '/status'));
    await row.getByRole('checkbox', { name: 'Hoàn tác hoàn thành: ' + selected!.title }).click();
    expect((await reopenResponse).status()).toBe(200);
  }
  const completeResponse = page.waitForResponse((response) => response.request().method() === 'PATCH' && response.url().endsWith('/student/study-tasks/' + selected!.id + '/status'));
  await row.getByRole('checkbox', { name: 'Đánh dấu hoàn thành: ' + selected!.title }).click();
  const updated = await completeResponse;
  expect(updated.status()).toBe(200);
  const response = await updated.json() as { progress: { completedTasks: number; totalTasks: number } };
  const progressText = response.progress.completedTasks + ' / ' + response.progress.totalTasks;
  await page.goto('/sinh-vien/tong-quan');
  await expect(page.getByText(progressText, { exact: true })).toBeVisible();
  await page.goto('/sinh-vien/tien-do');
  await expect(page.getByText(progressText + ' nhiệm vụ hoàn thành')).toBeVisible();
  await page.reload();
  await expect(page.getByText(progressText + ' nhiệm vụ hoàn thành')).toBeVisible();
  await page.goto('/sinh-vien/nhiem-vu');
  const refreshed = page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: selected!.title }) });
  await expect(refreshed.getByRole('checkbox', { name: 'Hoàn tác hoàn thành: ' + selected!.title })).toBeChecked();
  if (selected!.status === 'TODO') {
    const undoResponse = page.waitForResponse((item) => item.request().method() === 'PATCH' && item.url().endsWith('/student/study-tasks/' + selected!.id + '/status'));
    await refreshed.getByRole('checkbox', { name: 'Hoàn tác hoàn thành: ' + selected!.title }).click();
    expect((await undoResponse).status()).toBe(200);
  }
});

test('Student with an ACTIVE empty plan sees the current-plan empty state', async ({ page }) => {
  await login(page, 'student.09@example.test');
  await page.goto('/sinh-vien/nhiem-vu');
  await expect(page.getByRole('heading', { name: 'Kế hoạch hiện tại' })).toBeVisible();
  await expect(page.getByText('Kế hoạch đang thực hiện')).toBeVisible();
  await expect(page.getByText('Kế hoạch hiện tại chưa có nhiệm vụ.')).toBeVisible();
  await page.goto('/sinh-vien/bai-hoc');
  await expect(page.getByRole('heading', { name: 'Câu lệnh SELECT' })).toBeVisible();
});
