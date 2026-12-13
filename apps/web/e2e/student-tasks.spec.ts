import { expect, test } from '@playwright/test';

test('Student completes and reopens a current-plan task', async ({ page }) => {
  await page.goto('/dang-nhap');
  await page.getByLabel('Email').fill('student.one@example.test');
  await page.getByLabel('Mật khẩu').fill(process.env.SEED_PASSWORD ?? '');
  await page.getByRole('button', { name: 'Đăng nhập' }).click();
  await expect(page).toHaveURL(/\/sinh-vien\/tong-quan$/);

  const listResponsePromise = page.waitForResponse((response) =>
    response.request().method() === 'GET' && response.url().endsWith('/api/v1/student/study-tasks'));
  await page.goto('/sinh-vien/nhiem-vu');
  const listResponse = await listResponsePromise;
  expect(listResponse.status()).toBe(200);
  const { items } = await listResponse.json() as { items: Array<{ id: string; title: string; status: 'TODO' | 'COMPLETED' }> };
  const todo = items.find((item) => item.status === 'TODO');
  const selected = todo ?? items.find((item) => item.status === 'COMPLETED');
  expect(selected).toBeDefined();

  const taskRow = page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: selected!.title }) });
  if (!todo) {
    const reopenResponsePromise = page.waitForResponse((response) =>
      response.request().method() === 'PATCH' && response.url().endsWith(`/student/study-tasks/${selected!.id}/status`));
    await taskRow.getByRole('checkbox', { name: `Hoàn tác hoàn thành: ${selected!.title}` }).click();
    expect((await reopenResponsePromise).status()).toBe(200);
  }
  await taskRow.getByRole('button', { name: `Bắt đầu học: ${selected!.title}` }).click();
  await expect(taskRow.getByText('Mục tiêu:')).toBeVisible();
  await taskRow.getByLabel('Tôi đã học được gì?').fill('Đã thực hành theo mục tiêu của nhiệm vụ.');
  await expect(taskRow.getByText('Ghi chú chỉ dùng trong buổi học này và không được lưu.')).toBeVisible();
  const completeResponsePromise = page.waitForResponse((response) =>
    response.request().method() === 'PATCH' && response.url().endsWith(`/student/study-tasks/${selected!.id}/status`));
  await taskRow.getByRole('button', { name: 'Hoàn thành buổi học' }).click();
  expect((await completeResponsePromise).status()).toBe(200);
  await expect(taskRow.getByText('Buổi học đã hoàn thành. Tiến độ đã được cập nhật.')).toBeVisible();
  await expect(taskRow.getByRole('checkbox', { name: `Hoàn tác hoàn thành: ${selected!.title}` })).toBeChecked();
  await expect(taskRow.getByText('Đã hoàn thành', { exact: true })).toBeVisible();

  await page.goto('/sinh-vien/tien-do');
  const completedTasks = items.filter((item) => item.status === 'COMPLETED').length + (todo ? 1 : 0);
  await expect(page.getByText(`${completedTasks} / ${items.length} nhiệm vụ hoàn thành`)).toBeVisible();
  await expect(page.getByRole('progressbar', { name: 'Tiến độ thực tế' })).toBeVisible();

  await page.goto('/sinh-vien/nhiem-vu');
  const refreshedRow = page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: selected!.title }) });
  await expect(refreshedRow.getByRole('checkbox', { name: `Hoàn tác hoàn thành: ${selected!.title}` })).toBeChecked();
  const undoResponsePromise = page.waitForResponse((response) =>
    response.request().method() === 'PATCH' && response.url().endsWith(`/student/study-tasks/${selected!.id}/status`));
  await refreshedRow.getByRole('checkbox', { name: `Hoàn tác hoàn thành: ${selected!.title}` }).click();
  expect((await undoResponsePromise).status()).toBe(200);
  await expect(refreshedRow.getByRole('checkbox', { name: `Đánh dấu hoàn thành: ${selected!.title}` })).not.toBeChecked();
  await expect(refreshedRow.getByText('Cần hoàn thành', { exact: true })).toBeVisible();
  if (!todo) {
    const restoreResponsePromise = page.waitForResponse((response) =>
      response.request().method() === 'PATCH' && response.url().endsWith(`/student/study-tasks/${selected!.id}/status`));
    await refreshedRow.getByRole('checkbox', { name: `Đánh dấu hoàn thành: ${selected!.title}` }).click();
    expect((await restoreResponsePromise).status()).toBe(200);
    await expect(refreshedRow.getByRole('checkbox', { name: `Hoàn tác hoàn thành: ${selected!.title}` })).toBeChecked();
  }
});

test('Student with an ACTIVE empty plan sees the current-plan empty state', async ({ page }) => {
  await page.goto('/dang-nhap');
  await page.getByLabel('Email').fill('student.09@example.test');
  await page.getByLabel('Mật khẩu').fill(process.env.SEED_PASSWORD ?? '');
  await page.getByRole('button', { name: 'Đăng nhập' }).click();
  await expect(page).toHaveURL(/\/sinh-vien\/tong-quan$/);

  await page.goto('/sinh-vien/nhiem-vu');
  await expect(page.getByRole('heading', { name: 'Kế hoạch hiện tại' })).toBeVisible();
  await expect(page.getByText('Kế hoạch đang thực hiện')).toBeVisible();
  await expect(page.getByText('Kế hoạch hiện tại chưa có nhiệm vụ.')).toBeVisible();
});
