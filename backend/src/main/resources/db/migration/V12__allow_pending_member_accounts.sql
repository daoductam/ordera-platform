-- ==============================================================================
-- V12__allow_pending_member_accounts.sql
-- Cho phép tài khoản "chờ hoàn thiện": khách đăng nhập OTP lần đầu bằng SĐT chưa đăng ký
-- được tạo tài khoản ngay (đã xác thực SĐT) rồi bổ sung họ tên/email ở màn 04.04.
-- uq_users_tenant_email vẫn giữ nguyên: PostgreSQL cho phép nhiều giá trị NULL trong UNIQUE.
-- ==============================================================================

ALTER TABLE users ALTER COLUMN email DROP NOT NULL;
ALTER TABLE users ALTER COLUMN full_name DROP NOT NULL;

COMMENT ON COLUMN users.email IS 'Email hội viên; NULL khi tài khoản chờ hoàn thiện hồ sơ (Figma 04.04)';
COMMENT ON COLUMN users.full_name IS 'Họ tên hội viên; NULL khi tài khoản chờ hoàn thiện hồ sơ (Figma 04.04)';
