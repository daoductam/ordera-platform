import { expect, type Page } from "@playwright/test";
import { readOtp, resetOtpLimits } from "./otp";

/** Bỏ mã vùng +47 để gõ vào ô SĐT (UI tự ghép +47) */
export const localNumber = (e164: string) => e164.replace(/^\+47/, "");

/**
 * Đăng nhập qua UI thật (02.01 -> 02.07): Login -> Get code -> nhập OTP đọc từ Redis local -> Verify -> Continue.
 * @returns body của POST /auth/otp/verify
 */
export async function loginViaUi(page: Page, phone: string): Promise<any> {
  resetOtpLimits(phone);

  await page.goto("/auth");
  await page.getByRole("button", { name: /^Login$/i }).click();
  await page.locator("input[type='tel']").first().fill(localNumber(phone));

  const sendRes = page.waitForResponse((resp) => resp.url().includes("/auth/otp/send"));
  await page.getByRole("button", { name: /get code/i }).click();
  expect((await sendRes).status()).toBe(200);
  await page.getByPlaceholder("------").fill(readOtp(phone));

  const verifyRes = page.waitForResponse((resp) => resp.url().includes("/auth/otp/verify"));
  await page.getByRole("button", { name: "Verify" }).click();
  const body = await (await verifyRes).json();

  await page.getByRole("button", { name: "Continue" }).click();
  return body;
}
