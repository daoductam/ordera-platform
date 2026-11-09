import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import type { CartItemDto, ProductDto, VoucherDto } from "@/types";
import { apiClient } from "@/api/client";
import { ENDPOINTS, DEFAULT_STORE_ID } from "@/constants/api.constants";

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

interface CartContextType {
  items: CartItemDto[];
  serverCartId: string | null;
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
  totalItems: number;
  subtotal: number;
  appliedVoucher: VoucherDto | null;
  applyVoucher: (voucher: VoucherDto) => void;
  removeVoucher: () => void;
  discountAmount: number;
  finalTotal: number;
  previewCheckout: (
    fulfillmentType?: string,
    tipAmount?: number
  ) => Promise<PreviewCheckoutResult>;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [items, setItems] = useState<CartItemDto[]>(() => {
    const saved = localStorage.getItem("ordera_cart");
    return saved ? JSON.parse(saved) : [];
  });

  const [serverCartId, setServerCartId] = useState<string | null>(() => {
    return localStorage.getItem("ordera_server_cart_id");
  });

  const [comment, setCommentState] = useState<string>("");
  const [appliedVoucher, setAppliedVoucher] = useState<VoucherDto | null>(null);

  useEffect(() => {
    localStorage.setItem("ordera_cart", JSON.stringify(items));
  }, [items]);

  useEffect(() => {
    if (serverCartId) {
      localStorage.setItem("ordera_server_cart_id", serverCartId);
    } else {
      localStorage.removeItem("ordera_server_cart_id");
    }
  }, [serverCartId]);

  // Initial cart load from server if logged in
  useEffect(() => {
    const fetchServerCart = async () => {
      try {
        const res = await apiClient.get<any>(
          `${ENDPOINTS.CART.GET_MY_CART}?storeId=${DEFAULT_STORE_ID}`,
          {
            timeoutMs: 3000,
          }
        );
        if (res.success && res.data?.cartId) {
          setServerCartId(res.data.cartId);
          if (res.data.comment) {
            setCommentState(res.data.comment);
          }
        }
      } catch {
        // Silent fallback for guest / offline mode
      }
    };
    fetchServerCart();
  }, []);

  const setComment = async (note: string) => {
    setCommentState(note);
    try {
      await apiClient.put(ENDPOINTS.CART.UPDATE_COMMENT, { comment: note });
    } catch {
      // Local state is preserved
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

    // 2. Async API Sync
    try {
      const payload = {
        storeId: DEFAULT_STORE_ID,
        productId: product.id,
        quantity: qtyToAdd,
        selectedModifierIds: options?.selectedModifierIds || [],
        specialInstructions: options?.specialInstructions || "",
      };
      const res = await apiClient.post<any>(ENDPOINTS.CART.ADD_ITEM, payload);
      if (res.success && res.data?.cartId) {
        setServerCartId(res.data.cartId);
      }
    } catch (err: any) {
      console.warn("[Cart] Server add item warning, maintained in local state:", err.message);
    }
  };

  // Remove Item
  const removeItem = async (productIdOrItemId: string) => {
    // 1. Local update
    setItems((prev) => prev.filter((i) => i.productId !== productIdOrItemId));

    // 2. Server delete
    try {
      await apiClient.delete(ENDPOINTS.CART.DELETE_ITEM(productIdOrItemId));
    } catch (err: any) {
      console.warn("[Cart] Server remove item warning:", err.message);
    }
  };

  // Update Quantity
  const updateQuantity = async (productIdOrItemId: string, delta: number) => {
    let newQuantity = 0;

    // 1. Local update
    setItems((prev) =>
      prev
        .map((i) => {
          if (i.productId === productIdOrItemId) {
            const nextQ = i.quantity + delta;
            newQuantity = nextQ;
            return nextQ > 0 ? { ...i, quantity: nextQ } : null;
          }
          return i;
        })
        .filter(Boolean) as CartItemDto[]
    );

    // 2. Server update
    if (newQuantity > 0) {
      try {
        await apiClient.patch(ENDPOINTS.CART.UPDATE_ITEM(productIdOrItemId), {
          quantity: newQuantity,
        });
      } catch (err: any) {
        console.warn("[Cart] Server update quantity warning:", err.message);
      }
    } else {
      try {
        await apiClient.delete(ENDPOINTS.CART.DELETE_ITEM(productIdOrItemId));
      } catch (err: any) {
        console.warn("[Cart] Server delete item warning:", err.message);
      }
    }
  };

  const clearCart = () => {
    setItems([]);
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

  // 3. Preview Checkout calculation
  const previewCheckout = useCallback(
    async (
      fulfillmentType = "TAKEAWAY",
      tipAmount = 0
    ): Promise<PreviewCheckoutResult> => {
      // Try backend preview first
      if (serverCartId) {
        try {
          const res = await apiClient.post<any>(ENDPOINTS.ORDERS.CHECKOUT_PREVIEW, {
            cartId: serverCartId,
            voucherCode: appliedVoucher?.code,
            tipAmount,
            pickupMethod: fulfillmentType,
          });

          if (res.success && res.data) {
            const d = res.data;
            return {
              subtotalAmount: Number(d.subtotalAmount ?? subtotal),
              discountAmount: Number(d.discountAmount ?? discountAmount),
              tipAmount: Number(d.tipAmount ?? tipAmount),
              vatAmount: Number(d.vatAmount ?? 0),
              vatPercentage: Number(d.vatPercentage ?? 15.0),
              finalTotalAmount: Number(d.finalTotalAmount ?? finalTotal + tipAmount),
              currency: d.currency || "NOK",
              pointsToEarn: Number(d.pointsToEarn ?? Math.round((finalTotal + tipAmount) * 0.1)),
            };
          }
        } catch (err: any) {
          console.warn("[Cart] Backend preview failed, using local calculation:", err.message);
        }
      }

      // Local calculation fallback
      const vatPercentage = 15.0;
      const vatAmount = Math.round((finalTotal * vatPercentage) / (100 + vatPercentage));
      const calculatedFinalTotal = Math.max(0, finalTotal + tipAmount);
      const pointsToEarn = Math.round(calculatedFinalTotal * 0.1);

      return {
        subtotalAmount: subtotal,
        discountAmount,
        tipAmount,
        vatAmount,
        vatPercentage,
        finalTotalAmount: calculatedFinalTotal,
        currency: "NOK",
        pointsToEarn,
      };
    },
    [serverCartId, appliedVoucher, subtotal, discountAmount, finalTotal]
  );

  return (
    <CartContext.Provider
      value={{
        items,
        serverCartId,
        comment,
        setComment,
        addItem,
        removeItem,
        updateQuantity,
        clearCart,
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
