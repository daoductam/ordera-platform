import { test, expect } from "@playwright/test";
import { MEMBER_STORAGE_STATE } from "./support/constants";

test.describe("Phân hệ 06 & 08: Giỏ hàng, Checkout & Áp mã ưu đãi (Prototype 06.06 - 06.10 & 08.01 - 08.12)", () => {
  // Checkout cần giỏ hàng gắn với hội viên (BE chưa hỗ trợ giỏ hàng cho khách vãng lai)
  test.use({ storageState: MEMBER_STORAGE_STATE });

  test("thêm món, tùy biến ghi chú giỏ hàng, mở Drawer ưu đãi và hoàn tất gửi biên nhận điện tử E-Receipt", async ({ page }) => {
    // 1. Mở trang chủ thực đơn, chờ AuthContext tải giỏ hàng của hội viên từ server
    const cartLoaded = page.waitForResponse(
      (resp) => resp.url().includes("/api/v1/cart?") && resp.request().method() === "GET"
    );
    await page.goto("/");
    await expect(page.locator("text=Linn Sushi Sentrum")).toBeVisible({ timeout: 10000 });
    expect((await cartLoaded).status()).toBe(200);

    // 2. Thêm món vào giỏ hàng — BE phải trả 201 kèm cart thật
    const addBtn = page.locator("button:has(svg.lucide-plus)").first();
    await expect(addBtn).toBeVisible({ timeout: 5000 });
    const addItemRes = page.waitForResponse(
      (resp) => resp.url().includes("/api/v1/cart/items") && resp.request().method() === "POST"
    );
    await addBtn.click();
    expect((await addItemRes).status()).toBe(201);

    // 3. Điều hướng tới giỏ hàng /cart (Figma 06.06 Giỏ hàng · Đặt lại)
    await page.goto("/cart");
    await expect(page.locator("text=Your Cart")).toBeVisible({ timeout: 10000 });

    // 4. Kiểm tra danh sách món ăn trong giỏ
    const cartItems = page.locator(".divide-y > div");
    await expect(cartItems.first()).toBeVisible();

    // 5. Nhập ghi chú đơn hàng (Figma 06.06: Add a comment for your order • 0/200)
    const commentInput = page.locator("textarea[placeholder*='Special request']").or(page.locator("textarea"));
    if (await commentInput.first().isVisible()) {
      await commentInput.first().fill("Không lấy wasabi, thêm gừng hồng");
      await expect(commentInput.first()).toHaveValue("Không lấy wasabi, thêm gừng hồng");
    }

    // 6. Nhấn nút Check out để chuyển sang màn Checkout (Figma 06.07)
    const checkoutBtn = page.getByRole("button", { name: /Check out/i });
    await expect(checkoutBtn).toBeVisible();
    await checkoutBtn.click();

    // 7. Xác nhận điều hướng tới /checkout
    await expect(page).toHaveURL(/.*checkout/);

    // 8. Kiểm tra thanh tiến trình Breadcrumb 3 bước: 1 Menu > 2 Cart > 3 Checkout
    await expect(page.locator("text=Menu").first()).toBeVisible();
    await expect(page.locator("text=Cart").first()).toBeVisible();
    await expect(page.locator("text=Checkout").first()).toBeVisible();

    // 9. Kiểm tra tùy chọn Pickup Method (Pickup at Counter vs Table)
    await expect(page.getByText(/Pickup at Counter/i)).toBeVisible();

    // 10. Kiểm tra tùy chọn Tips (5%, 10%, 15%, Roundup, Not today)
    const tip10 = page.getByRole("button", { name: "10%" });
    if (await tip10.isVisible()) {
      await tip10.click();
      await page.waitForTimeout(300);
    }

    // 11. Kiểm tra điểm thưởng dự kiến tích lũy (+170 points)
    await expect(page.locator("text=/\\+\\d+\\s*points/i")).toBeVisible();

    // 12. Mở Drawer ưu đãi My Offers (Figma 08.02 & 08.04)
    const myOffersBtn = page.locator("text=My Offers").or(page.locator("text=Add promo code"));
    if (await myOffersBtn.first().isVisible()) {
      await myOffersBtn.first().click();

      // Xác nhận Drawer Voucher & Loyalty Gifts mở ra
      await expect(page.getByRole("heading", { name: /Voucher & Loyalty Gifts/i })).toBeVisible({ timeout: 5000 });

      // Đóng Drawer My Offers
      const closeDrawerBtn = page.getByRole("button", { name: "Close Offers Drawer" });
      await expect(closeDrawerBtn).toBeVisible();
      await closeDrawerBtn.click();
    }

    // 13. Nhấn nút Pay — BE phải tạo đơn thật (201) trước khi hiện E-Receipt (Figma 06.08 - 06.10)
    const payBtn = page.getByRole("button", { name: /Pay/i });
    await expect(payBtn.first()).toBeEnabled({ timeout: 10000 });
    const checkoutRes = page.waitForResponse(
      (resp) => resp.url().endsWith("/api/v1/orders/checkout") && resp.request().method() === "POST"
    );
    await payBtn.first().click();
    expect((await checkoutRes).status()).toBe(201);

    // 14. Kiểm tra Modal Electronic Receipt (Figma 06.08)
    const receiptModalTitle = page.getByRole("heading", { name: /Electronic Receipt/i });
    await expect(receiptModalTitle).toBeVisible({ timeout: 5000 });

    // 15. Nhấn [Send] để phát biên nhận qua Email
    const sendBtn = page.getByRole("button", { name: /Send/i });
    if (await sendBtn.isVisible()) {
      await sendBtn.click();

      // 16. Chờ thông báo thành công (Figma 06.10: E-Receipt Sent!)
      await expect(page.getByRole("heading", { name: /E-Receipt Sent/i })).toBeVisible({ timeout: 5000 });

      // 17. Nhấn [Done] để hoàn tất và chuyển tới /orders
      const doneBtn = page.getByRole("button", { name: /Done/i });
      await doneBtn.click();
      await expect(page).toHaveURL(/.*orders/);
    }
  });
});
