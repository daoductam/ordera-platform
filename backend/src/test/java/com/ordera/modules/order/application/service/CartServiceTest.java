package com.ordera.modules.order.application.service;

import com.ordera.common.exception.BusinessException;
import com.ordera.modules.catalog.infrastructure.persistence.entity.ProductJpaEntity;
import com.ordera.modules.catalog.infrastructure.persistence.repository.ProductModifierRepository;
import com.ordera.modules.catalog.infrastructure.persistence.repository.ProductRepository;
import com.ordera.modules.order.domain.exception.OrderErrorCode;
import com.ordera.modules.order.domain.model.Cart;
import com.ordera.modules.order.domain.model.CartItem;
import com.ordera.modules.order.infrastructure.adapter.RedisCartStorageAdapter;
import com.ordera.modules.order.infrastructure.mapper.OrderDtoMapper;
import com.ordera.modules.order.infrastructure.persistence.entity.CartJpaEntity;
import com.ordera.modules.tenant.infrastructure.persistence.entity.StoreJpaEntity;
import com.ordera.modules.order.infrastructure.persistence.repository.CartItemJpaRepository;
import com.ordera.modules.order.infrastructure.persistence.repository.CartJpaRepository;
import com.ordera.modules.order.presentation.dto.request.AddCartItemRequest;
import com.ordera.modules.order.presentation.dto.response.CartResponse;
import com.ordera.modules.tenant.infrastructure.persistence.repository.StoreRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
@DisplayName("CartService Unit Tests")
class CartServiceTest {

    @Mock
    private RedisCartStorageAdapter redisCartStorage;
    @Mock
    private CartJpaRepository cartJpaRepository;
    @Mock
    private CartItemJpaRepository cartItemJpaRepository;
    @Mock
    private ProductRepository productRepository;
    @Mock
    private ProductModifierRepository productModifierRepository;
    @Mock
    private StoreRepository storeRepository;
    @Mock
    private OrderDtoMapper orderDtoMapper;

    @InjectMocks
    private CartService cartService;

    private UUID tenantId;
    private UUID userId;
    private UUID productId;
    private ProductJpaEntity product;

    @BeforeEach
    void setUp() {
        tenantId = UUID.randomUUID();
        userId = UUID.randomUUID();
        productId = UUID.randomUUID();

        product = ProductJpaEntity.builder()
                .name("Aurora Roll")
                .basePrice(new BigDecimal("89.00"))
                .available(true)
                .build();
        product.setId(productId);
        product.setTenantId(tenantId);
    }

    @Test
    @DisplayName("should_add_item_to_cart_successfully")
    void should_add_item_to_cart_successfully() {
        // Arrange
        AddCartItemRequest request = AddCartItemRequest.builder()
                .productId(productId)
                .quantity(2)
                .build();

        Cart cart = Cart.builder()
                .id(UUID.randomUUID())
                .tenantId(tenantId)
                .userId(userId)
                .items(new ArrayList<>())
                .subtotalAmount(BigDecimal.ZERO)
                .build();

        when(productRepository.findByIdAndTenantId(productId, tenantId)).thenReturn(Optional.of(product));
        when(redisCartStorage.getCartByUserId(tenantId, userId)).thenReturn(Optional.of(cart));
        when(cartJpaRepository.findByIdAndTenantId(any(), any())).thenReturn(Optional.empty());

        // Act
        CartResponse response = cartService.addItem(tenantId, userId, null, request);

        // Assert
        assertNotNull(response);
        assertEquals(2, response.getTotalItemCount());
        assertEquals(new BigDecimal("178.00"), response.getSubtotalAmount());
        verify(redisCartStorage, atLeastOnce()).saveCart(any());
    }

    @Test
    @DisplayName("should_throw_exception_when_product_not_found")
    void should_throw_exception_when_product_not_found() {
        // Arrange
        AddCartItemRequest request = AddCartItemRequest.builder()
                .productId(productId)
                .quantity(1)
                .build();

        when(productRepository.findByIdAndTenantId(productId, tenantId)).thenReturn(Optional.empty());

        // Act & Assert
        BusinessException ex = assertThrows(BusinessException.class,
                () -> cartService.addItem(tenantId, userId, null, request));
        assertEquals(OrderErrorCode.PRODUCT_NOT_FOUND, ex.getErrorCode());
    }

    @Test
    @DisplayName("should_throw_exception_when_comment_exceeds_max_length")
    void should_throw_exception_when_comment_exceeds_max_length() {
        // Arrange: 201 characters comment
        String longComment = "a".repeat(201);

        // Act & Assert
        BusinessException ex = assertThrows(BusinessException.class,
                () -> cartService.updateComment(tenantId, userId, null, longComment));
        assertEquals(OrderErrorCode.COMMENT_TOO_LONG, ex.getErrorCode());
    }

