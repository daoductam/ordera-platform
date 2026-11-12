import { test, expect } from "@playwright/test";

test.describe("Phân hệ 04: Hồ sơ cá nhân & Động cơ 6 Hạng thành viên (Prototype 04.01 - 04.15)", () => {
  test("màn hình tổng quan tài khoản /account hiển thị chuẩn trạng thái Guest khi chưa đăng nhập (04.01 / 04.03)", async ({ page }) => {
    // 1. Mở trang /account
    await page.goto("/account");

    // 2. Chờ màn hình nạp dữ liệu và kiểm tra tiêu đề chính
    await expect(page.getByRole("heading", { name: /Tài khoản thành viên/i })).toBeVisible({ timeout: 10000 });

    // 3. Kiểm tra trạng thái Khách vãng lai (Guest state không dùng dữ liệu giả lập)
    await expect(page.getByRole("heading", { name: /Bạn chưa đăng nhập/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /Đăng nhập \/ Đăng ký ngay/i })).toBeVisible();

    // 4. Kiểm tra các liên kết điều hướng nhanh vào hệ sinh thái Ordera
    await expect(page.getByText(/Xem đặc quyền 6 hạng thẻ/i)).toBeVisible();
    await expect(page.getByText(/Kho quà tặng & Voucher đổi điểm/i)).toBeVisible();
  });

  test("màn hình /tier tải 6 hạng thẻ từ Backend API và hiển thị chi tiết đặc quyền từng hạng (04.10 - 04.15)", async ({ page }) => {
    // 1. Bắt API call GET /api/v1/loyalty/tiers
    const tierApiPromise = page.waitForResponse(
      (resp) => resp.url().includes("/loyalty/tiers") && resp.status() === 200
    );

    // 2. Mở trang /tier
    await page.goto("/tier");

    // 3. Chờ API trả về thành công
    const response = await tierApiPromise;
    expect(response.status()).toBe(200);
    const json = await response.json();
    expect(json.success).toBe(true);
    expect(json.data.length).toBe(6);

    // 4. Kiểm tra sự hiện diện của 6 hạng thẻ trên thanh tab
    await expect(page.getByRole("button", { name: "New", exact: true })).toBeVisible({ timeout: 10000 });
    await expect(page.getByRole("button", { name: "Silver", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Gold", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Platinum", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Diamond", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Ruby", exact: true })).toBeVisible();

    // 5. Kiểm tra hệ số tích điểm của hạng mặc định New (1.0% / 1,0%)
    await expect(page.getByText(/1[,.]0%/i).or(page.getByText(/1[,.]0/i))).toBeVisible();

    // 6. Chuyển tab sang hạng Silver và kiểm tra quyền lợi cập nhật (Tích 1.2%)
    const silverTab = page.getByRole("button", { name: "Silver", exact: true });
    await silverTab.click();
    await page.waitForTimeout(300);
    await expect(page.getByText("Tích 1.2%")).toBeVisible();
  });
});
