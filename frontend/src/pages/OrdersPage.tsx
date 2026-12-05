import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronLeft } from "lucide-react";
import type { CustomerOrder, OrderPickupMethod, OrderStatus } from "@/types/order";
import { ActiveOrdersView } from "@/components/orders/ActiveOrdersView";
import { OrderHistoryView } from "@/components/orders/OrderHistoryView";
import { EmptyOrdersView } from "@/components/orders/EmptyOrdersView";
import { OrderDetailModal } from "@/components/orders/OrderDetailModal";
import { EReceiptModal } from "@/components/orders/EReceiptModal";
import { apiService } from "@/services/apiService";
import { useAuth } from "@/context/AuthContext";
import { GuestLoginPrompt } from "@/components/auth/GuestLoginPrompt";

/** BE OrderStatus -> trạng thái hiển thị */
const ORDER_STATUS_MAP: Record<string, OrderStatus> = {
  PENDING: "preparing",
  CONFIRMED: "preparing",
  PREPARING: "preparing",
  READY: "ready",
  COMPLETED: "completed",
  CANCELLED: "cancelled",
};

/** BE PickupMethod -> nhãn hiển thị */
const PICKUP_METHOD_MAP: Record<string, OrderPickupMethod> = {
  COUNTER: "Takeaway",
  TABLE: "Dine In",
};

/** BE OrderSummaryResponse -> CustomerOrder (danh sách không kèm món; chi tiết lấy ở GET /orders/{id}) */
const mapOrderSummary = (o: any): CustomerOrder => ({
  id: o.orderId,
  orderNumber: o.orderCode || o.orderNumber,
  customerName: "",
  restaurantName: o.storeName || "",
  placedAt: o.createdAt ? new Date(o.createdAt).toLocaleString("vi-VN") : "",
  status: ORDER_STATUS_MAP[o.status] ?? "preparing",
  pickupMethod: PICKUP_METHOD_MAP[o.pickupMethod] ?? "Takeaway",
  items: [],
  subtotal: 0,
  tipAmount: 0,
  discountAmount: 0,
  totalAmount: Number(o.totalAmount ?? 0),
  earnedPoints: 0,
});

export const OrdersPage: React.FC = () => {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();

  const [activeTab, setActiveTab] = useState<"active" | "history" | "empty">("active");
  const [activeOrders, setActiveOrders] = useState<CustomerOrder[]>([]);
  const [pastOrders, setPastOrders] = useState<CustomerOrder[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedOrder, setSelectedOrder] = useState<CustomerOrder | null>(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [isReceiptModalOpen, setIsReceiptModalOpen] = useState(false);

  useEffect(() => {
    if (!isAuthenticated) {
      setActiveOrders([]);
      setPastOrders([]);
      setActiveTab("empty");
      return;
    }

    let isMounted = true;
    const fetchOrders = async () => {
      try {
        // Figma 06.02 / 06.03: BE chia tab theo nhóm trạng thái, gọi riêng từng tab
        const [activeRes, pastRes] = await Promise.all([
          apiService.getMyOrders("ACTIVE"),
          apiService.getMyOrders("PAST"),
        ]);
        if (!isMounted) return;

        const active = (activeRes.data?.content ?? []).map(mapOrderSummary);
        const past = (pastRes.data?.content ?? []).map(mapOrderSummary);
        setActiveOrders(active);
        setPastOrders(past);
        setLoadError(null);
        if (active.length === 0 && past.length === 0) {
          setActiveTab("empty");
        } else if (active.length === 0) {
          setActiveTab("history");
        }
      } catch (err) {
        if (!isMounted) return;
        setLoadError(err instanceof Error ? err.message : "Không tải được danh sách đơn hàng");
      }
    };

    fetchOrders();
    return () => {
      isMounted = false;
    };
  }, [isAuthenticated]);


  const handleOpenDetails = (order: CustomerOrder) => {
    setSelectedOrder(order);
    setIsDetailModalOpen(true);
  };

  const handleReorder = (_order: CustomerOrder) => {
    // Navigates to checkout / cart with order items
    navigate("/cart");
  };

  const handleGetReceipt = (order: CustomerOrder) => {
    setSelectedOrder(order);
    setIsDetailModalOpen(false);
    setIsReceiptModalOpen(true);
  };

  return (
    <div className="bg-slate-900 min-h-screen flex flex-col items-center">
      <div className="w-full max-w-md bg-white min-h-screen relative shadow-2xl pb-24">
        {/* Header */}
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md px-4 py-3 flex items-center justify-between border-b border-slate-100 shadow-2xs">
          <button
            onClick={() => navigate("/account")}
            className="flex items-center gap-1.5 text-slate-900 hover:text-slate-700 active:scale-95 transition-all"
          >
            <ChevronLeft className="w-5 h-5 stroke-[2.5]" />
            <span className="font-black text-sm tracking-tight">Order History</span>
          </button>
        </header>

        <div className="p-4">
          {loadError && (
            <p role="alert" className="mb-3 text-xs font-bold text-red-500">
              {loadError}
            </p>
          )}

          {/* Khách vãng lai: lịch sử đơn gắn với tài khoản hội viên */}
          {!isAuthenticated && (
            <GuestLoginPrompt
              title="Đăng nhập để xem đơn hàng"
              description="Đơn hàng đặt khi đã đăng nhập sẽ được lưu lại để theo dõi, xem chi tiết và đặt lại."
            />
          )}

          {/* TAB 1: ĐƠN ĐANG HOẠT ĐỘNG (Figma 06.02) */}
          {isAuthenticated && activeTab === "active" && (
            <ActiveOrdersView
              orders={activeOrders}
              onOpenDetails={handleOpenDetails}
              onReorder={handleReorder}
              onSwitchToHistory={() => setActiveTab("history")}
            />
          )}

          {/* TAB 2: LỊCH SỬ ĐƠN HÀNG (Figma 06.03) */}
          {isAuthenticated && activeTab === "history" && (
            <OrderHistoryView
              orders={pastOrders}
              onOpenDetails={handleOpenDetails}
              onReorder={handleReorder}
              onSwitchToActive={() => setActiveTab("active")}
            />
          )}

          {/* TAB 3: TRẠNG THÁI TRỐNG (Figma 06.04) */}
          {isAuthenticated && activeTab === "empty" && (
            <EmptyOrdersView
              onGoToShop={() => navigate("/")}
              onViewHistory={() => setActiveTab("history")}
            />
          )}
        </div>

        {/* MODAL CHI TIẾT ĐƠN HÀNG (Figma 06.05) */}
        <OrderDetailModal
          isOpen={isDetailModalOpen}
          order={selectedOrder}
          onClose={() => setIsDetailModalOpen(false)}
          onGetReceipt={handleGetReceipt}
          onReorder={handleReorder}
        />

        {/* MODAL GỬI BIÊN NHẬN ĐIỆN TỬ E-RECEIPT (Figma 06.08 - 06.10) */}
        <EReceiptModal
          isOpen={isReceiptModalOpen}
          order={selectedOrder}
          onClose={() => setIsReceiptModalOpen(false)}
        />
      </div>
    </div>
  );
};

