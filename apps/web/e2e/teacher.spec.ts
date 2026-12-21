import { expect, test } from '@playwright/test';

test.describe('Teacher Phase 1 E2E', () => {
  test('teacher login, view classes, explore dashboard and student roster, read-only detail', async ({ page }) => {
    // 1. Login as Demo Teacher
    await page.goto('/dang-nhap');
    await page.getByLabel('Email').fill('teacher@example.test');
    await page.getByLabel('Mật khẩu').fill(process.env.SEED_PASSWORD ?? '');
    await page.getByRole('button', { name: 'Đăng nhập' }).click();

    // 2. Redirects to /giao-vien/lop-hoc
    await expect(page).toHaveURL(/\/giao-vien\/lop-hoc$/);
    await expect(page.getByRole('heading', { name: 'Danh sách lớp học phụ trách' })).toBeVisible();

    // 3. Check class card exists and click into class dashboard
    const classButton = page.getByRole('link', { name: /Bảng theo dõi lớp/i }).first();
    await expect(classButton).toBeVisible();
    await classButton.click();

    // 4. Verify Class Dashboard (/tong-quan)
    await expect(page).toHaveURL(/\/giao-vien\/lop-hoc\/[^/]+\/tong-quan$/);
    await expect(page.getByRole('heading', { name: /Bảng theo dõi:/i })).toBeVisible();
    await expect(page.getByText('Sĩ số lớp')).toBeVisible();
    await expect(page.getByText('Điểm trung bình', { exact: true })).toBeVisible();

    await page.getByRole('link', { name: 'Phân tích lớp bằng AI' }).click();
    await expect(page).toHaveURL(/\/phan-tich-ai$/);
    await expect(page.getByRole('heading', { name: 'Dữ liệu hệ thống' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Phân tích lớp bằng AI' })).toBeEnabled();

    // 5. Navigate to Students roster tab
    await page.getByRole('link', { name: 'Danh sách sinh viên' }).click();
    await expect(page).toHaveURL(/\/giao-vien\/lop-hoc\/[^/]+\/sinh-vien$/);
    await expect(page.getByRole('heading', { name: /Danh sách sinh viên:/i })).toBeVisible();
    const rosterUrl = page.url();
    await page.goto(`${rosterUrl}/00000000-0000-4000-8000-000000000001`);
    await expect(page.getByRole('main').getByRole('alert')).toHaveText('Không tìm thấy sinh viên trong lớp này.');
    await expect(page.getByRole('button', { name: 'Thử lại' })).toHaveCount(0);
    await page.getByRole('link', { name: /quay lại danh sách sinh viên/i }).click();
    await expect(page).toHaveURL(rosterUrl);

    // 6. Send feedback from Teacher navigation
    await page.getByRole('link', { name: 'Gửi phản hồi' }).click();
    await expect(page).toHaveURL(/\/phan-hoi\/gui$/);
    await expect(page.getByText('Giáo viên · Giảng dạy')).toBeVisible();
    await page.getByLabel('Nhóm phản hồi *').selectOption('AI_PERFORMANCE');
    await page.getByRole('radio', { name: '5 sao' }).check();
    await page.getByLabel('Nội dung phản hồi *').fill('Phân tích lớp học hữu ích.');
    await page.getByRole('button', { name: 'Gửi phản hồi' }).click();
    await expect(page.getByRole('status')).toHaveText('Đã gửi phản hồi. Cảm ơn bạn!');
    await expect(page).toHaveURL(/\/phan-hoi\/gui$/);

    // 7. Return to the class and navigate to Analysis History
    await page.goto(rosterUrl.replace('/sinh-vien', '/lich-su-phan-tich'));
    await expect(page).toHaveURL(/\/giao-vien\/lop-hoc\/[^/]+\/lich-su-phan-tich$/);
    await page.getByRole('link', { name: 'Lịch sử báo cáo AI' }).click();
    await expect(page).toHaveURL(/\/giao-vien\/lop-hoc\/[^/]+\/lich-su-phan-tich$/);
    await expect(page.getByRole('heading', { name: 'Lịch sử báo cáo phân tích AI' })).toBeVisible();
    await expect(page.getByText(/Trang này chỉ hiển thị các báo cáo đã được lưu/i)).toBeVisible();

    // 8. Logout
    await page.getByRole('button', { name: 'Đăng xuất' }).click();
    await expect(page).toHaveURL(/\/dang-nhap$/);
  });
});
