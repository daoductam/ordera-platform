import { test, expect } from "@playwright/test";

test.describe("Màn 04 & 05: Account & Loyalty Tiers", () => {
  test("màn hình /account hiển thị trạng thái Guest chuẩn khi chưa đăng nhập", async ({ page }) => {
    // 1. Mở trang /account
    await page.goto("/account");

    // 2. Xác nhận hiển thị thông báo chưa đăng nhập
    await expect(page.locator("text=Bạn chưa đăng nhập")).toBeVisible({ timeout: 5000 });

    // 3. Xác nhận có nút CTA dẫn tới /auth
    const authBtn = page.locator("button:has-text('Đăng nhập / Đăng ký ngay')");
    await expect(authBtn).toBeVisible();
  });

  test("màn hình /tier tải 6 hạng thẻ từ Backend API và hiển thị đặc quyền tương ứng", async ({ page }) => {
    // 1. Mở trang /tier
    await page.goto("/tier");

    // 2. Chờ API /loyalty/tiers trả về dữ liệu 6 hạng
    await expect(page.locator("text=Đặc quyền 6 Hạng Thành Viên")).toBeVisible({ timeout: 10000 });

    // 3. Kiểm tra các hạng thẻ: New, Silver, Gold, Platinum, Diamond, Ruby
    await expect(page.locator("button:has-text('New')")).toBeVisible();
    await expect(page.locator("button:has-text('Silver')")).toBeVisible();
    await expect(page.locator("button:has-text('Gold')")).toBeVisible();
    await expect(page.locator("button:has-text('Platinum')")).toBeVisible();
    await expect(page.locator("button:has-text('Diamond')")).toBeVisible();
    await expect(page.locator("button:has-text('Ruby')")).toBeVisible();

    // 4. Click chọn hạng Gold -> kiểm tra tỷ lệ tích điểm 1.5%
    await page.locator("button:has-text('Gold')").click();
    await expect(page.locator("text=Tích 1.5%")).toBeVisible();

    // 5. Click chọn hạng Ruby -> kiểm tra tỷ lệ tích điểm 2.5%
    await page.locator("button:has-text('Ruby')").click();
    await expect(page.locator("text=Tích 2.5%")).toBeVisible();
  });
});
