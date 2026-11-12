import { test, expect } from "@playwright/test";

test.describe("Màn 01: Store Discovery & Menu Screen", () => {
  test("tải thành công danh sách chi nhánh và hiển thị menu thực tế từ Backend", async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        consoleErrors.push(msg.text());
      }
    });

    // 1. Mở trang chủ (Store Discovery & Menu)
    await page.goto("/");

    // 2. Chờ API load và xác nhận tên nhà hàng xuất hiện
    await expect(page.locator("text=Linn Sushi Sentrum")).toBeVisible({ timeout: 10000 });

    // 3. Kiểm tra các món ăn thực tế từ database được render
    const laksMaki = page.locator("text=Laks Maki");
    await expect(laksMaki).toBeVisible({ timeout: 10000 });

    // 4. Kiểm tra giá món ăn được format chuẩn (99,00 NOK theo định dạng Na Uy)
    await expect(page.getByText(/99[,.]00 NOK/)).toBeVisible();

    // 5. Thêm món vào giỏ hàng
    const addButtons = page.locator("button:has(svg.lucide-plus)");
    await expect(addButtons.first()).toBeVisible();
    await addButtons.first().click();

    // Xác nhận icon chuyển sang checkmark tạm thời (phản hồi visual)
    await expect(page.locator("svg.lucide-check").first()).toBeVisible({ timeout: 3000 });

    // 6. Kiểm tra không có lỗi console 500 hoặc unhandled error
    const fatalErrors = consoleErrors.filter(
      (e) => e.includes("500") || e.includes("Internal Server Error") || e.includes("Uncaught")
    );
    expect(fatalErrors).toHaveLength(0);
  });
});
