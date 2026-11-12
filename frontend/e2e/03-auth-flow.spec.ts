import { test, expect } from "@playwright/test";

test.describe("Màn 03: Auth Flow (OTP Send & Modal)", () => {
  test("mở trang Auth, bấm Log In, nhập số điện thoại và gọi API gửi OTP thực tế", async ({ page }) => {
    // 1. Mở trang /auth
    await page.goto("/auth");

    // 2. Chờ DrawerMenu hiển thị và bấm Login
    const loginButton = page.getByRole("button", { name: /^Login$/i });
    await expect(loginButton).toBeVisible({ timeout: 5000 });
    await loginButton.click();

    // 3. Kiểm tra màn hình LoginView xuất hiện với tiêu đề và ô nhập số điện thoại
    await expect(page.getByRole("heading", { name: "Log In" })).toBeVisible();
    const phoneInput = page.locator("input[placeholder*='phone']").or(page.locator("input[type='tel']"));
    await expect(phoneInput.first()).toBeVisible();

    // 4. Sinh ngẫu nhiên số điện thoại 8 chữ số Na Uy (tránh trùng khóa cooldown 120s trong Redis)
    const randomSuffix = Math.floor(1000000 + Math.random() * 9000000).toString().substring(0, 7);
    const testPhone = "9" + randomSuffix;
    await phoneInput.first().fill(testPhone);

    // 5. Bắt API request POST /api/v1/auth/otp/send
    const otpPromise = page.waitForResponse(
      (resp) => resp.url().includes("/auth/otp/send") && (resp.status() === 200 || resp.status() === 429)
    );

    // 6. Nhấn nút Get code
    const getCodeBtn = page.getByRole("button", { name: /get code/i });
    await expect(getCodeBtn).toBeVisible();
    await getCodeBtn.click();

    // 7. Chờ API trả về thành công
    const response = await otpPromise;
    expect([200, 429]).toContain(response.status());

    // 8. Xác nhận Modal OTP hiển thị với Verify OTP code
    await expect(page.getByRole("heading", { name: /verify otp code/i })).toBeVisible({ timeout: 5000 });
  });
});
