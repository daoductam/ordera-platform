package com.ordera.common.util;

import lombok.experimental.UtilityClass;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;

import java.security.Principal;
import java.util.Optional;
import java.util.UUID;

/**
 * Tiện ích xử lý ngữ cảnh danh tính, trích xuất User ID và phân tích an toàn UUID.
 */
@UtilityClass
public class SecurityUtils {

    /**
     * Phân tích chuỗi UUID an toàn, trả về Optional.empty() nếu chuỗi không hợp lệ hoặc null.
     */
    public static Optional<UUID> parseUuid(String uuidStr) {
        if (uuidStr == null || uuidStr.isBlank()) {
            return Optional.empty();
        }
        try {
            return Optional.of(UUID.fromString(uuidStr.trim()));
        } catch (IllegalArgumentException ignored) {
            return Optional.empty();
        }
    }

    /**
     * Lấy UUID người dùng từ Principal do JwtAuthenticationFilter thiết lập (subject của JWT).
     * Không bao giờ tin header do client gửi lên để xác định danh tính (chống IDOR / giả danh).
     */
    public static UUID resolveCurrentUserId(Principal principal) {
        if (principal == null) {
            return null;
        }
        return parseUuid(principal.getName()).orElse(null);
    }

    /**
     * Lấy UUID của người dùng hiện tại trực tiếp từ SecurityContextHolder.
     */
    public static UUID getCurrentUserId() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication != null && authentication.getName() != null) {
            return parseUuid(authentication.getName()).orElse(null);
        }
        return null;
    }
}
