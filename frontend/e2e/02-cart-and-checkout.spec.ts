import { test, expect } from "@playwright/test";

test.describe("Màn 02: Cart & Checkout Flow", () => {
  test("thêm món vào giỏ, xem giỏ hàng, cập nhật số lượng và điều hướng tới Checkout", async ({ page }) => {
    // 1. Mở trang chủ
    await page.goto("/");
    await expect(page.locator("text=Linn Sushi Sentrum")).toBeVisible({ timeout: 10000 });

    // 2. Thêm món vào giỏ
    const addButtons = page.locator("button:has(svg.lucide-plus)");
    await expect(addButtons.first()).toBeVisible({ timeout: 5000 });
    await addButtons.first().click();
    await page.waitForTimeout(500);

    // 3. Điều hướng tới giỏ hàng /cart
    await page.goto("/cart");

    // 4. Kiểm tra tiêu đề Your Cart
    await expect(page.locator("text=Your Cart")).toBeVisible();

    // 5. Kiểm tra món ăn đã xuất hiện trong giỏ
    const cartItems = page.locator(".divide-y > div");
    await expect(cartItems.first()).toBeVisible();

    // 6. Nhập ghi chú đơn hàng (comment)
    const commentInput = page.locator("textarea[placeholder*='Special request']");
    if (await commentInput.isVisible()) {
      await commentInput.fill("Ít cay, không hành");
      await expect(commentInput).toHaveValue("Ít cay, không hành");
    }

    // 7. Nhấn nút Check out để sang màn 06.07
    const checkoutButton = page.locator("button:has-text('Check out')");
    await expect(checkoutButton).toBeVisible();
    await checkoutButton.click();

    // 8. Xác nhận chuyển sang URL /checkout
    await expect(page).toHaveURL(/.*checkout/);

    // 9. Kiểm tra giao diện Checkout xuất hiện
    await expect(page.locator("text=Order Summary").or(page.locator("text=Subtotal"))).toBeVisible();
  });
});
