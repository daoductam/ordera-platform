import { test, expect } from "@playwright/test";

test.describe("Màn 06 & 07: Rewards & Order History", () => {
  test("màn hình /rewards hiển thị ví ưu đãi và chuyển đổi danh mục đổi điểm", async ({ page }) => {
    // 1. Mở trang /rewards
    await page.goto("/rewards");

    // 2. Chờ màn hình Rewards render và kiểm tra nút My Rewards
    const myRewardsBtn = page.getByRole("button", { name: "My Rewards" });
    await expect(myRewardsBtn).toBeVisible({ timeout: 10000 });

    // 3. Chuyển sang tab Get More Rewards
    const getMoreTab = page.getByRole("button", { name: "Get More Rewards" });
    await expect(getMoreTab).toBeVisible();
    await getMoreTab.click();
    await page.waitForTimeout(500);
  });

  test("màn hình /orders hiển thị lịch sử đơn hàng và các tab trạng thái", async ({ page }) => {
    // 1. Mở trang /orders
    await page.goto("/orders");

    // 2. Kiểm tra thanh tiêu đề Order History
    const headerTitle = page.getByRole("button", { name: "Order History", exact: true });
    await expect(headerTitle).toBeVisible({ timeout: 10000 });

    // 3. Kiểm tra Empty view hoặc danh sách đơn hàng
    const content = page.locator("text=No orders").or(page.locator("text=Chưa có đơn hàng")).or(page.locator("text=View Order History"));
    await expect(content.first()).toBeVisible({ timeout: 5000 });
  });
});
