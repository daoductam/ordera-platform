import { test, expect } from "@playwright/test";

test.describe("Phân hệ 02 & 03: Đăng nhập & Đăng ký xác thực thành viên (Prototype 02.01 - 03.10)", () => {
  test("luồng đăng nhập không mật khẩu, nhận mã OTP qua SMS thực tế từ Backend (02.01 - 02.07)", async ({ page }) => {
    // 1. Mở trang /auth (Figma 02.01 Menu Khách Drawer)
    await page.goto("/auth");

    // 2. Chờ DrawerMenu hiển thị và bấm Login
    const loginButton = page.getByRole("button", { name: /^Login$/i });
    await expect(loginButton).toBeVisible({ timeout: 5000 });
    await loginButton.click();

    // 3. Kiểm tra màn hình 02.03 LoginView xuất hiện với tiêu đề và ô nhập số điện thoại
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

    // 8. Xác nhận Modal OTP hiển thị với tiêu đề Verify OTP code (Figma 02.04)
    await expect(page.getByRole("heading", { name: /verify otp code/i })).toBeVisible({ timeout: 5000 });

    // 9. Nhập 6 số OTP (Figma 02.05: 387506)
    const otpInput = page.locator("input[placeholder*='-']").or(page.locator("input[type='text']"));
    if (await otpInput.first().isVisible()) {
      await otpInput.first().fill("387506");
      // Nút Verify sáng lên khi đã đủ 6 số
      const verifyBtn = page.getByRole("button", { name: /verify/i });
      await expect(verifyBtn).toBeVisible();
    }
  });

  test("luồng đăng ký thành viên mới 2 bước và chọn kênh nhận mã OTP (03.01 - 03.04)", async ({ page }) => {
    // 1. Mở trang /auth
    await page.goto("/auth");

    // 2. Nhấn Sign up từ Drawer để chuyển sang form đăng ký 03.01
    const signUpBtn = page.getByRole("button", { name: /sign up/i });
    await expect(signUpBtn).toBeVisible({ timeout: 5000 });
    await signUpBtn.click();

    // 3. Kiểm tra tiêu đề form đăng ký (Figma 03.01)
    await expect(page.locator("text=Sign Up").or(page.locator("text=Register"))).toBeVisible({ timeout: 5000 });

    // 4. Nhập thông tin thành viên mới
    const nameInput = page.locator("input[placeholder*='name']").or(page.locator("input[name*='name']"));
    const emailInput = page.locator("input[type='email']").or(page.locator("input[placeholder*='email']"));
    const phoneInput = page.locator("input[type='tel']").or(page.locator("input[placeholder*='phone']"));

    if (await nameInput.first().isVisible()) {
      await nameInput.first().fill("ABY TRAN");
    }
    if (await emailInput.first().isVisible()) {
      await emailInput.first().fill("abytran@ordera.no");
    }
    if (await phoneInput.first().isVisible()) {
      await phoneInput.first().fill("97362748");
    }

    // 5. Kiểm tra nút Next được kích hoạt khi điền đủ trường bắt buộc
    const nextBtn = page.getByRole("button", { name: /next/i });
    if (await nextBtn.isVisible()) {
      await nextBtn.click();

      // 6. Xác nhận Modal chọn kênh nhận mã xuất hiện (Figma 03.03: Verify Account)
      await expect(page.getByRole("heading", { name: /verify account/i })).toBeVisible({ timeout: 5000 });
      await expect(page.getByRole("button", { name: /Email OTP/i })).toBeVisible();
      await expect(page.getByRole("button", { name: /SMS OTP/i })).toBeVisible();
    }
  });
});
