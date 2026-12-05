import { test, expect } from "@playwright/test";
import { MEMBER_STORAGE_STATE } from "./support/constants";

test.describe("Phân hệ 07 & 06: Ví ưu đãi, Đổi thưởng & Lịch sử đơn hàng (Prototype 07.01 - 07.08 & 06.01 - 06.05)", () => {
  test.describe("hội viên đã đăng nhập", () => {
    // /rewards/my-wallet và /rewards/catalog yêu cầu JWT
    test.use({ storageState: MEMBER_STORAGE_STATE });

    test("màn hình /rewards hiển thị ví ưu đãi cá nhân và chuyển đổi tab kho đổi điểm (07.03 - 07.04)", async ({
      page,
    }) => {
      // 1. Mở trang /rewards, chờ ví và catalog thật từ BE
      const walletRes = page.waitForResponse((resp) =>
        resp.url().includes("/api/v1/rewards/my-wallet"),
      );
      const catalogRes = page.waitForResponse((resp) =>
        resp.url().includes("/api/v1/rewards/catalog"),
      );
      await page.goto("/rewards");
      expect((await walletRes).status()).toBe(200);
      expect((await catalogRes).status()).toBe(200);

      // 2. Chờ màn hình Rewards render và kiểm tra tiêu đề Header
      await expect(
        page.getByRole("heading", { name: /Voucher & Loyalty Gifts/i }),
      ).toBeVisible({ timeout: 10000 });

      // 3. Kiểm tra tab My Rewards đang được chọn mặc định
      const myRewardsBtn = page.getByRole("button", { name: "My Rewards" });
      await expect(myRewardsBtn).toBeVisible();

      // 4. Kiểm tra filter pills: Voucher và Loyalty Gifts
      await expect(page.getByRole("button", { name: "Voucher" })).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Loyalty Gifts" }),
      ).toBeVisible();

      // 5. Chuyển sang tab Get More Rewards (Kho đổi điểm Figma 07.04)
      const getMoreTab = page.getByRole("button", { name: "Get More Rewards" });
      await expect(getMoreTab).toBeVisible();
      await getMoreTab.click();
      await page.waitForTimeout(500);

      // 6. Kiểm tra danh mục đổi thưởng hiển thị các nút Redeem
      const redeemBtn = page.getByRole("button", { name: "Redeem" }).first();
      await expect(redeemBtn).toBeVisible();
    });
  });

  test("màn hình /orders hiển thị lịch sử đơn hàng, các tab trạng thái hoặc Empty view (06.02 - 06.04)", async ({
    page,
  }) => {
    // 1. Mở trang /orders
    await page.goto("/orders");

    // 2. Kiểm tra thanh tiêu đề Order History (Figma 06.02 / 06.03)
    const headerTitle = page.getByRole("button", {
      name: "Order History",
      exact: true,
    });
    await expect(headerTitle).toBeVisible({ timeout: 10000 });

    // 3. Khách vãng lai: lịch sử đơn gắn với tài khoản -> hiện lời nhắc đăng nhập
    await expect(
      page.getByRole("heading", { name: "Đăng nhập để xem đơn hàng" }),
    ).toBeVisible({ timeout: 5000 });

    // 4. Kiểm tra nút [Go to Shop] sẵn sàng
    const goToShopBtn = page.getByRole("button", { name: /Go to Shop/i });
    await expect(goToShopBtn).toBeVisible();
  });
});
