package com.ordera.modules.order.application.usecase;

import com.ordera.modules.ledger.domain.model.TransactionType;
import com.ordera.modules.loyalty.application.usecase.AccruePointsCommand;
import com.ordera.modules.loyalty.application.usecase.AccruePointsUseCase;
import com.ordera.modules.loyalty.infrastructure.persistence.entity.MemberProfileJpaEntity;
import com.ordera.modules.loyalty.infrastructure.persistence.repository.MemberProfileJpaRepository;
import com.ordera.modules.order.application.usecase.impl.ClaimGuestOrdersUseCaseImpl;
import com.ordera.modules.order.infrastructure.persistence.entity.OrderJpaEntity;
import com.ordera.modules.order.infrastructure.persistence.repository.OrderJpaRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@DisplayName("ClaimGuestOrdersUseCase Unit Tests")
class ClaimGuestOrdersUseCaseTest {

    private static final String PHONE = "+4791234567";

    @Mock
    private OrderJpaRepository orderRepository;
    @Mock
    private MemberProfileJpaRepository memberProfileRepository;
    @Mock
    private AccruePointsUseCase accruePointsUseCase;

    @InjectMocks
    private ClaimGuestOrdersUseCaseImpl claimGuestOrdersUseCase;

    private UUID tenantId;
    private UUID userId;
    private MemberProfileJpaEntity profile;

    @BeforeEach
    void setUp() {
        tenantId = UUID.randomUUID();
        userId = UUID.randomUUID();
        profile = MemberProfileJpaEntity.builder().userId(userId).build();
        profile.setId(UUID.randomUUID());
    }

    private OrderJpaEntity guestOrder(int pointsEarned) {
        OrderJpaEntity order = OrderJpaEntity.builder()
                .orderCode("ORD-GUEST-" + pointsEarned)
                .pickupPersonPhone(PHONE)
                .pointsEarned(pointsEarned)
                .build();
        order.setId(UUID.randomUUID());
        return order;
    }

    @Test
    @DisplayName("should attach guest orders to member and accrue their points to the ledger")
    void should_attachOrdersAndAccruePoints_when_guestOrdersExist() {
        // Arrange
        OrderJpaEntity orderWithPoints = guestOrder(120);
        OrderJpaEntity orderWithoutPoints = guestOrder(0);
        when(orderRepository.findByTenantIdAndUserIdIsNullAndPickupPersonPhoneAndStatusNotIn(
                eq(tenantId), eq(PHONE), anyList()))
                .thenReturn(List.of(orderWithPoints, orderWithoutPoints));
        when(memberProfileRepository.findByTenantIdAndUserId(tenantId, userId)).thenReturn(Optional.of(profile));

        // Act
        int claimed = claimGuestOrdersUseCase.execute(tenantId, userId, PHONE);

        // Assert
        assertThat(claimed).isEqualTo(2);
        assertThat(orderWithPoints.getUserId()).isEqualTo(userId);
        assertThat(orderWithoutPoints.getUserId()).isEqualTo(userId);

        ArgumentCaptor<AccruePointsCommand> command = ArgumentCaptor.forClass(AccruePointsCommand.class);
        verify(accruePointsUseCase).execute(command.capture());
        assertThat(command.getValue().getPointsDelta()).isEqualTo(120);
        assertThat(command.getValue().getMemberId()).isEqualTo(profile.getId());
        assertThat(command.getValue().getTransactionType()).isEqualTo(TransactionType.ORDER_EARN);
        assertThat(command.getValue().getReferenceId()).isEqualTo(orderWithPoints.getId().toString());
    }

    @Test
    @DisplayName("should do nothing when phone has no guest orders")
    void should_returnZero_when_noGuestOrders() {
        // Arrange
        when(orderRepository.findByTenantIdAndUserIdIsNullAndPickupPersonPhoneAndStatusNotIn(
                eq(tenantId), eq(PHONE), anyList()))
                .thenReturn(List.of());

        // Act
        int claimed = claimGuestOrdersUseCase.execute(tenantId, userId, PHONE);

        // Assert
        assertThat(claimed).isZero();
        verify(orderRepository, never()).save(any());
        verifyNoInteractions(accruePointsUseCase);
    }

    @Test
    @DisplayName("should ignore calls without verified phone or user")
    void should_returnZero_when_inputMissing() {
        assertThat(claimGuestOrdersUseCase.execute(tenantId, null, PHONE)).isZero();
        assertThat(claimGuestOrdersUseCase.execute(tenantId, userId, " ")).isZero();
        verifyNoInteractions(orderRepository, accruePointsUseCase);
    }
}
