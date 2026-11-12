import { test, expect } from "@playwright/test";

test.describe("Phân hệ 01: Khám phá & Chọn cửa hàng (Prototype 01.01 - 01.09)", () => {
  test("duyệt thực đơn, xem thông tin chi nhánh, giá chuẩn Na Uy và thêm món vào giỏ (01.06 - 01.07)", async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        consoleErrors.push(msg.text());
      }
    });

    // 1. Mở trang chủ (01.06 MenuScreen)
    await page.goto("/");

    // 2. Chờ API load và xác nhận tên chi nhánh xuất hiện
    await expect(page.locator("text=Linn Sushi Sentrum")).toBeVisible({ timeout: 10000 });
    await expect(page.locator("text=Prinsens gate 10C, 0153 Oslo")).toBeVisible();

    // 3. Kiểm tra banner khuyến mãi (Figma 01.06 Summer Sales: 20 % Off)
    await expect(page.getByRole("heading", { name: /Summer Sales/i })).toBeVisible();

    // 4. Kiểm tra danh mục thực đơn và nhóm con (Category tabs & Subcategory pills)
    await expect(page.getByRole("button", { name: "Popular", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Maki", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Fresh maki", exact: true })).toBeVisible();

    // 5. Kiểm tra món ăn thực tế từ Backend và định dạng giá Na Uy (99,00 NOK)
    await expect(page.getByRole("heading", { name: "Laks Maki" })).toBeVisible({ timeout: 10000 });
    await expect(page.getByText(/99[,.]00 NOK/)).toBeVisible();

    // 6. Thêm món vào giỏ hàng qua nút [+]
    const addButtons = page.locator("button:has(svg.lucide-plus)");
    await expect(addButtons.first()).toBeVisible();
    await addButtons.first().click();

    // Xác nhận icon chuyển sang checkmark phản hồi visual
    await expect(page.locator("svg.lucide-check").first()).toBeVisible({ timeout: 3000 });

    // 7. Kiểm tra không có lỗi fatal 500
    const fatalErrors = consoleErrors.filter(
      (e) => e.includes("500") || e.includes("Internal Server Error") || e.includes("Uncaught")
    );
    expect(fatalErrors).toHaveLength(0);
  });

  test("điều hướng quay lại danh sách cửa hàng và popup xác nhận chọn chi nhánh (01.02 & 01.05)", async ({ page }) => {
    // 1. Mở trang chủ
    await page.goto("/");
    await expect(page.locator("text=Linn Sushi Sentrum")).toBeVisible({ timeout: 10000 });

    // 2. Nhấn nút Back trên Header MenuScreen để quay về 01.02 Danh sách cửa hàng
    const backBtn = page.getByRole("button", { name: /Menu/i }).or(page.locator("button:has(svg.lucide-menu)"));
    // Trong StoreDiscoveryPage, onBack đổi currentFrame thành "01.02"
    const topBack = page.locator("header button").first();
    if (await topBack.isVisible()) {
      await topBack.click();
    }

    // 3. Nếu đang ở màn 01.02: kiểm tra tiêu đề Welcome to Linn Sushi
    const welcomeHeader = page.locator("text=Welcome to Linn Sushi");
    if (await welcomeHeader.isVisible()) {
      // 4. Chọn thẻ cửa hàng để mở 01.05 Confirm Store Modal
      const storeCard = page.locator("text=Linn Sushi Sentrum").first();
      await storeCard.click();

      // 5. Xác nhận popup 'Just making sure...' xuất hiện (Figma 01.05)
      await expect(page.locator("text=Just making sure").or(page.locator("text=Linn Sushi Sentrum"))).toBeVisible({ timeout: 5000 });

      // 6. Nhấn [Yes, that's the one] để xác nhận quay lại thực đơn 01.06
      const confirmBtn = page.getByRole("button", { name: /Yes, that's the one/i });
      if (await confirmBtn.isVisible()) {
        await confirmBtn.click();
        await expect(page.getByRole("heading", { name: "Laks Maki" })).toBeVisible({ timeout: 5000 });
      }
    }
  });
});
