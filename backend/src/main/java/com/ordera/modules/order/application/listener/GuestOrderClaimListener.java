package com.ordera.modules.order.application.listener;

import com.ordera.common.event.MemberPhoneVerifiedEvent;
import com.ordera.modules.order.application.usecase.ClaimGuestOrdersUseCase;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

/**
 * Sau khi đăng nhập/đăng ký bằng OTP đã commit, gắn đơn khách vãng lai của SĐT vào hội viên.
 * Chạy sau commit nên lỗi ở đây không làm hỏng việc đăng nhập.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class GuestOrderClaimListener {

    private final ClaimGuestOrdersUseCase claimGuestOrdersUseCase;

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    public void onMemberPhoneVerified(MemberPhoneVerifiedEvent event) {
        try {
            claimGuestOrdersUseCase.execute(event.tenantId(), event.userId(), event.phoneNumber());
        } catch (RuntimeException e) {
            log.error("Failed to claim guest orders for user {} in tenant {}: {}",
                    event.userId(), event.tenantId(), e.getMessage(), e);
        }
    }
}
