package com.ordera.modules.order.application.service;

import com.ordera.common.exception.BusinessException;
import com.ordera.common.util.OrderCalculationUtils;
import com.ordera.modules.catalog.infrastructure.persistence.entity.ProductJpaEntity;
import com.ordera.modules.catalog.infrastructure.persistence.entity.ProductModifierJpaEntity;
import com.ordera.modules.catalog.infrastructure.persistence.repository.ProductModifierRepository;
import com.ordera.modules.catalog.infrastructure.persistence.repository.ProductRepository;
import com.ordera.modules.order.domain.constant.OrderConstants;
import com.ordera.modules.order.domain.exception.OrderErrorCode;
import com.ordera.modules.order.domain.model.Cart;
import com.ordera.modules.order.domain.model.CartItem;
import com.ordera.modules.order.infrastructure.adapter.RedisCartStorageAdapter;
import com.ordera.modules.order.infrastructure.mapper.OrderDtoMapper;
import com.ordera.modules.order.infrastructure.persistence.entity.CartItemJpaEntity;
import com.ordera.modules.order.infrastructure.persistence.entity.CartJpaEntity;
import com.ordera.modules.order.infrastructure.persistence.repository.CartItemJpaRepository;
import com.ordera.modules.order.infrastructure.persistence.repository.CartJpaRepository;
import com.ordera.modules.order.presentation.dto.request.AddCartItemRequest;
import com.ordera.modules.order.presentation.dto.response.CartItemDetailResponse;
import com.ordera.modules.order.presentation.dto.response.CartResponse;
import com.ordera.modules.tenant.infrastructure.persistence.entity.StoreJpaEntity;
import com.ordera.modules.tenant.infrastructure.persistence.repository.StoreRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.*;
import java.util.stream.Collectors;

