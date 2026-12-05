package com.ordera.modules.order.application.usecase.impl;

import com.ordera.modules.ledger.domain.model.TransactionType;
import com.ordera.modules.loyalty.application.usecase.AccruePointsCommand;
import com.ordera.modules.loyalty.application.usecase.AccruePointsUseCase;
import com.ordera.modules.loyalty.infrastructure.persistence.entity.MemberProfileJpaEntity;
import com.ordera.modules.loyalty.infrastructure.persistence.repository.MemberProfileJpaRepository;
import com.ordera.modules.order.application.usecase.ClaimGuestOrdersUseCase;
import com.ordera.modules.order.domain.model.OrderStatus;
import com.ordera.modules.order.infrastructure.persistence.entity.OrderJpaEntity;
import com.ordera.modules.order.infrastructure.persistence.repository.OrderJpaRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Khách đặt đơn khi chưa đăng nhập (nhập SĐT người nhận), sau đó xác thực SĐT đó qua OTP:
 * đơn được chuyển sang tài khoản hội viên (hiện trong lịch sử đơn) và điểm của đơn được cộng qua points_ledger.
 *
 * <p>Idempotent: chỉ xử lý đơn còn {@code user_id IS NULL}; sau khi gắn, đơn không bao giờ bị xử lý lại.</p>
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class ClaimGuestOrdersUseCaseImpl implements ClaimGuestOrdersUseCase {

    private static final List<String> NON_CLAIMABLE_STATUSES = List.of(OrderStatus.CANCELLED.name());
    private static final String LEDGER_REFERENCE_TYPE = "ORDER";

    private final OrderJpaRepository orderRepository;
    private final MemberProfileJpaRepository memberProfileRepository;
    private final AccruePointsUseCase accruePointsUseCase;

    @Override
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public int execute(UUID tenantId, UUID userId, String verifiedPhoneNumber) {
        if (tenantId == null || userId == null || verifiedPhoneNumber == null || verifiedPhoneNumber.isBlank()) {
            return 0;
        }

        List<OrderJpaEntity> guestOrders = orderRepository
                .findByTenantIdAndUserIdIsNullAndPickupPersonPhoneAndStatusNotIn(
                        tenantId, verifiedPhoneNumber, NON_CLAIMABLE_STATUSES);
        if (guestOrders.isEmpty()) {
            return 0;
        }

        Optional<MemberProfileJpaEntity> profile = memberProfileRepository.findByTenantIdAndUserId(tenantId, userId);
        for (OrderJpaEntity order : guestOrders) {
            order.setUserId(userId);
            orderRepository.save(order);
            profile.ifPresent(member -> accrueOrderPoints(tenantId, member.getId(), order));
        }

        log.info("Claimed {} guest order(s) for user {} in tenant {}", guestOrders.size(), userId, tenantId);
        return guestOrders.size();
    }

    private void accrueOrderPoints(UUID tenantId, UUID memberId, OrderJpaEntity order) {
        if (order.getPointsEarned() <= 0) {
            return;
        }
        accruePointsUseCase.execute(AccruePointsCommand.builder()
                .tenantId(tenantId)
                .memberId(memberId)
                .transactionType(TransactionType.ORDER_EARN)
                .pointsDelta(order.getPointsEarned())
                .referenceType(LEDGER_REFERENCE_TYPE)
                .referenceId(order.getId().toString())
                .description("Tích điểm đơn khách vãng lai " + order.getOrderCode())
                .build());
    }
}
