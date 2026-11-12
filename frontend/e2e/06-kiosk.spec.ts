import { test, expect } from "@playwright/test";

test.describe("Phân hệ Kiosk: Trạm Kiosk POS màn hình cảm ứng tự phục vụ (Prototype K01 - K07)", () => {
  test("mở trang /kiosk, hiển thị bàn phím cảm ứng, đếm ngược 60s và hỗ trợ nhập/xóa số điện thoại", async ({ page }) => {
    // 1. Mở trang Kiosk POS
    await page.goto("/kiosk");

    // 2. Kiểm tra giao diện trạm Kiosk (Figma K01.01 & K07.02)
    await expect(page.getByRole("heading", { name: "ORDERA KIOSK POS" })).toBeVisible({ timeout: 5000 });
    await expect(page.getByText(/Trạm tự phục vụ & Tích điểm/i)).toBeVisible();

    // 3. Kiểm tra bộ giám sát phiên tự hủy sau 60s (60-second Idle Watchdog Timer)
    await expect(page.getByText(/Tự hủy phiên sau:/i)).toBeVisible();

    // 4. Kiểm tra nút [Start Over] để đặt lại phiên
    const startOverBtn = page.getByRole("button", { name: /Start Over/i });
    await expect(startOverBtn).toBeVisible();
    await startOverBtn.click();

    // 5. Kiểm tra thông điệp hướng dẫn tích điểm
    await expect(page.getByRole("heading", { name: /Nhập số điện thoại tích điểm/i })).toBeVisible();

    // 6. Nhập số điện thoại qua bàn phím cảm ứng Kiosk (Chạm phím 1, 2, 3)
    const key1 = page.getByRole("button", { name: "1", exact: true });
    const key2 = page.getByRole("button", { name: "2", exact: true });
    const key3 = page.getByRole("button", { name: "3", exact: true });

    await expect(key1).toBeVisible();
    await key1.click();
    await key2.click();
    await key3.click();

    // 7. Xác nhận chuỗi 123 hiển thị trên ô nhập số
    await expect(page.getByText("123", { exact: true })).toBeVisible();

    // 8. Chạm nút Delete để xóa số 3
    const deleteBtn = page.getByRole("button", { name: "Delete digit" });
    await expect(deleteBtn).toBeVisible();
    await deleteBtn.click();

    // Xác nhận còn lại 12
    await expect(page.getByText("12", { exact: true })).toBeVisible();

    // 9. Kiểm tra đường dẫn quay về Web Mobile
    const backToWeb = page.getByText(/Về Web Mobile/i);
    await expect(backToWeb).toBeVisible();
  });
});
