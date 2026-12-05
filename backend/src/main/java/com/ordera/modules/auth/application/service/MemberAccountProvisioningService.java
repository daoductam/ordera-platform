package com.ordera.modules.auth.application.service;

import com.ordera.common.event.MemberPhoneVerifiedEvent;
import com.ordera.common.exception.BusinessException;
import com.ordera.modules.auth.domain.exception.AuthErrorCode;
import com.ordera.modules.auth.domain.model.UserRole;
import com.ordera.modules.auth.domain.model.UserStatus;
import com.ordera.modules.auth.infrastructure.persistence.entity.UserJpaEntity;
import com.ordera.modules.auth.infrastructure.persistence.repository.UserRepository;
import com.ordera.modules.loyalty.infrastructure.persistence.entity.MemberProfileJpaEntity;
import com.ordera.modules.loyalty.infrastructure.persistence.entity.TierDefinitionJpaEntity;
import com.ordera.modules.loyalty.infrastructure.persistence.repository.MemberProfileRepository;
import com.ordera.modules.loyalty.infrastructure.persistence.repository.TierDefinitionRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/**
 * Khởi tạo tài khoản hội viên dùng chung cho luồng Đăng ký (03.x) và Đăng nhập OTP lần đầu (02.07 -> 04.04).
 *
 * <p>Tài khoản "chờ hoàn thiện" (pending) chỉ có SĐT đã xác thực, chưa có họ tên/email.
 * Người dùng hoàn thiện qua POST /loyalty/members/complete-profile hoặc luồng đăng ký.</p>
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class MemberAccountProvisioningService {

    private static final int INITIAL_TIER_ORDER = 1;
    private static final String BARCODE_PREFIX = "ORD-MEM-";

    private final UserRepository userRepository;
    private final MemberProfileRepository memberProfileRepository;
    private final TierDefinitionRepository tierDefinitionRepository;
    private final ApplicationEventPublisher eventPublisher;

    /**
     * Báo cho các module khác rằng hội viên vừa chứng minh sở hữu SĐT qua OTP
     * (vd. module order gắn đơn khách vãng lai + cộng điểm). Xử lý sau khi transaction đăng nhập commit.
     */
    public void publishPhoneVerified(UUID tenantId, UserJpaEntity user) {
        eventPublisher.publishEvent(new MemberPhoneVerifiedEvent(tenantId, user.getId(), user.getPhoneNumber()));
    }

    /** Hồ sơ đủ khi đã có họ tên và email (Figma 02.07: isProfileComplete). */
    public boolean isProfileComplete(UserJpaEntity user) {
        return isNotBlank(user.getFullName()) && isNotBlank(user.getEmail());
    }

    /**
     * Quy tắc trùng tài khoản khi đăng ký (Figma 03.x, lỗi 409 ACCOUNT_ALREADY_EXISTS):
     * - SĐT thuộc tài khoản đã hoàn thiện hồ sơ -> trùng.
     * - SĐT thuộc tài khoản chờ hoàn thiện (tạo khi đăng nhập OTP lần đầu) -> cho phép đăng ký để hoàn thiện.
     * - Email đã thuộc về một SĐT khác -> trùng.
     */
    public void ensureCanRegister(UUID tenantId, String phoneNumber, String email) {
        boolean phoneTaken = userRepository.findByTenantIdAndPhoneNumber(tenantId, phoneNumber)
                .filter(this::isProfileComplete)
                .isPresent();
        boolean emailTaken = email != null && userRepository.findByTenantIdAndEmail(tenantId, email)
                .filter(owner -> !phoneNumber.equals(owner.getPhoneNumber()))
                .isPresent();
        if (phoneTaken || emailTaken) {
            throw new BusinessException(AuthErrorCode.USER_ALREADY_EXISTS);
        }
    }

    /** Tạo user chỉ có SĐT đã xác thực + hồ sơ loyalty hạng New, 0 điểm. */
    public UserJpaEntity createPendingMember(UUID tenantId, String phoneNumber) {
        UserJpaEntity user = UserJpaEntity.builder()
                .phoneNumber(phoneNumber)
                .phoneVerified(true)
                .emailVerified(false)
                .role(UserRole.CUSTOMER.name())
                .status(UserStatus.ACTIVE.name())
                .lastLoginAt(Instant.now())
                .build();
        user.setTenantId(tenantId);
        UserJpaEntity saved = userRepository.save(user);

        createMemberProfile(tenantId, saved.getId(), phoneNumber, null);
        log.info("Created pending member account for tenant {} user {}", tenantId, saved.getId());
        return saved;
    }

    /** Tìm hạng khởi tạo (New) của thương hiệu. */
    public TierDefinitionJpaEntity resolveInitialTier(UUID tenantId) {
        return tierDefinitionRepository.findByTenantIdAndTierOrder(tenantId, INITIAL_TIER_ORDER)
                .orElseGet(() -> tierDefinitionRepository.findByTenantIdOrderByTierOrderAsc(tenantId).stream()
                        .findFirst()
                        .orElseThrow(() -> new BusinessException(
                                AuthErrorCode.USER_NOT_FOUND, "Không tìm thấy cấu hình hạng thẻ khởi tạo")));
    }

    /** Tạo hồ sơ loyalty hạng New nếu user chưa có (idempotent). */
    public MemberProfileJpaEntity createMemberProfile(
            UUID tenantId, UUID userId, String phoneNumber, LocalDate dateOfBirth) {
        return memberProfileRepository.findByTenantIdAndUserId(tenantId, userId)
                .orElseGet(() -> {
                    MemberProfileJpaEntity profile = MemberProfileJpaEntity.builder()
                            .userId(userId)
                            .currentTierId(resolveInitialTier(tenantId).getId())
                            .currentPoints(0)
                            .lifetimePoints(0)
                            .barcodeToken(BARCODE_PREFIX + phoneNumber.replace("+", ""))
                            .dateOfBirth(dateOfBirth)
                            .build();
                    profile.setTenantId(tenantId);
                    return memberProfileRepository.save(profile);
                });
    }

    private static boolean isNotBlank(String value) {
        return value != null && !value.isBlank();
    }
}
