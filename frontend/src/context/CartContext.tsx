import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from "react";
import type { CartItemDto, ProductDto, VoucherDto } from "@/types";
import { apiClient } from "@/api/client";
import { ENDPOINTS, DEFAULT_STORE_ID, STORAGE_KEYS } from "@/constants/api.constants";
import { useAuth } from "@/context/AuthContext";

const SERVER_CART_ID_KEY = "ordera_server_cart_id";
/** Header định danh giỏ hàng (BE OrderConstants.HEADER_GUEST_CART_ID) */
const CART_ID_HEADER = "X-Cart-ID";

/** Đọc cartId hiện tại để gửi kèm X-Cart-ID: khách vãng lai giữ giỏ, hội viên vừa đăng nhập được gộp giỏ. */
const cartHeaders = (): Record<string, string> => {
  const cartId = localStorage.getItem(SERVER_CART_ID_KEY);
  return cartId ? { [CART_ID_HEADER]: cartId } : {};
};

/** BE enum `PickupMethod` */
export type PickupMethodCode = "COUNTER" | "TABLE";

export interface PreviewCheckoutResult {
  subtotalAmount: number;
  discountAmount: number;
  tipAmount: number;
  vatAmount: number;
  vatPercentage: number;
  finalTotalAmount: number;
  currency: string;
  pointsToEarn: number;
}

export interface PreviewCheckoutOptions {
  pickupMethod: PickupMethodCode;
  tipAmount: number;
  voucherCode?: string;
  rewardGiftId?: string;
}

/** BE `CartResponse` (rút gọn các field FE dùng) */
interface ServerCartResponse {
  cartId: string;
  storeId: string;
  comment?: string;
  items: Array<{
    itemId: string;
    productId: string;
    productName: string;
    quantity: number;
    itemPrice: number;
    modifierNames?: string[];
    specialInstructions?: string;
  }>;
}

