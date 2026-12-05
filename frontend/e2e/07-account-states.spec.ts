import { test, expect } from "@playwright/test";
import {
  E2E_TENANT_ID,
  MEMBER_USER_ID,
  PENDING_STORAGE_STATE,
  TEST_ACCOUNTS,
} from "./support/constants";
import { localNumber, loginViaUi } from "./support/login";

test.describe("Trạng thái tài khoản: Khách vãng lai / SĐT chưa đăng ký / Hồ sơ thiếu", () => {
  test("khách đặt món không cần tài khoản, sau đó đăng nhập bằng SĐT người nhận thì nhận lại đơn", async ({ page }) => {
    // 1. Thêm món khi chưa đăng nhập -> BE tạo giỏ khách (201)
    await page.goto("/");
    await expect(page.locator("text=Linn Sushi Sentrum")).toBeVisible({ timeout: 10000 });
    const addItemRes = page.waitForResponse(
      (resp) => resp.url().includes("/api/v1/cart/items") && resp.request().method() === "POST"
    );
    await page.locator("button:has(svg.lucide-plus)").first().click();
    expect((await addItemRes).status()).toBe(201);

    // 2. Thêm món lần 2 -> cùng giỏ (gửi X-Cart-ID), không tạo giỏ mới
    const secondAdd = page.waitForResponse(
      (resp) => resp.url().includes("/api/v1/cart/items") && resp.request().method() === "POST"
    );
    await page.locator("button:has(svg.lucide-plus)").first().click();
    const secondBody = await (await secondAdd).json();
    expect(secondBody.data.totalItemCount).toBe(2);
    expect((await secondAdd).request().headers()["x-cart-id"]).toBe(secondBody.data.cartId);

    // 3. Giỏ hàng -> Checkout
    await page.goto("/cart");
    await page.getByRole("button", { name: /Check out/i }).click();
    await expect(page).toHaveURL(/.*checkout/);

    // 4. Khách tự nhập người nhận (không điền sẵn dữ liệu hội viên)
    const nameInput = page.getByPlaceholder("Your name");
    await expect(nameInput).toHaveValue("");
    await nameInput.fill("Guest Buyer");
    await page.getByPlaceholder("97362748").fill(localNumber(TEST_ACCOUNTS.guestBuyer));

    // 5. Pay -> BE tạo đơn khách (201)
    const payBtn = page.getByRole("button", { name: /Pay/i }).first();
    await expect(payBtn).toBeEnabled({ timeout: 10000 });
    const checkoutRes = page.waitForResponse(
      (resp) => resp.url().endsWith("/api/v1/orders/checkout") && resp.request().method() === "POST"
    );
    await payBtn.click();
    const checkout = await checkoutRes;
    expect(checkout.status()).toBe(201);
    const orderCode: string = (await checkout.json()).data.orderCode;
    await expect(page.getByRole("heading", { name: /Electronic Receipt/i })).toBeVisible({ timeout: 5000 });

    // 6. Đăng nhập bằng đúng SĐT người nhận -> BE gắn đơn khách vào tài khoản + cộng điểm qua ledger
    await loginViaUi(page, TEST_ACCOUNTS.guestBuyer);
    await page.goto("/orders");
    await expect(page.getByText(orderCode)).toBeVisible({ timeout: 10000 });
  });

  test("khách vãng lai thấy lời nhắc đăng nhập ở Ưu đãi và Đơn hàng", async ({ page }) => {
    await page.goto("/rewards");
    await expect(page.getByRole("heading", { name: "Đăng nhập để xem ưu đãi" })).toBeVisible({ timeout: 10000 });

    await page.goto("/orders");
    await expect(page.getByRole("heading", { name: "Đăng nhập để xem đơn hàng" })).toBeVisible({ timeout: 10000 });
    await expect(page.getByRole("button", { name: /Go to Shop/i })).toBeVisible();
  });

  test("đăng nhập bằng SĐT chưa đăng ký -> tạo tài khoản chờ và chuyển sang 04.04 Bổ sung thông tin", async ({ page }) => {
    const verifyBody = await loginViaUi(page, TEST_ACCOUNTS.unregistered);

    // BE cấp JWT thật kèm isProfileComplete = false
    expect(verifyBody.data.accessToken).toBeTruthy();
    expect(verifyBody.data.isProfileComplete).toBe(false);

    // 02.07 -> 04.04
    await expect(page).toHaveURL(/\/account\?view=update-profile/);
    await expect(page.getByRole("heading", { name: "Update Your Profile" })).toBeVisible();
  });

  test("header X-User-ID không còn dùng để giả danh hội viên", async ({ request }) => {
    // Gửi danh tính của David qua header, không có JWT
    const res = await request.get("/api/v1/loyalty/members/me", {
      headers: { "X-Tenant-ID": E2E_TENANT_ID, "X-User-ID": MEMBER_USER_ID },
    });

    expect(res.status()).toBe(401);
    expect((await res.json()).error.code).toBe("UNAUTHORIZED");
  });

  test.describe("tài khoản chờ hoàn thiện hồ sơ", () => {
    test.use({ storageState: PENDING_STORAGE_STATE });

    test("vào trang tài khoản bị chuyển sang 04.04, SĐT đã xác thực bị khoá", async ({ page }) => {
      await page.goto("/account");
      await expect(page.getByRole("heading", { name: "Update Your Profile" })).toBeVisible({ timeout: 10000 });

      const phoneInput = page.locator("input[type='tel']");
      await expect(phoneInput).toHaveValue(localNumber(TEST_ACCOUNTS.pending));
      await expect(phoneInput).toHaveAttribute("readonly", "");
      await expect(page.getByPlaceholder("Enter your name")).toHaveValue("");
    });
  });
});
