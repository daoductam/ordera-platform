import { test, expect } from "@playwright/test";

test.describe("Màn Kiosk: Chế độ Kiosk màn hình chạm tại quầy", () => {
  test("mở trang /kiosk, hiển thị bàn phím số cảm ứng và cho phép nhập SĐT", async ({ page }) => {
    // 1. Mở trang /kiosk
    await page.goto("/kiosk");

    // 2. Kiểm tra giao diện Kiosk
    await expect(page.getByRole("heading", { name: "ORDERA KIOSK POS" })).toBeVisible({ timeout: 5000 });

    // 3. Nhập số điện thoại qua bàn phím cảm ứng Kiosk
    const key1 = page.getByRole("button", { name: "1", exact: true });
    await expect(key1).toBeVisible();
    await key1.click();
    await page.getByRole("button", { name: "2", exact: true }).click();
    await page.getByRole("button", { name: "3", exact: true }).click();

    // 4. Kiểm tra số 123 xuất hiện trên màn hình hiển thị số
    await expect(page.getByText("123", { exact: true })).toBeVisible();
  });
});
