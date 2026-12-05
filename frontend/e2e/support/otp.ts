import { execFileSync } from "node:child_process";
import {
  E2E_REDIS_CONTAINER,
  E2E_TENANT_ID,
  REDIS_ATTEMPTS_PREFIX,
  REDIS_COOLDOWN_PREFIX,
  REDIS_OTP_PREFIX,
} from "./constants";

/** Chạy redis-cli trong container Redis local (OTP là ngẫu nhiên, chỉ đọc được từ Redis). */
function redisCli(...args: string[]): string {
  return execFileSync("docker", ["exec", E2E_REDIS_CONTAINER, "redis-cli", ...args], {
    encoding: "utf8",
  }).trim();
}

const keySuffix = (phone: string) => `${E2E_TENANT_ID}:${phone}`;

/** Bỏ cooldown 120s và bộ đếm nhập sai để chạy lại test liên tục. */
export function resetOtpLimits(phone: string): void {
  redisCli("DEL", `${REDIS_COOLDOWN_PREFIX}${keySuffix(phone)}`, `${REDIS_ATTEMPTS_PREFIX}${keySuffix(phone)}`);
}

/** Đọc OTP backend vừa sinh cho SĐT. */
export function readOtp(phone: string): string {
  const otp = redisCli("GET", `${REDIS_OTP_PREFIX}${keySuffix(phone)}`);
  if (!/^\d{6}$/.test(otp)) {
    throw new Error(`Không đọc được OTP của ${phone} từ Redis (container ${E2E_REDIS_CONTAINER})`);
  }
  return otp;
}
