# Improvement Walkthrough: api-integration — P1 Frontend

- **Analysis:** [2026-11-17-analysis.md](2026-11-17-analysis.md)
- **Items approved:** Backlog #1–#8 (P1 frontend)
- **Items implemented:** 8/8
- **Chưa làm:** #9 (bảo mật `X-User-ID`), #10 (BE cấp token cho SĐT mới), #11 (giỏ hàng guest) — cần sửa backend

## Implementation Log

| # | Hạng mục | File chính | Cách sửa |
|---|---|---|---|
| 1 | Bỏ "giả thành công" | `CheckoutView.tsx`, `RewardsPage.tsx`, `AuthContext.tsx`, `AccountPage.tsx` | Checkout/đổi thưởng/cập nhật hồ sơ chỉ báo thành công khi BE trả 2xx; lỗi BE hiển thị (`role="alert"` hoặc alert). Bỏ fallback tự tính VAT/điểm ở FE |
| 2 | Map profile + summary | `apiService.getProfile`, `AccountPage.tsx`, `types/index.ts` | Đọc `loyalty.*`, `quickActionCounters.*`, `avatarUrl`, `hasMissingPointsNotice`; summary dùng `activeVouchersCount`/`availableGiftsCount` |
| 3 | Đăng ký OTP | `AuthContext.tsx`, `AuthFlowPage.tsx`, `OtpVerificationModal.tsx` | Payload `{channel, phoneNumber(E.164), email, fullName, dateOfBirth}`; OTP chỉ gửi khi bấm **Get code** sau khi chọn kênh (prop `onRequestCode`). Login: không set `isLoggedIn` khi BE không trả `accessToken`; rẽ nhánh 04.03/04.04 theo `isProfileComplete`. Logout gửi `refreshToken` |
| 4 | Giỏ hàng | `CartContext.tsx`, `StoreDiscoveryPage.tsx` | Khi đã đăng nhập, `CartResponse.items` là nguồn chuẩn; PATCH/DELETE dùng `itemId`; lỗi -> tải lại giỏ từ server. Store đã xác nhận lưu ở `ordera_store_id` (`selectStore`) |
| 5 | Checkout | `apiService.submitOrder`, `CheckoutView.tsx`, `CartPage.tsx` | Payload `cartId, pickupMethod (COUNTER/TABLE), pickupPersonName, pickupPersonPhone, paymentMethod (CARD), tipAmount, voucherCode`, header `Idempotency-Key`. Tổng tiền/điểm hiển thị lấy từ preview của BE. Drawer My Offers dùng ví voucher thật |
| 6 | Ngày sinh | `lib/utils.ts` (`toIsoDate`, `toDisplayDate`, `toE164Phone`), `apiService` | UI DD/MM/YYYY <-> BE YYYY-MM-DD. Màn 04.04 gọi `POST /loyalty/members/complete-profile` |
| 7 | Orders | `OrdersPage.tsx`, `apiService.getMyOrders` | Gọi riêng `tab=ACTIVE` và `tab=PAST`; map `status`, `pickupMethod`, `orderCode` |
| 8 | Rewards | `apiService` (`getMyWallet`, `getRewardCatalog`, `redeemReward`, `redeemGift`), `RewardsPage.tsx`, `GetMoreRewardsView.tsx` | Ví map `userVoucherId`/`validUntil` + gifts; catalog lấy từ BE (bỏ hardcode `rd-1`); đổi voucher/quà bằng UUID thật, xong thì tải lại ví + điểm |

## Kiểm chứng (2026-11-17, BE docker build mới + Vite dev)
- `tsc -p tsconfig.app.json` sạch; `oxlint` chỉ còn warning.
- Kiểm tra tay bằng user seed David Nguyen:
  - Login OTP -> `/account`: Silver, 120 điểm, 300 điểm trọn đời, cần 100 điểm lên hạng, badge Voucher = 2 ✅
  - `/rewards`: ví hiện 2 voucher thật (SAVE100, OFF30); catalog 2 voucher + 1 quà ✅
  - Thêm món -> `POST /cart/items` 201; tăng số lượng -> `PATCH /cart/items/{itemId}` 200 ✅
  - Checkout: preview 200 (178 Kr, +213 điểm); Pay -> `POST /orders/checkout` **201**; đơn hiện ở tab Active ✅
