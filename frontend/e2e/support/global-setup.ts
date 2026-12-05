import { request } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  E2E_BASE_URL,
  E2E_TENANT_ID,
  MEMBER_STORAGE_STATE,
  PENDING_STORAGE_STATE,
  STORAGE_KEY_ACCESS_TOKEN,
  STORAGE_KEY_REFRESH_TOKEN,
  TEST_ACCOUNTS,
} from "./constants";
import { readOtp, resetOtpLimits } from "./otp";

/**
 * Đăng nhập bằng luồng OTP thật (POST /auth/otp/send -> /auth/otp/verify)
 * rồi lưu token vào storageState cho các spec cần phiên đăng nhập.
 */
async function loginAndSaveState(phone: string, statePath: string): Promise<void> {
  resetOtpLimits(phone);

  const api = await request.newContext({
    baseURL: E2E_BASE_URL,
    extraHTTPHeaders: { "X-Tenant-ID": E2E_TENANT_ID },
  });

  try {
    const sendRes = await api.post("/api/v1/auth/otp/send", {
      data: { channel: "SMS", phoneNumber: phone },
    });
    if (!sendRes.ok()) {
      throw new Error(`Gửi OTP cho ${phone} thất bại: ${sendRes.status()} ${await sendRes.text()}`);
    }

    const verifyRes = await api.post("/api/v1/auth/otp/verify", {
      data: { phoneNumber: phone, otpCode: readOtp(phone) },
    });
    const body = await verifyRes.json();
    const accessToken: string | undefined = body?.data?.accessToken;
    const refreshToken: string | undefined = body?.data?.refreshToken;
    if (!verifyRes.ok() || !accessToken) {
      throw new Error(`Xác thực OTP cho ${phone} thất bại: ${verifyRes.status()} ${JSON.stringify(body)}`);
    }

    // AuthContext đọc token khi khởi động và tự gọi GET /loyalty/members/me
    const storageState = {
      cookies: [],
      origins: [
        {
          origin: new URL(E2E_BASE_URL).origin,
          localStorage: [
            { name: STORAGE_KEY_ACCESS_TOKEN, value: accessToken },
            { name: STORAGE_KEY_REFRESH_TOKEN, value: refreshToken ?? "" },
          ],
        },
      ],
    };
    mkdirSync(path.dirname(statePath), { recursive: true });
    writeFileSync(statePath, JSON.stringify(storageState, null, 2));
  } finally {
    await api.dispose();
  }
}

export default async function globalSetup(): Promise<void> {
  await loginAndSaveState(TEST_ACCOUNTS.member, MEMBER_STORAGE_STATE);
  await loginAndSaveState(TEST_ACCOUNTS.pending, PENDING_STORAGE_STATE);
}