/**
 * Dịch vụ quản lý giỏ hàng khách hàng.
 * Phối hợp lưu trữ phân tán Redis (TTL 7 ngày) và cơ sở dữ liệu Postgres.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class CartService {

    private final RedisCartStorageAdapter redisCartStorage;
    private final CartJpaRepository cartJpaRepository;
    private final CartItemJpaRepository cartItemJpaRepository;
    private final ProductRepository productRepository;
    private final ProductModifierRepository productModifierRepository;
    private final StoreRepository storeRepository;
    private final OrderDtoMapper orderDtoMapper;

    private static final int MAX_ITEM_QUANTITY = 99;

    /**
     * Lấy chi tiết giỏ hàng hiện tại (API 6.1).
     */
    @Transactional
    public CartResponse getMyCart(UUID tenantId, UUID userId, UUID guestCartId, UUID storeId) {
        Cart cart = getOrCreateCartDomain(tenantId, userId, guestCartId, storeId);
        return buildCartResponse(tenantId, cart);
    }

    /**
     * Thêm món ăn vào giỏ kèm modifiers (API 6.2).
     */
    @Transactional
    public CartResponse addItem(UUID tenantId, UUID userId, UUID guestCartId, AddCartItemRequest request) {
        if (request.getQuantity() < 1 || request.getQuantity() > 99) {
            throw new BusinessException(OrderErrorCode.INVALID_QUANTITY);
        }

        ProductJpaEntity product = productRepository.findByIdAndTenantId(request.getProductId(), tenantId)
                .orElseThrow(() -> new BusinessException(OrderErrorCode.PRODUCT_NOT_FOUND));

        if (!product.isAvailable()) {
            throw new BusinessException(OrderErrorCode.STOCK_UNAVAILABLE, "Món ăn hiện đang tạm ngưng phục vụ.");
        }

        UUID storeId = request.getStoreId() != null ? request.getStoreId() : product.getTenantId();
        Cart cart = getOrCreateCartDomain(tenantId, userId, guestCartId, storeId);

        List<ProductModifierJpaEntity> modifiers = Collections.emptyList();
        if (request.getSelectedModifierIds() != null && !request.getSelectedModifierIds().isEmpty()) {
            modifiers = productModifierRepository.findAllById(request.getSelectedModifierIds());
        }

        List<BigDecimal> modifierPrices = modifiers.stream()
                .map(ProductModifierJpaEntity::getExtraPrice)
                .toList();

        List<String> modifierNames = modifiers.stream()
                .map(ProductModifierJpaEntity::getName)
                .toList();

        List<UUID> selectedIds = request.getSelectedModifierIds() != null
                ? new ArrayList<>(request.getSelectedModifierIds())
                : new ArrayList<>();
        Collections.sort(selectedIds);

        // Tìm xem đã có món tương tự cùng bộ modifiers trong giỏ chưa
        Optional<CartItem> matchingItem = cart.getItems().stream()
                .filter(item -> item.getProductId().equals(product.getId())
                        && areModifiersEqual(item.getSelectedModifierIds(), selectedIds))
                .findFirst();

        if (matchingItem.isPresent()) {
            CartItem existing = matchingItem.get();
            int newQty = existing.getQuantity() + request.getQuantity();
            if (newQty > 99) {
                newQty = 99;
            }
            existing.setQuantity(newQty);
            existing.setSubtotalPrice(OrderCalculationUtils.calculateItemTotal(product.getBasePrice(), modifierPrices, newQty));
        } else {
            BigDecimal itemTotal = OrderCalculationUtils.calculateItemTotal(
                    product.getBasePrice(), modifierPrices, request.getQuantity());

            CartItem newItem = CartItem.builder()
                    .id(UUID.randomUUID())
                    .cartId(cart.getId())
                    .productId(product.getId())
                    .productName(product.getName())
                    .unitPrice(product.getBasePrice())
                    .quantity(request.getQuantity())
                    .subtotalPrice(itemTotal)
                    .selectedModifierIds(selectedIds)
                    .modifierNames(modifierNames)
                    .specialInstruction(request.getSpecialInstructions())
                    .createdAt(Instant.now())
                    .build();
            cart.getItems().add(newItem);
        }

        recalculateAndPersist(tenantId, cart);
        return buildCartResponse(tenantId, cart);
    }

    /**
     * Cập nhật số lượng (+/-) hoặc xóa món khỏi giỏ (API 6.3).
     */
    @Transactional
    public CartResponse updateItemQuantity(UUID tenantId, UUID userId, UUID guestCartId, UUID itemId, int quantity) {
        if (quantity < 0 || quantity > 99) {
            throw new BusinessException(OrderErrorCode.INVALID_QUANTITY);
        }

        Cart cart = getOrCreateCartDomain(tenantId, userId, guestCartId, null);
        CartItem item = cart.getItems().stream()
                .filter(i -> i.getId().equals(itemId))
                .findFirst()
                .orElseThrow(() -> new BusinessException(OrderErrorCode.CART_ITEM_NOT_FOUND));

        if (quantity == 0) {
            cart.getItems().remove(item);
        } else {
            item.setQuantity(quantity);
            List<BigDecimal> modifierPrices = Collections.emptyList();
            if (item.getSelectedModifierIds() != null && !item.getSelectedModifierIds().isEmpty()) {
                modifierPrices = productModifierRepository.findAllById(item.getSelectedModifierIds())
                        .stream().map(ProductModifierJpaEntity::getExtraPrice).toList();
            }
            item.setSubtotalPrice(OrderCalculationUtils.calculateItemTotal(item.getUnitPrice(), modifierPrices, quantity));
        }

        recalculateAndPersist(tenantId, cart);
        return buildCartResponse(tenantId, cart);
    }

    @Transactional
    public CartResponse deleteItem(UUID tenantId, UUID userId, UUID guestCartId, UUID itemId) {
        return updateItemQuantity(tenantId, userId, guestCartId, itemId, 0);
    }

    /**
     * Cập nhật ghi chú dị ứng / lưu ý đặc biệt (API 6.4).
     */
    @Transactional
    public CartResponse updateComment(UUID tenantId, UUID userId, UUID guestCartId, String comment) {
        if (comment != null && comment.length() > OrderConstants.MAX_ALLERGY_NOTE_LENGTH) {
            throw new BusinessException(OrderErrorCode.COMMENT_TOO_LONG);
        }

        Cart cart = getOrCreateCartDomain(tenantId, userId, guestCartId, null);
        cart.setComment(comment);
        recalculateAndPersist(tenantId, cart);
        return buildCartResponse(tenantId, cart);
    }

    /**
     * Lấy Cart Domain Object phục vụ UseCase Checkout & Preview.
     */
    public Cart getCartDomain(UUID tenantId, UUID cartId) {
        return redisCartStorage.getCartById(tenantId, cartId)
                .orElseGet(() -> loadCartFromDatabase(tenantId, cartId)
                        .orElseThrow(() -> new BusinessException(OrderErrorCode.CART_NOT_FOUND)));
    }

    /**
     * Dọn dẹp giỏ hàng sau khi thanh toán thành công.
     */
    @Transactional
    public void clearCart(UUID tenantId, UUID cartId, UUID userId) {
        redisCartStorage.deleteCart(tenantId, cartId, userId);
        cartItemJpaRepository.deleteByCartId(cartId);
        cartJpaRepository.deleteByIdAndTenantId(cartId, tenantId);
        log.info("Cleared cart {} for user {} in tenant {}", cartId, userId, tenantId);
    }

    /**
     * Xác định giỏ hàng của người gọi:
     * - Hội viên: giỏ theo userId; nếu kèm X-Cart-ID của giỏ khách vãng lai thì nhận/gộp giỏ đó (đăng nhập giữa chừng).
     * - Khách vãng lai: giỏ theo X-Cart-ID (chỉ giỏ chưa gắn hội viên, tránh truy cập giỏ người khác).
     * - Không tìm thấy: tạo giỏ mới.
     */
    private Cart getOrCreateCartDomain(UUID tenantId, UUID userId, UUID guestCartId, UUID storeId) {
        Optional<Cart> guestCart = findGuestCart(tenantId, guestCartId);

        if (userId != null) {
            Optional<Cart> memberCart = findMemberCart(tenantId, userId);
            if (guestCart.isPresent()) {
                return claimGuestCart(tenantId, userId, memberCart, guestCart.get());
            }
            if (memberCart.isPresent()) {
                return memberCart.get();
            }
        } else if (guestCart.isPresent()) {
            return guestCart.get();
        }

        return createCart(tenantId, userId, storeId);
    }

    private Optional<Cart> findMemberCart(UUID tenantId, UUID userId) {
        Optional<Cart> cached = redisCartStorage.getCartByUserId(tenantId, userId);
        if (cached.isPresent()) {
            return cached;
        }
        return cartJpaRepository.findByTenantIdAndUserId(tenantId, userId).map(entity -> {
            Cart loaded = buildCartFromEntity(entity);
            redisCartStorage.saveCart(loaded);
            return loaded;
        });
    }

    private Optional<Cart> findGuestCart(UUID tenantId, UUID guestCartId) {
        if (guestCartId == null) {
            return Optional.empty();
        }
        return redisCartStorage.getCartById(tenantId, guestCartId)
                .or(() -> loadCartFromDatabase(tenantId, guestCartId))
                .filter(cart -> cart.getUserId() == null);
    }

    /**
     * Khách thêm món rồi mới đăng nhập: chưa có giỏ hội viên thì nhận luôn giỏ khách,
     * đã có thì gộp món của giỏ khách vào giỏ hội viên và xoá giỏ khách.
     */
    private Cart claimGuestCart(UUID tenantId, UUID userId, Optional<Cart> memberCart, Cart guestCart) {
        if (memberCart.isEmpty()) {
            guestCart.setUserId(userId);
            cartJpaRepository.findByIdAndTenantId(guestCart.getId(), tenantId).ifPresent(entity -> {
                entity.setUserId(userId);
                cartJpaRepository.save(entity);
            });
            recalculateAndPersist(tenantId, guestCart);
            log.info("User {} claimed guest cart {} in tenant {}", userId, guestCart.getId(), tenantId);
            return guestCart;
        }

        Cart target = memberCart.get();
        for (CartItem guestItem : guestCart.getItems()) {
            Optional<CartItem> sameItem = target.getItems().stream()
                    .filter(item -> item.getProductId().equals(guestItem.getProductId())
                            && areModifiersEqual(item.getSelectedModifierIds(), guestItem.getSelectedModifierIds()))
                    .findFirst();
            if (sameItem.isPresent()) {
                CartItem existing = sameItem.get();
                int mergedQty = Math.min(MAX_ITEM_QUANTITY, existing.getQuantity() + guestItem.getQuantity());
                existing.setSubtotalPrice(existing.getSubtotalPrice()
                        .divide(BigDecimal.valueOf(existing.getQuantity()), 2, RoundingMode.HALF_UP)
                        .multiply(BigDecimal.valueOf(mergedQty)));
                existing.setQuantity(mergedQty);
            } else {
                guestItem.setCartId(target.getId());
                target.getItems().add(guestItem);
            }
        }
        recalculateAndPersist(tenantId, target);
        clearCart(tenantId, guestCart.getId(), null);
        log.info("Merged guest cart {} into cart {} of user {}", guestCart.getId(), target.getId(), userId);
        return target;
    }

    private Cart createCart(UUID tenantId, UUID userId, UUID storeId) {

        UUID finalStoreId = storeId;
        if (finalStoreId == null) {
            finalStoreId = storeRepository.findByTenantIdAndActive(tenantId, true).stream()
                    .map(StoreJpaEntity::getId)
                    .findFirst()
                    .orElseGet(() -> storeRepository.findByTenantId(tenantId).stream()
                            .map(StoreJpaEntity::getId)
                            .findFirst()
                            .orElse(null));
        }
        if (finalStoreId == null) {
            throw new BusinessException(OrderErrorCode.STORE_NOT_FOUND);
        }
        CartJpaEntity entity = CartJpaEntity.builder()
                .storeId(finalStoreId)
                .userId(userId)
                .build();
        entity.setTenantId(tenantId);
        entity = cartJpaRepository.save(entity);

        Cart cart = Cart.builder()
                .id(entity.getId())
                .tenantId(tenantId)
                .storeId(finalStoreId)
                .userId(userId)
                .items(new ArrayList<>())
                .subtotalAmount(BigDecimal.ZERO)
                .createdAt(Instant.now())
                .updatedAt(Instant.now())
                .build();

        redisCartStorage.saveCart(cart);
        return cart;
    }

    private Optional<Cart> loadCartFromDatabase(UUID tenantId, UUID cartId) {
        return cartJpaRepository.findByIdAndTenantId(cartId, tenantId).map(this::buildCartFromEntity);
    }

    private Cart buildCartFromEntity(CartJpaEntity entity) {
        List<CartItemJpaEntity> itemEntities = cartItemJpaRepository.findByCartId(entity.getId());
        List<UUID> productIds = itemEntities.stream().map(CartItemJpaEntity::getProductId).distinct().toList();
        Map<UUID, ProductJpaEntity> productMap = productRepository.findAllById(productIds).stream()
                .collect(Collectors.toMap(ProductJpaEntity::getId, p -> p, (a, b) -> a));

        List<CartItem> items = itemEntities.stream().map(ie -> {
            ProductJpaEntity product = productMap.get(ie.getProductId());
            String name = product != null ? product.getName() : "Item";
            BigDecimal unitPrice = product != null ? product.getBasePrice() : BigDecimal.ZERO;
            return CartItem.builder()
                    .id(ie.getId())
                    .cartId(entity.getId())
                    .productId(ie.getProductId())
                    .productName(name)
                    .unitPrice(unitPrice)
                    .quantity(ie.getQuantity())
                    .subtotalPrice(unitPrice.multiply(BigDecimal.valueOf(ie.getQuantity())))
                    .specialInstruction(ie.getSpecialInstruction())
                    .createdAt(ie.getCreatedAt())
                    .build();
        }).collect(Collectors.toList());

        List<BigDecimal> itemTotals = items.stream().map(CartItem::getSubtotalPrice).toList();
        BigDecimal subtotal = OrderCalculationUtils.calculateSubtotal(itemTotals);

        return Cart.builder()
                .id(entity.getId())
                .tenantId(entity.getTenantId())
                .storeId(entity.getStoreId())
                .userId(entity.getUserId())
                .comment(entity.getComment())
                .appliedVoucherCode(entity.getAppliedVoucherCode())
                .appliedGiftId(entity.getAppliedGiftId())
                .items(items)
                .subtotalAmount(subtotal)
                .build();
    }

    private void recalculateAndPersist(UUID tenantId, Cart cart) {
        List<BigDecimal> totals = cart.getItems().stream()
                .map(CartItem::getSubtotalPrice)
                .toList();
        cart.setSubtotalAmount(OrderCalculationUtils.calculateSubtotal(totals));
        cart.setUpdatedAt(Instant.now());

        redisCartStorage.saveCart(cart);

        // Đồng bộ JPA entity
        cartJpaRepository.findByIdAndTenantId(cart.getId(), tenantId).ifPresent(entity -> {
            entity.setComment(cart.getComment());
            entity.setAppliedVoucherCode(cart.getAppliedVoucherCode());
            entity.setAppliedGiftId(cart.getAppliedGiftId());
            cartJpaRepository.save(entity);

            cartItemJpaRepository.deleteByCartId(cart.getId());
            if (cart.getItems() != null && !cart.getItems().isEmpty()) {
                List<CartItemJpaEntity> entities = cart.getItems().stream().map(item ->
                        CartItemJpaEntity.builder()
                                .cartId(cart.getId())
                                .productId(item.getProductId())
                                .quantity(item.getQuantity())
                                .specialInstruction(item.getSpecialInstruction())
                                .build()
                ).toList();
                cartItemJpaRepository.saveAll(entities);
            }
        });
    }

    private CartResponse buildCartResponse(UUID tenantId, Cart cart) {
        String storeName = "Linn Sushi Sentrum";
        if (cart.getStoreId() != null) {
            Optional<StoreJpaEntity> store = storeRepository.findByIdAndTenantId(cart.getStoreId(), tenantId);
            if (store.isPresent()) {
                storeName = store.get().getName();
            }
        }

        List<CartItemDetailResponse> itemResponses = cart.getItems().stream().map(item ->
                CartItemDetailResponse.builder()
                        .itemId(item.getId())
                        .productId(item.getProductId())
                        .productName(item.getProductName())
                        .quantity(item.getQuantity())
                        .itemPrice(item.getUnitPrice())
                        .subtotalPrice(item.getSubtotalPrice())
                        .selectedModifierIds(item.getSelectedModifierIds())
                        .modifierNames(item.getModifierNames())
                        .specialInstructions(item.getSpecialInstruction())
                        .build()
        ).toList();

        int totalCount = cart.getItems().stream().mapToInt(CartItem::getQuantity).sum();

        return CartResponse.builder()
                .cartId(cart.getId())
                .storeId(cart.getStoreId())
                .storeName(storeName)
                .totalItemCount(totalCount)
                .items(itemResponses)
                .comment(cart.getComment())
                .appliedVoucherCode(cart.getAppliedVoucherCode())
                .appliedGiftId(cart.getAppliedGiftId())
                .subtotalAmount(cart.getSubtotalAmount())
                .currency(OrderConstants.CURRENCY_NOK)
                .build();
    }

    private boolean areModifiersEqual(List<UUID> list1, List<UUID> list2) {
        if (list1 == null && list2 == null) return true;
        if (list1 == null || list2 == null) return false;
        if (list1.size() != list2.size()) return false;
        List<UUID> s1 = new ArrayList<>(list1);
        List<UUID> s2 = new ArrayList<>(list2);
        Collections.sort(s1);
        Collections.sort(s2);
        return s1.equals(s2);
    }
}
