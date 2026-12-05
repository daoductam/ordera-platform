-- ==============================================================================
-- V13__seed_test_accounts.sql
-- Tài khoản test cho từng trạng thái người dùng (tenant Linn Sushi). Đăng nhập bằng OTP SMS;
-- ở local, đọc OTP trong Redis:  docker exec ordera-redis redis-cli GET auth:otp:<tenant_id>:<phone>
--
-- | SĐT           | Trạng thái                          | Dùng để test                                   |
-- |---------------|-------------------------------------|------------------------------------------------|
-- | +4797362748   | David Nguyen · Silver (seed V10)    | Hồ sơ đầy đủ, 2 voucher, đơn active + past      |
-- | +4790000001   | Nora New · New, 0 điểm              | Trạng thái rỗng: không voucher, quà, đơn hàng   |
-- | +4790000002   | Peter Platinum · 1400 điểm          | Đổi được mọi voucher/quà, có quà + voucher sẵn  |
-- | +4790000003   | Tài khoản chờ (chưa họ tên/email)   | Đăng nhập -> bắt buộc màn 04.04 Bổ sung thông tin|
-- | +4790000099   | KHÔNG có trong DB                    | Đăng nhập SĐT mới -> tạo tài khoản chờ -> 04.04 |
-- ==============================================================================