interface CartContextType {
  items: CartItemDto[];
  serverCartId: string | null;
  storeId: string;
  selectStore: (storeId: string) => void;
  comment: string;
  setComment: (note: string) => void;
  addItem: (
    product: ProductDto,
    options?: {
      selectedModifierIds?: string[];
      specialInstructions?: string;
      quantity?: number;
    }
  ) => Promise<void>;
  removeItem: (productIdOrItemId: string) => Promise<void>;
  updateQuantity: (productIdOrItemId: string, delta: number) => Promise<void>;
  clearCart: () => void;
  reloadCart: () => Promise<void>;
  totalItems: number;
  subtotal: number;
  appliedVoucher: VoucherDto | null;
  applyVoucher: (voucher: VoucherDto) => void;
  removeVoucher: () => void;
  discountAmount: number;
  finalTotal: number;
  previewCheckout: (options: PreviewCheckoutOptions) => Promise<PreviewCheckoutResult>;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

/** Store khách đã xác nhận ở Figma 01.05, fallback store mặc định của tenant. */
export const getSelectedStoreId = (): string =>
  localStorage.getItem(STORAGE_KEYS.CURRENT_STORE_ID) || DEFAULT_STORE_ID;

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated } = useAuth();

  const [items, setItems] = useState<CartItemDto[]>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.CART);
    return saved ? JSON.parse(saved) : [];
  });

  const [serverCartId, setServerCartId] = useState<string | null>(() => {
    return localStorage.getItem(SERVER_CART_ID_KEY);
  });

  const [storeId, setStoreId] = useState<string>(getSelectedStoreId);
  const [comment, setCommentState] = useState<string>("");
  const [appliedVoucher, setAppliedVoucher] = useState<VoucherDto | null>(null);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.CART, JSON.stringify(items));
  }, [items]);

  useEffect(() => {
    if (serverCartId) {
      localStorage.setItem(SERVER_CART_ID_KEY, serverCartId);
    } else {
      localStorage.removeItem(SERVER_CART_ID_KEY);
    }
  }, [serverCartId]);

  /** Đồng bộ state từ CartResponse của BE (nguồn chuẩn cho cả khách vãng lai và hội viên). */
  const applyServerCart = useCallback((cart: ServerCartResponse) => {
    // Ghi ngay để request kế tiếp gửi đúng X-Cart-ID (không đợi effect)
    localStorage.setItem(SERVER_CART_ID_KEY, cart.cartId);
    setServerCartId(cart.cartId);
    setStoreId(cart.storeId || getSelectedStoreId());
    setCommentState(cart.comment ?? "");
    setItems((prev) =>
      (cart.items || []).map((it) => ({
        itemId: it.itemId,
        productId: it.productId,
        productName: it.productName,
        price: Number(it.itemPrice ?? 0),
        quantity: it.quantity,
        image: prev.find((p) => p.productId === it.productId)?.image,
        selectedOptions: it.modifierNames,
        note: it.specialInstructions,
      }))
    );
  }, []);

  const reloadCart = useCallback(async () => {
    // Khách chưa có giỏ trên server thì không tạo giỏ rỗng vô ích
    if (!isAuthenticated && !localStorage.getItem(SERVER_CART_ID_KEY)) return;
    const res = await apiClient.get<ServerCartResponse>(
      `${ENDPOINTS.CART.GET_MY_CART}?storeId=${getSelectedStoreId()}`,
      { headers: cartHeaders() }
    );
    if (res.success && res.data?.cartId) {
      applyServerCart(res.data);
    }
  }, [isAuthenticated, applyServerCart]);

  // Đổi trạng thái đăng nhập:
  // - Đăng nhập: GET /cart kèm X-Cart-ID của giỏ khách -> BE nhận/gộp giỏ khách vào giỏ hội viên.
  // - Đăng xuất: giỏ hội viên vẫn lưu trên server, máy này quay về giỏ khách trống.
  const wasAuthenticatedRef = useRef(isAuthenticated);
  useEffect(() => {
    const wasAuthenticated = wasAuthenticatedRef.current;
    wasAuthenticatedRef.current = isAuthenticated;
    if (wasAuthenticated && !isAuthenticated) {
      localStorage.removeItem(SERVER_CART_ID_KEY);
      setServerCartId(null);
      setItems([]);
      setCommentState("");
      setAppliedVoucher(null);
      return;
    }
    reloadCart().catch((err) => console.error("[Cart] Không tải được giỏ hàng từ server:", err));
  }, [isAuthenticated, reloadCart]);

  /** Figma 01.05 [Yes, that's the one]: lưu store_id để mọi lệnh giỏ hàng dùng đúng chi nhánh. */
  const selectStore = useCallback((id: string) => {
    localStorage.setItem(STORAGE_KEYS.CURRENT_STORE_ID, id);
    setStoreId(id);
  }, []);

  const resyncAfterFailure =(action: string, err: unknown) => {
    console.error(`[Cart] ${action} thất bại:`, err);
    reloadCart().catch(() => undefined);
  };

  const setComment = async (note: string) => {
    setCommentState(note);
    try {
      await apiClient.put(ENDPOINTS.CART.UPDATE_COMMENT, { comment: note }, { headers: cartHeaders() });
    } catch (err) {
      console.error("[Cart] Cập nhật ghi chú thất bại:", err);
    }
  };

  // Add Item
  const addItem = async (
    product: ProductDto,
    options?: {
      selectedModifierIds?: string[];
      specialInstructions?: string;
      quantity?: number;
    }
  ) => {
    const qtyToAdd = options?.quantity ?? 1;

    // 1. Optimistic local update
    setItems((prev) => {
      const existing = prev.find((i) => i.productId === product.id);
      if (existing) {
        return prev.map((i) =>
          i.productId === product.id ? { ...i, quantity: i.quantity + qtyToAdd } : i
        );
      }
      return [
        ...prev,
        {
          productId: product.id,
          productName: product.name,
          price: product.price,
          quantity: qtyToAdd,
          image: product.image,
          selectedOptions: options?.selectedModifierIds,
          note: options?.specialInstructions,
        },
      ];
    });

    // 2. Server sync (BE AddCartItemRequest)
    try {
      const res = await apiClient.post<ServerCartResponse>(
        ENDPOINTS.CART.ADD_ITEM,
        {
          storeId: getSelectedStoreId(),
          productId: product.id,
          quantity: qtyToAdd,
          selectedModifierIds: options?.selectedModifierIds || [],
          specialInstructions: options?.specialInstructions || "",
        },
        { headers: cartHeaders() }
      );
      if (res.success && res.data?.cartId) {
        applyServerCart(res.data);
      }
    } catch (err) {
      resyncAfterFailure("Thêm món", err);
    }
  };

  const findItem = (productIdOrItemId: string) =>
    items.find((i) => i.itemId === productIdOrItemId || i.productId === productIdOrItemId);

  // Update Quantity — PATCH/DELETE /cart/items/{itemId}
  const updateQuantity = async (productIdOrItemId: string, delta: number) => {
    const target = findItem(productIdOrItemId);
    if (!target) return;
    const newQuantity = target.quantity + delta;

    // 1. Local update
    setItems((prev) =>
      prev
        .map((i) => (i === target ? { ...i, quantity: newQuantity } : i))
        .filter((i) => i.quantity > 0)
    );

    // 2. Server update (PATCH/DELETE theo itemId của BE)
    if (!target.itemId) return;
    try {
      const res =
        newQuantity > 0
          ? await apiClient.patch<ServerCartResponse>(
              ENDPOINTS.CART.UPDATE_ITEM(target.itemId),
              { quantity: newQuantity },
              { headers: cartHeaders() }
            )
          : await apiClient.delete<ServerCartResponse>(ENDPOINTS.CART.DELETE_ITEM(target.itemId), {
              headers: cartHeaders(),
            });
      if (res.success && res.data?.cartId) {
        applyServerCart(res.data);
      }
    } catch (err) {
      resyncAfterFailure("Cập nhật số lượng", err);
    }
  };

  // Remove Item
  const removeItem = async (productIdOrItemId: string) => {
    const target = findItem(productIdOrItemId);
    if (!target) return;
    await updateQuantity(productIdOrItemId, -target.quantity);
  };

  const clearCart = () => {
    localStorage.removeItem(SERVER_CART_ID_KEY);
    setItems([]);
    setServerCartId(null);
    setAppliedVoucher(null);
    setCommentState("");
  };

  const applyVoucher = (voucher: VoucherDto) => {
    setAppliedVoucher(voucher);
  };

  const removeVoucher = () => {
    setAppliedVoucher(null);
  };

  const totalItems = items.reduce((sum, i) => sum + i.quantity, 0);
  const subtotal = items.reduce((sum, i) => sum + i.price * i.quantity, 0);

  let discountAmount = 0;
  if (appliedVoucher) {
    if (subtotal >= appliedVoucher.minOrderValue) {
      discountAmount = appliedVoucher.discountValue;
    }
  }

  const finalTotal = Math.max(0, subtotal - discountAmount);

  // POST /orders/checkout/preview — BE là nguồn tính tiền duy nhất (VAT, voucher, điểm)
  const previewCheckout = useCallback(
    async (options: PreviewCheckoutOptions): Promise<PreviewCheckoutResult> => {
      if (!serverCartId) {
        throw new Error("Giỏ hàng chưa được đồng bộ với máy chủ. Vui lòng thêm món lại.");
      }

      const res = await apiClient.post<any>(ENDPOINTS.ORDERS.CHECKOUT_PREVIEW, {
        cartId: serverCartId,
        pickupMethod: options.pickupMethod,
        tipAmount: options.tipAmount,
        voucherCode: options.voucherCode,
        rewardGiftId: options.rewardGiftId,
      });

      if (!res.success || !res.data) {
        throw new Error(res.message || "Không tính được bảng giá checkout");
      }

      const d = res.data;
      return {
        subtotalAmount: Number(d.subtotalAmount ?? 0),
        discountAmount: Number(d.discountAmount ?? 0),
        tipAmount: Number(d.tipAmount ?? 0),
        vatAmount: Number(d.vatAmount ?? 0),
        vatPercentage: Number(d.vatPercentage ?? 0),
        finalTotalAmount: Number(d.finalTotalAmount ?? 0),
        currency: d.currency || "NOK",
        pointsToEarn: Number(d.pointsToEarn ?? 0),
      };
    },
    [serverCartId]
  );

  return (
    <CartContext.Provider
      value={{
        items,
        serverCartId,
        storeId,
        selectStore,
        comment,
        setComment,
        addItem,
        removeItem,
        updateQuantity,
        clearCart,
        reloadCart,
        totalItems,
        subtotal,
        appliedVoucher,
        applyVoucher,
        removeVoucher,
        discountAmount,
        finalTotal,
        previewCheckout,
      }}
    >
      {children}
    </CartContext.Provider>
  );
};

export const useCart = () => {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error("useCart must be used within CartProvider");
  }
  return context;
};
