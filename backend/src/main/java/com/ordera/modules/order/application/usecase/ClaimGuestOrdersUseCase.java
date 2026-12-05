package com.ordera.modules.order.application.usecase;

import java.util.UUID;

/**
 * Gắn các đơn khách vãng lai (đặt bằng SĐT người nhận) vào tài khoản hội viên sở hữu SĐT đó
 * và ghi nhận điểm thưởng của các đơn này vào sổ cái điểm.
 */
public interface ClaimGuestOrdersUseCase {

    /**
     * @return số đơn đã được gắn vào hội viên
     */
    int execute(UUID tenantId, UUID userId, String verifiedPhoneNumber);
}