- Playwright: 8 passed / 2 failed. Cả 2 test chạy ở chế độ **khách chưa đăng nhập**:
  - `02-cart-and-checkout`: nút Pay bị khoá vì guest không checkout được (backlog #11). Trước đây test pass chỉ vì FE giả thành công.
  - `05-rewards-and-orders`: `/rewards/catalog` trả 401 cho guest, nên không còn nút Redeem hardcode.
  - Cần cập nhật e2e để đăng nhập trước (fixture lấy OTP từ Redis local).

## Known Limitations
- Đổi voucher/quà chưa được bấm thử, để giữ điểm của dữ liệu seed; các API này đã được nối và kiểm tra kiểu.
- Guest checkout vẫn chưa chạy (cần BE #11). Login bằng SĐT chưa đăng ký sẽ báo "chưa có tài khoản" cho đến khi làm BE #10.
- Danh sách quà trong drawer My Offers vẫn là mock (P2 #12).

---

# Phần 2: Trạng thái tài khoản (Khách / SĐT mới / Hồ sơ thiếu / Hội viên) + seed test

## Hành vi hệ thống sau khi sửa

| Trạng thái | Đặt món & checkout | Ưu đãi / Đơn hàng | Đăng nhập OTP |
|---|---|---|---|
| **Khách vãng lai** | Giỏ hàng trên server, nhận diện bằng header `X-Cart-ID`; checkout/preview không cần token | Hiện thẻ "Đăng nhập để xem…" (`GuestLoginPrompt`) | — |
| **SĐT chưa đăng ký** | — | — | Verify OTP -> BE tạo **tài khoản chờ** (chỉ SĐT, hạng New) + JWT thật, `isProfileComplete=false` -> FE chuyển sang `/account?view=update-profile` (04.04) |
| **Hồ sơ thiếu** (chưa họ tên/email) | Như hội viên | Như hội viên | Vào `/account` bị chuyển sang 04.04; SĐT bị khoá; lưu bằng `POST /loyalty/members/complete-profile` |
| **Hội viên đầy đủ** | Giỏ theo `userId`; nếu đang có giỏ khách thì **nhận/gộp** vào giỏ hội viên khi đăng nhập | Ví, catalog, đơn hàng thật | `isProfileComplete=true` -> `/account` |
| Đăng xuất | Giỏ hội viên vẫn lưu trên server; máy quay về giỏ khách trống | — | — |

Đăng ký (03.x) bằng SĐT đang ở trạng thái "chờ" sẽ hoàn thiện tài khoản đó thay vì báo trùng.

## Thay đổi chính
- **BE auth:** thêm `MemberAccountProvisioningService` (tạo tài khoản chờ, hồ sơ hạng New, quy tắc trùng khi đăng ký); `VerifyOtpUseCaseImpl` bỏ `tempAuthToken` giả; `SendRegisterOtp`/`VerifyRegisterOtp` cho phép hoàn thiện tài khoản chờ. Migration `V12__allow_pending_member_accounts.sql` (users.email, full_name cho phép NULL).
- **BE cart/order:** `CartService` nhận `guestCartId` (header `X-Cart-ID`); chỉ dùng được giỏ chưa gắn hội viên; khi đăng nhập thì nhận hoặc gộp giỏ khách. `Cart.isOwnedBy()` chặn preview/checkout giỏ của người khác (IDOR qua `cartId`). `SecurityConfig` mở `POST /orders/checkout` và `/orders/checkout/preview` cho khách.
- **FE:** `CartContext` gửi `X-Cart-ID`, server là nguồn chuẩn cho cả khách; `CheckoutView` không điền sẵn dữ liệu hội viên cho khách, kiểm tra tên/SĐT; `UpdateProfileView` lấy dữ liệu thật, khoá SĐT, bỏ trường mật khẩu (hệ thống đăng nhập OTP); `AccountPage` tự chuyển 04.04 khi hồ sơ thiếu; `GuestLoginPrompt` ở `/rewards`, `/orders`.
- **Test:** BE thêm test tài khoản chờ, gộp giỏ khách, chặn `X-Cart-ID` của người khác, chặn preview giỏ người khác. E2E thêm `07-account-states.spec.ts`; global setup đăng nhập David và tài khoản chờ.

## Tài khoản test (seed `V13__seed_test_accounts.sql`)

| SĐT | Trạng thái | Dùng để test |
|---|---|---|
| `+4797362748` | David Nguyen · Silver | Hồ sơ đầy đủ, 2 voucher, 1 đơn active + 2 đơn past |
| `+4790000001` | Nora New · New, 0 điểm | Trạng thái rỗng |
| `+4790000002` | Peter Platinum · 1400 điểm | Đổi được mọi voucher/quà; có sẵn voucher + quà |
| `+4790000003` | Tài khoản chờ (chưa họ tên/email) | Màn 04.04 |
| `+4790000099` | Không có sẵn trong DB | Đăng nhập SĐT mới (lần chạy đầu tạo tài khoản chờ) |

Lấy OTP ở local: `docker exec ordera-redis redis-cli GET auth:otp:a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11:+4790000002`

## Kiểm chứng
- Backend: `mvn test` 311/311 pass; migration V12, V13 chạy trên Postgres docker.
- Frontend: `tsc` sạch, `oxlint` chỉ warning.
- Playwright: **14/14 pass** (gồm khách checkout 201, SĐT mới -> 04.04, tài khoản chờ -> 04.04, lời nhắc đăng nhập cho khách).

## Còn lại
- `SecurityUtils` vẫn tin header `X-User-ID` hơn JWT (backlog #9); các route cá nhân vẫn `permitAll`.
- Điểm của đơn khách vãng lai chưa được ghi nhận sau khi đăng ký (luồng "nhập SĐT để tích điểm" là P2).
- Test e2e chạy trên DB local thật nên mỗi lần chạy tạo thêm đơn cho David và cho khách.

---

# Phần 3: Bảo mật danh tính + điểm cho đơn khách vãng lai

## Bảo mật (backlog #9)
- `JwtAuthenticationFilter`: bỏ nhánh xác thực bằng header `X-User-ID` (trước đây ai gửi header này là đăng nhập được thành người khác trên **mọi** route). Token chỉ có hiệu lực khi `tenant_id` trong JWT khớp header `X-Tenant-ID`.
- `SecurityUtils.resolveCurrentUserId(Principal)`: chỉ lấy userId từ JWT. Bỏ tham số `X-User-ID` khỏi `CartController`, `OrderController`, `StoreController`, `NotificationController`, `SupportInquiryController`.
- `SecurityConfig`: route cá nhân bắt buộc JWT (`/loyalty/members/**`, `/loyalty/claims/**`, `/rewards/my-wallet|summary|catalog|*/redeem`, `/notifications/**`, `/support/**`, `/stores/favorites`, `/stores/*/favorite`); chưa đăng nhập -> 401 JSON `{"error":{"code":"UNAUTHORIZED"}}`. Route công khai giữ cho khách: cửa hàng, thực đơn, `/loyalty/tiers`, giỏ hàng, checkout/preview, kiosk.
- Swagger/dev: dùng nút Authorize với access token lấy từ luồng OTP (đã ghi trong `docs/designs/architecture/enterprise-architecture.md`).

## Điểm cho đơn khách vãng lai
- Auth phát `MemberPhoneVerifiedEvent` mỗi khi SĐT được xác thực OTP (đăng nhập hoặc đăng ký).
- Module order lắng nghe sau khi transaction commit (`GuestOrderClaimListener` -> `ClaimGuestOrdersUseCase`): đơn có `user_id IS NULL` và `pickup_person_phone` = SĐT vừa xác thực (trừ đơn CANCELLED) được gắn vào hội viên; điểm của từng đơn ghi qua `AccruePointsUseCase` (`ORDER_EARN`, `reference_id` = id đơn). Idempotent vì đơn đã gắn thì không xử lý lại.
- Chỉ chủ SĐT (đã qua OTP) mới nhận được đơn/điểm, nên việc khách gõ SĐT người khác lúc checkout không chuyển điểm cho kẻ gian.

## Kiểm chứng
- Backend `mvn test`: 316/316 (thêm `JwtAuthenticationFilterTest`, `ClaimGuestOrdersUseCaseTest`; test controller chuyển sang `Principal`).
- Playwright 15/15: thêm "khách đặt đơn -> đăng nhập bằng SĐT người nhận -> đơn hiện trong lịch sử" và "X-User-ID trả 401".
- DB: đơn khách của `+4790000088` đã gắn hội viên, ledger `ORDER_EARN +188`, `current_points = 188`.

## Ghi chú
- E2E chạy trên DB local thật nên mỗi lần chạy tạo thêm đơn (David, `+4790000088`); điểm đã ghi ledger là bất biến theo quy ước dự án nên không xoá sau test.
