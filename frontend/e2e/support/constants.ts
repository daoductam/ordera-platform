import path from "node:path";

/**
 * Cấu hình e2e cho môi trường local (docker compose trong infra/docker).
 * Giá trị mặc định khớp seed V10 + V13 (backend/src/main/resources/db/migration); override bằng biến môi trường khi cần.
 */
export const E2E_BASE_URL = process.env.E2E_BASE_URL ?? "http://localhost:5173";
export const E2E_TENANT_ID = process.env.E2E_TENANT_ID ?? "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11";
/** David Nguyen (seed V10) — dùng để thử giả danh qua header */
export const MEMBER_USER_ID = "d0000000-0000-0000-0000-000000000001";
export const E2E_REDIS_CONTAINER = process.env.E2E_REDIS_CONTAINER ?? "ordera-redis";

/** Tài khoản test theo từng trạng thái (xem bảng trong V13__seed_test_accounts.sql) */
export const TEST_ACCOUNTS = {
  /** David Nguyen · Silver · có voucher và đơn hàng */
  member: process.env.E2E_MEMBER_PHONE ?? "+4797362748",
  /** Tài khoản chờ: đã xác thực SĐT nhưng chưa có họ tên/email -> màn 04.04 */
  pending: "+4790000003",
  /** SĐT chưa có trong DB: đăng nhập lần đầu sẽ tạo tài khoản chờ */
  unregistered: "+4790000099",
  /** Khách đặt đơn chưa đăng nhập, sau đó đăng nhập bằng SĐT này để nhận đơn + điểm */
  guestBuyer: "+4790000088",
} as const;

/** Prefix key Redis của backend (AuthConstants.REDIS_*_PREFIX) */
export const REDIS_OTP_PREFIX = "auth:otp:";
export const REDIS_COOLDOWN_PREFIX = "auth:otp:cooldown:";
export const REDIS_ATTEMPTS_PREFIX = "auth:otp:attempts:";

/** Phải trùng STORAGE_KEYS trong src/constants/api.constants.ts */
export const STORAGE_KEY_ACCESS_TOKEN = "ordera_access_token";
export const STORAGE_KEY_REFRESH_TOKEN = "ordera_refresh_token";

const AUTH_DIR = path.join(process.cwd(), "e2e", ".auth");
/** Phiên đăng nhập sinh bởi global setup, dùng qua `test.use({ storageState })` */
export const MEMBER_STORAGE_STATE = path.join(AUTH_DIR, "member.json");
export const PENDING_STORAGE_STATE = path.join(AUTH_DIR, "pending.json");