-- 1. Users
INSERT INTO users (id, tenant_id, phone_number, email, full_name, is_phone_verified, is_email_verified, role, status)
VALUES
    ('7e570000-0000-0000-0000-000000000001', 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', '+4790000001', 'nora.new@ordera.test', 'Nora New', true, true, 'CUSTOMER', 'ACTIVE'),
    ('7e570000-0000-0000-0000-000000000002', 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', '+4790000002', 'peter.platinum@ordera.test', 'Peter Platinum', true, true, 'CUSTOMER', 'ACTIVE'),
    ('7e570000-0000-0000-0000-000000000003', 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', '+4790000003', NULL, NULL, true, false, 'CUSTOMER', 'ACTIVE')
ON CONFLICT (tenant_id, phone_number) DO NOTHING;

-- 2. Member Profiles (New = c111..., Platinum = c444...)
INSERT INTO member_profiles (id, tenant_id, user_id, current_tier_id, current_points, lifetime_points, barcode_token, date_of_birth, gender)
VALUES
    ('7e570000-0000-0000-0000-000000000101', 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', '7e570000-0000-0000-0000-000000000001', 'c1111111-1111-1111-1111-111111111111', 0, 0, 'ORD-MEM-4790000001', '1998-05-12', 'FEMALE'),
    ('7e570000-0000-0000-0000-000000000102', 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', '7e570000-0000-0000-0000-000000000002', 'c4444444-4444-4444-4444-444444444444', 1400, 1500, 'ORD-MEM-4790000002', '1990-01-30', 'MALE'),
    ('7e570000-0000-0000-0000-000000000103', 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', '7e570000-0000-0000-0000-000000000003', 'c1111111-1111-1111-1111-111111111111', 0, 0, 'ORD-MEM-4790000003', NULL, NULL)
ON CONFLICT (user_id) DO NOTHING;

-- 3. Points Ledger của Peter Platinum (1500 tích - 100 đổi quà = 1400), không update trực tiếp cột điểm
INSERT INTO points_ledger (id, tenant_id, member_id, transaction_type, points_delta, balance_after, reference_type, reference_id, description, created_at)
VALUES
    ('7e570000-0000-0000-0000-000000000201', 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', '7e570000-0000-0000-0000-000000000102', 'ORDER_EARN', 1500, 1500, 'ORDERS', 'ORD-SEED-PLAT-EARN', 'Tích điểm dữ liệu test', '2026-10-01 10:00:00+00'),
    ('7e570000-0000-0000-0000-000000000202', 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', '7e570000-0000-0000-0000-000000000102', 'GIFT_REDEEM', -100, 1400, 'USER_GIFT_REDEMPTIONS', 'GIFT-SEED-0001', 'Đổi quà Tumbler (dữ liệu test)', '2026-10-05 10:00:00+00')
ON CONFLICT DO NOTHING;

-- 4. Ví của Peter Platinum: 1 voucher SAVE100 + 1 quà đang chờ nhận
INSERT INTO user_vouchers (id, tenant_id, member_id, voucher_id, status, redeemed_at)
VALUES ('7e570000-0000-0000-0000-000000000301', 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', '7e570000-0000-0000-0000-000000000102', 'fc111111-1111-1111-1111-111111111111', 'AVAILABLE', now())
ON CONFLICT (id) DO NOTHING;

INSERT INTO user_gift_redemptions (id, tenant_id, member_id, gift_id, points_spent, redemption_code, status, created_at)
VALUES ('7e570000-0000-0000-0000-000000000401', 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', '7e570000-0000-0000-0000-000000000102', 'fd000000-0000-0000-0000-000000000001', 100, 'GIFT-SEED-0001', 'PENDING', '2026-10-05 10:00:00+00')
ON CONFLICT (id) DO NOTHING;

-- 5. Đơn hàng của David Nguyen: 1 đang chuẩn bị (tab Active) + 2 đã hoàn tất (tab Past). VAT 15% đã gồm trong giá.
INSERT INTO orders (
    id, tenant_id, store_id, user_id, order_number, order_code, pickup_method, pickup_time_type,
    pickup_person_name, pickup_person_phone, subtotal_amount, discount_amount, tip_amount, vat_amount,
    total_amount, points_earned, status, payment_status, payment_method, e_receipt_email, created_at, completed_at
)
VALUES
    ('7e570000-0000-0000-0000-000000000501', 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', 'b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22', 'd0000000-0000-0000-0000-000000000001',
     '#101', 'ORD-SEED-0001', 'COUNTER', 'ASAP', 'David Nguyen', '+4797362748',
     178.00, 0.00, 0.00, 23.22, 178.00, 213, 'PREPARING', 'PAID', 'CARD', 'info@ordera.no', now() - interval '10 minutes', NULL),
    ('7e570000-0000-0000-0000-000000000502', 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', 'b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22', 'd0000000-0000-0000-0000-000000000001',
     '#087', 'ORD-SEED-0002', 'TABLE', 'ASAP', 'David Nguyen', '+4797362748',
     198.00, 0.00, 10.00, 25.83, 208.00, 249, 'COMPLETED', 'PAID', 'VIPPS', 'info@ordera.no', '2026-11-01 18:30:00+00', '2026-11-01 18:55:00+00'),
    ('7e570000-0000-0000-0000-000000000503', 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', 'b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22', 'd0000000-0000-0000-0000-000000000001',
     '#064', 'ORD-SEED-0003', 'COUNTER', 'ASAP', 'David Nguyen', '+4797362748',
     89.00, 0.00, 0.00, 11.61, 89.00, 106, 'COMPLETED', 'PAID', 'CARD', 'info@ordera.no', '2026-10-20 12:10:00+00', '2026-10-20 12:30:00+00')
ON CONFLICT (tenant_id, order_code) DO NOTHING;

INSERT INTO order_items (id, order_id, product_id, product_name, unit_price, quantity, item_total)
VALUES
    ('7e570000-0000-0000-0000-000000000601', '7e570000-0000-0000-0000-000000000501', 'f1111111-1111-1111-1111-111111111111', 'Aurora', 89.00, 2, 178.00),
    ('7e570000-0000-0000-0000-000000000602', '7e570000-0000-0000-0000-000000000502', 'f3333333-3333-3333-3333-333333333333', 'Laks Maki', 99.00, 2, 198.00),
    ('7e570000-0000-0000-0000-000000000603', '7e570000-0000-0000-0000-000000000503', 'f2222222-2222-2222-2222-222222222222', 'Tuna Maki', 89.00, 1, 89.00)
ON CONFLICT (id) DO NOTHING;
