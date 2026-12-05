package com.ordera.common.event;

import java.util.UUID;

/**
 * Sự kiện phát ra khi hội viên vừa chứng minh sở hữu SĐT qua OTP (đăng nhập hoặc đăng ký).
 * Các module khác (vd. order) lắng nghe để gắn dữ liệu đã tạo bằng SĐT này khi còn là khách vãng lai.
 *
 * @param tenantId    thương hiệu
 * @param userId      tài khoản hội viên
 * @param phoneNumber SĐT E.164 đã xác thực OTP
 */
public record MemberPhoneVerifiedEvent(UUID tenantId, UUID userId, String phoneNumber) {
}