    @Test
    @DisplayName("should_update_item_quantity_and_delete_when_zero")
    void should_update_item_quantity_and_delete_when_zero() {
        // Arrange
        UUID itemId = UUID.randomUUID();
        CartItem item = CartItem.builder()
                .id(itemId)
                .productId(productId)
                .productName("Aurora")
                .unitPrice(new BigDecimal("89.00"))
                .quantity(2)
                .subtotalPrice(new BigDecimal("178.00"))
                .build();

        Cart cart = Cart.builder()
                .id(UUID.randomUUID())
                .tenantId(tenantId)
                .userId(userId)
                .items(new ArrayList<>(java.util.List.of(item)))
                .subtotalAmount(new BigDecimal("178.00"))
                .build();

        when(redisCartStorage.getCartByUserId(tenantId, userId)).thenReturn(Optional.of(cart));
        when(cartJpaRepository.findByIdAndTenantId(any(), any())).thenReturn(Optional.empty());

        // Act: Delete by setting quantity to 0
        CartResponse response = cartService.updateItemQuantity(tenantId, userId, null, itemId, 0);

        // Assert
        assertEquals(0, response.getTotalItemCount());
        assertEquals(new BigDecimal("0.00"), response.getSubtotalAmount());
    }

    @Test
    @DisplayName("should_merge_guest_cart_into_member_cart_when_member_logs_in")
    void should_merge_guest_cart_into_member_cart_when_member_logs_in() {
        // Arrange: khách đã thêm 1 Aurora, giỏ hội viên đang có 2 Aurora
        UUID guestCartId = UUID.randomUUID();
        CartItem guestItem = CartItem.builder()
                .id(UUID.randomUUID()).productId(productId).productName("Aurora")
                .unitPrice(new BigDecimal("89.00")).quantity(1).subtotalPrice(new BigDecimal("89.00"))
                .build();
        Cart guestCart = Cart.builder()
                .id(guestCartId).tenantId(tenantId).userId(null)
                .items(new ArrayList<>(java.util.List.of(guestItem))).subtotalAmount(new BigDecimal("89.00"))
                .build();
        CartItem memberItem = CartItem.builder()
                .id(UUID.randomUUID()).productId(productId).productName("Aurora")
                .unitPrice(new BigDecimal("89.00")).quantity(2).subtotalPrice(new BigDecimal("178.00"))
                .build();
        Cart memberCart = Cart.builder()
                .id(UUID.randomUUID()).tenantId(tenantId).userId(userId)
                .items(new ArrayList<>(java.util.List.of(memberItem))).subtotalAmount(new BigDecimal("178.00"))
                .build();

        when(redisCartStorage.getCartById(tenantId, guestCartId)).thenReturn(Optional.of(guestCart));
        when(redisCartStorage.getCartByUserId(tenantId, userId)).thenReturn(Optional.of(memberCart));
        when(cartJpaRepository.findByIdAndTenantId(any(), any())).thenReturn(Optional.empty());

        // Act
        CartResponse response = cartService.getMyCart(tenantId, userId, guestCartId, null);

        // Assert: gộp thành 3 Aurora trong giỏ hội viên, giỏ khách bị xoá
        assertEquals(memberCart.getId(), response.getCartId());
        assertEquals(3, response.getTotalItemCount());
        assertEquals(0, new BigDecimal("267.00").compareTo(response.getSubtotalAmount()));
        verify(redisCartStorage).deleteCart(tenantId, guestCartId, null);
    }

    @Test
    @DisplayName("should_ignore_cart_id_header_when_cart_belongs_to_another_member")
    void should_ignore_cart_id_header_when_cart_belongs_to_another_member() {
        // Arrange: X-Cart-ID trỏ tới giỏ của hội viên khác -> không được dùng
        UUID otherCartId = UUID.randomUUID();
        Cart otherMemberCart = Cart.builder()
                .id(otherCartId).tenantId(tenantId).userId(UUID.randomUUID())
                .items(new ArrayList<>()).subtotalAmount(BigDecimal.ZERO)
                .build();
        StoreJpaEntity store = StoreJpaEntity.builder().name("Linn Sushi Sentrum").build();
        store.setId(UUID.randomUUID());

        when(redisCartStorage.getCartById(tenantId, otherCartId)).thenReturn(Optional.of(otherMemberCart));
        when(storeRepository.findByTenantIdAndActive(tenantId, true)).thenReturn(java.util.List.of(store));
        when(cartJpaRepository.save(any(CartJpaEntity.class))).thenAnswer(invocation -> {
            CartJpaEntity saved = invocation.getArgument(0);
            saved.setId(UUID.randomUUID());
            return saved;
        });

        // Act: khách vãng lai (userId null) gửi cartId của người khác
        CartResponse response = cartService.getMyCart(tenantId, null, otherCartId, null);

        // Assert: tạo giỏ mới, không trả về giỏ của hội viên khác
        assertNotEquals(otherCartId, response.getCartId());
        assertEquals(0, response.getTotalItemCount());
    }
}
