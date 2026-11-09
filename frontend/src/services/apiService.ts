import type {
  ApiResponse,
  ApiPaginatedResponse,
  MemberProfileDto,
  TierLevelDto,
  PointsLedgerEntryDto,
  StoreDto,
  ProductDto,
  VoucherDto,
  NotificationDto,
  CheckoutRequestDto,
  OrderResultDto,
} from "@/types";
import {
  MOCK_CURRENT_USER,
  MOCK_TIERS,
  MOCK_LEDGER_ENTRIES,
  MOCK_STORES,
  MOCK_PRODUCTS,
  MOCK_MY_VOUCHERS,
  MOCK_REWARD_CATALOG,
  MOCK_NOTIFICATIONS,
} from "@/mock/mockData";
import { apiClient } from "@/api/client";
import { ENDPOINTS, DEFAULT_STORE_ID } from "@/constants/api.constants";

export const apiService = {
  // 1. Hồ sơ thành viên & Hạng thẻ
  async getProfile(): Promise<ApiResponse<MemberProfileDto>> {
    try {
      const res = await apiClient.get<any>(ENDPOINTS.LOYALTY.ME);
      if (res.success && res.data) {
        const d = res.data;
        const mappedProfile: MemberProfileDto = {
          id: d.id || d.userId || "u1",
          userId: d.userId || d.id || "u1",
          fullName: d.fullName || "David Nguyen",
          phone: d.phone || d.phoneNumber || "+47 91285249",
          email: d.email || "david.nguyen@ordera.no",
          currentPoints: d.currentPoints ?? 120,
          lifetimePoints: d.lifetimePoints ?? 300,
          tier: {
            code: (d.tierName?.toUpperCase() as any) || "SILVER",
            name: d.tierName || "Silver",
            minPoints: d.minPoints ?? 200,
            maxPoints: d.maxPoints ?? 799,
            earnRate: d.earnRate ?? 10,
            colorHex: d.colorHex || "#94A3B8",
            gradient: d.gradient || "from-slate-400 to-slate-600",
            perks: d.perks || ["Tích 10% giá trị đơn hàng", "Đổi quà tumbler"],
          },
        };
        return {
          success: true,
          data: mappedProfile,
          message: res.message || "Lấy thông tin thành viên thành công",
          timestamp: res.timestamp || new Date().toISOString(),
        };
      }
    } catch (err: any) {
      console.warn("[apiService] getProfile fallback to mock:", err.message);
    }

    return {
      success: true,
      data: MOCK_CURRENT_USER,
      message: "Lấy thông tin thành viên thành công (offline)",
      timestamp: new Date().toISOString(),
    };
  },

  async getTiers(): Promise<ApiResponse<TierLevelDto[]>> {
    try {
      const res = await apiClient.get<any[]>(ENDPOINTS.LOYALTY.TIERS, { skipAuth: true });
      if (res.success && Array.isArray(res.data) && res.data.length > 0) {
        const mappedTiers: TierLevelDto[] = res.data.map((t) => ({
          code: (t.tierName?.toUpperCase() as any) || t.code || "NEW",
          name: t.tierName || t.name,
          minPoints: t.minPointsThreshold ?? t.minPoints ?? 0,
          maxPoints: t.maxPointsThreshold ?? t.maxPoints ?? 199,
          earnRate: t.earnPercentageRate ?? t.earnRate ?? 5,
          colorHex: t.themeColorHex || t.colorHex || "#1EB759",
          gradient: t.badgeAssetUrl || "from-slate-400 to-slate-600",
          perks: t.benefitsSummary ? [t.benefitsSummary] : ["Tích điểm đổi quà"],
        }));
        return {
          success: true,
          data: mappedTiers,
          message: res.message || "Lấy danh sách 6 hạng thẻ thành công",
          timestamp: res.timestamp || new Date().toISOString(),
        };
      }
    } catch (err: any) {
      console.warn("[apiService] getTiers fallback to mock:", err.message);
    }

    return {
      success: true,
      data: MOCK_TIERS,
      message: "Lấy danh sách 6 hạng thẻ thành công (offline)",
      timestamp: new Date().toISOString(),
    };
  },

  async getPointsLedger(): Promise<ApiPaginatedResponse<PointsLedgerEntryDto>> {
    try {
      const res = await apiClient.get<any>(ENDPOINTS.LOYALTY.POINTS_HISTORY);
      if (res.success && res.data) {
        const content = res.data.content || res.data;
        if (Array.isArray(content)) {
          const mappedEntries: PointsLedgerEntryDto[] = content.map((entry) => ({
            id: entry.id,
            transactionType: entry.transactionType || "EARN",
            pointsDelta: entry.pointsDelta,
            balanceAfter: entry.balanceAfter,
            referenceId: entry.referenceId,
            note: entry.reason || entry.note || "Giao dịch tích lũy",
            createdAt: entry.createdAt,
          }));
          return {
            success: true,
            data: mappedEntries,
            meta: {
              page: res.data.pageNumber || 1,
              limit: res.data.pageSize || 10,
              totalItems: res.data.totalElements || mappedEntries.length,
              totalPages: res.data.totalPages || 1,
              hasNext: !res.data.isLast,
            },
            message: res.message || "Lấy lịch sử biến động điểm thành công",
            timestamp: res.timestamp || new Date().toISOString(),
          };
        }
      }
    } catch (err: any) {
      console.warn("[apiService] getPointsLedger fallback to mock:", err.message);
    }

    return {
      success: true,
      data: MOCK_LEDGER_ENTRIES,
      meta: {
        page: 1,
        limit: 10,
        totalItems: MOCK_LEDGER_ENTRIES.length,
        totalPages: 1,
        hasNext: false,
      },
      message: "Lấy lịch sử biến động điểm thành công (offline)",
      timestamp: new Date().toISOString(),
    };
  },

  // 2. Cửa hàng & Thực đơn
  async getStores(): Promise<ApiResponse<StoreDto[]>> {
    try {
      const res = await apiClient.get<any[]>(ENDPOINTS.STORES.LIST, { skipAuth: true });
      if (res.success && Array.isArray(res.data) && res.data.length > 0) {
        const mappedStores: StoreDto[] = res.data.map((s) => ({
          id: s.id,
          name: s.name,
          address: s.address,
          distanceKm: s.distanceKm ?? 0.8,
          phone: s.phoneNumber || "+4722334455",
          isOpen: s.isOpenNow ?? true,
        }));
        return {
          success: true,
          data: mappedStores,
          message: res.message || "Lấy danh sách cửa hàng thành công",
          timestamp: res.timestamp || new Date().toISOString(),
        };
      }
    } catch (err: any) {
      console.warn("[apiService] getStores fallback to mock:", err.message);
    }

    return {
      success: true,
      data: MOCK_STORES,
      message: "Lấy danh sách cửa hàng thành công (offline)",
      timestamp: new Date().toISOString(),
    };
  },

  async getProducts(storeId = DEFAULT_STORE_ID): Promise<ApiResponse<ProductDto[]>> {
    try {
      const res = await apiClient.get<any>(ENDPOINTS.CATALOG.STORE_MENU(storeId), {
        skipAuth: true,
      });
      if (res.success && res.data) {
        const categories = res.data.categories || [];
        const productsList: ProductDto[] = [];
        categories.forEach((cat: any) => {
          (cat.products || []).forEach((p: any) => {
            productsList.push({
              id: p.id,
              name: p.name,
              price: Number(p.basePrice || p.price || 0),
              originalPrice: p.originalPrice ? Number(p.originalPrice) : undefined,
              category: cat.name || "Sushi & Maki",
              description: p.description || "",
              image:
                p.imageUrl ||
                "https://images.unsplash.com/photo-1579871494447-9811cf80d66c?w=500&auto=format&fit=crop&q=80",
              isPopular: p.isPopular ?? false,
            });
          });
        });

        if (productsList.length > 0) {
          return {
            success: true,
            data: productsList,
            message: res.message || "Lấy danh sách thực đơn thành công",
            timestamp: res.timestamp || new Date().toISOString(),
          };
        }
      }
    } catch (err: any) {
      console.warn("[apiService] getProducts fallback to mock:", err.message);
    }

    return {
      success: true,
      data: MOCK_PRODUCTS,
      message: "Lấy danh sách thực đơn thành công (offline)",
      timestamp: new Date().toISOString(),
    };
  },

  async getPromotionBanners(storeId = DEFAULT_STORE_ID): Promise<ApiResponse<any[]>> {
    try {
      const res = await apiClient.get<any[]>(ENDPOINTS.CATALOG.PROMOTION_BANNERS(storeId), {
        skipAuth: true,
      });
      if (res.success && Array.isArray(res.data) && res.data.length > 0) {
        return res;
      }
    } catch (err: any) {
      console.warn("[apiService] getPromotionBanners fallback to mock:", err.message);
    }

    return {
      success: true,
      data: [
        {
          id: "banner-1",
          title: "Thứ Tư Vàng",
          subtitle: "Nhân đôi điểm (x2) mọi đơn hàng hôm nay!",
          description: "Áp dụng cho toàn bộ thành viên từ New đến Ruby VIP.",
          badgeText: "Thứ Tư Vàng",
        },
      ],
      message: "Lấy danh sách banners thành công",
      timestamp: new Date().toISOString(),
    };
  },

  // 3. Ưu đãi & Đổi thưởng
  async getMyVouchers(): Promise<ApiResponse<VoucherDto[]>> {
    try {
      const res = await apiClient.get<any>(ENDPOINTS.REWARDS.MY_WALLET);
      if (res.success && res.data) {
        const vouchers = res.data.vouchers || [];
        if (Array.isArray(vouchers) && vouchers.length > 0) {
          const mappedVouchers: VoucherDto[] = vouchers.map((v: any) => ({
            id: v.id,
            code: v.code,
            title: v.title,
            description: v.description,
            discountType: v.discountType === "PERCENTAGE" ? "PERCENT" : "FIXED_AMOUNT",
            discountValue: Number(v.discountValue),
            pointsCost: Number(v.pointsCost || 0),
            minOrderValue: Number(v.minOrderValue || 0),
            validFrom: v.validFrom || new Date().toISOString(),
            validTo: v.validTo || "2026-12-31T23:59:59Z",
            status: v.status || "ACTIVE",
          }));
          return {
            success: true,
            data: mappedVouchers,
            message: res.message || "Lấy kho voucher thành công",
            timestamp: res.timestamp || new Date().toISOString(),
          };
        }
      }
    } catch (err: any) {
      console.warn("[apiService] getMyVouchers fallback to mock:", err.message);
    }

    return {
      success: true,
      data: MOCK_MY_VOUCHERS,
      message: "Lấy kho voucher thành công (offline)",
      timestamp: new Date().toISOString(),
    };
  },

  async getRewardCatalog(): Promise<ApiResponse<VoucherDto[]>> {
    try {
      const res = await apiClient.get<any>(ENDPOINTS.REWARDS.CATALOG, { skipAuth: true });
      if (res.success && res.data) {
        const vouchers = res.data.vouchers || [];
        if (Array.isArray(vouchers) && vouchers.length > 0) {
          const mappedCatalog: VoucherDto[] = vouchers.map((v: any) => ({
            id: v.id,
            code: v.code || `REWARD-${v.id.substring(0, 4)}`,
            title: v.title,
            description: v.description,
            discountType: v.discountType === "PERCENTAGE" ? "PERCENT" : "FIXED_AMOUNT",
            discountValue: Number(v.discountValue),
            pointsCost: Number(v.pointsCost || 100),
            minOrderValue: Number(v.minOrderValue || 0),
            validFrom: v.validFrom || new Date().toISOString(),
            validTo: v.validTo || "2026-12-31T23:59:59Z",
            status: "ACTIVE",
          }));
          return {
            success: true,
            data: mappedCatalog,
            message: res.message || "Lấy danh mục quà đổi điểm thành công",
            timestamp: res.timestamp || new Date().toISOString(),
          };
        }
      }
    } catch (err: any) {
      console.warn("[apiService] getRewardCatalog fallback to mock:", err.message);
    }

    return {
      success: true,
      data: MOCK_REWARD_CATALOG,
      message: "Lấy danh mục quà đổi điểm thành công (offline)",
      timestamp: new Date().toISOString(),
    };
  },

  async redeemReward(voucherId: string): Promise<ApiResponse<VoucherDto>> {
    try {
      const res = await apiClient.post<any>(ENDPOINTS.REWARDS.REDEEM_VOUCHER(voucherId));
      if (res.success && res.data) {
        const v = res.data.voucher || res.data;
        const newVoucher: VoucherDto = {
          id: v.id || `v_${Date.now()}`,
          code: v.code || `CODE-${Date.now()}`,
          title: v.title || "Voucher ưu đãi",
          discountType: v.discountType === "PERCENTAGE" ? "PERCENT" : "FIXED_AMOUNT",
          discountValue: Number(v.discountValue || 50),
          pointsCost: Number(v.pointsCost || 100),
          minOrderValue: Number(v.minOrderValue || 0),
          validFrom: v.validFrom || new Date().toISOString(),
          validTo: v.validTo || "2026-12-31T23:59:59Z",
          status: "ACTIVE",
        };
        return {
          success: true,
          data: newVoucher,
          message: res.message || "Đổi ưu đãi thành công",
          timestamp: res.timestamp || new Date().toISOString(),
        };
      }
    } catch (err: any) {
      console.warn("[apiService] redeemReward fallback to local:", err.message);
    }

    const reward = MOCK_REWARD_CATALOG.find((r) => r.id === voucherId);
    if (!reward) {
      throw new Error("Không tìm thấy quà đổi thưởng");
    }
    if (MOCK_CURRENT_USER.currentPoints < reward.pointsCost) {
      throw new Error("Số dư điểm khả dụng không đủ để đổi ưu đãi này");
    }

    MOCK_CURRENT_USER.currentPoints -= reward.pointsCost;
    const newVoucher: VoucherDto = {
      ...reward,
      id: `v_user_${Date.now()}`,
      status: "ACTIVE",
    };
    MOCK_MY_VOUCHERS.unshift(newVoucher);

    return {
      success: true,
      data: newVoucher,
      message: `Đổi thành công mã ${reward.title}`,
      timestamp: new Date().toISOString(),
    };
  },

  // 4. Giỏ hàng & Checkout
  async validateVoucher(
    code: string,
    subtotal: number
  ): Promise<ApiResponse<{ isValid: boolean; discountAmount: number }>> {
    const voucher = MOCK_MY_VOUCHERS.find(
      (v) => v.code.toUpperCase() === code.toUpperCase() && v.status === "ACTIVE"
    );
    if (!voucher) {
      return {
        success: false,
        data: { isValid: false, discountAmount: 0 },
        message: "Mã ưu đãi không tồn tại hoặc đã sử dụng",
        timestamp: new Date().toISOString(),
      };
    }

    if (subtotal < voucher.minOrderValue) {
      return {
        success: false,
        data: { isValid: false, discountAmount: 0 },
        message: `Đơn hàng tối thiểu phải từ ${voucher.minOrderValue.toLocaleString()}đ để áp dụng mã này`,
        timestamp: new Date().toISOString(),
      };
    }

    return {
      success: true,
      data: {
        isValid: true,
        discountAmount: voucher.discountValue,
      },
      message: "Áp dụng mã ưu đãi thành công",
      timestamp: new Date().toISOString(),
    };
  },

  async submitOrder(req: CheckoutRequestDto): Promise<ApiResponse<OrderResultDto>> {
    try {
      const res = await apiClient.post<any>(ENDPOINTS.ORDERS.CHECKOUT, {
        storeId: req.storeId || DEFAULT_STORE_ID,
        pickupMethod: req.orderType,
        voucherCode: req.voucherCode,
        tipAmount: req.tipAmount || 0,
        customerName: req.customerName,
        customerPhone: req.customerPhone,
      });

      if (res.success && res.data) {
        const d = res.data;
        return {
          success: true,
          data: {
            orderId: d.orderId || `ord_${Date.now()}`,
            orderCode: d.orderNumber || d.orderCode || `#ORD-${Math.floor(1000 + Math.random() * 9000)}`,
            subtotal: Number(d.subtotalAmount || 0),
            discountAmount: Number(d.discountAmount || 0),
            tipAmount: Number(d.tipAmount || 0),
            totalAmount: Number(d.finalTotalAmount || d.totalAmount || 0),
            pointsEarned: Number(d.earnedPoints || d.pointsEarned || 0),
            status: d.orderStatus || "COMPLETED",
            createdAt: new Date().toLocaleString("vi-VN"),
            storeName: d.storeName || "Linn Sushi Sentrum",
          },
          message: res.message || "Đặt đơn hàng thành công",
          timestamp: res.timestamp || new Date().toISOString(),
        };
      }
    } catch (err: any) {
      console.warn("[apiService] submitOrder fallback to mock:", err.message);
    }

    const subtotal = req.items.reduce((sum, item) => sum + item.price * item.quantity, 0);
    const discountAmount = req.voucherCode ? 50 : 0;
    const tipAmount = req.tipAmount || 0;
    const totalAmount = Math.max(0, subtotal - discountAmount + tipAmount);
    const pointsEarned = Math.round((totalAmount * MOCK_CURRENT_USER.tier.earnRate) / 100);

    MOCK_CURRENT_USER.currentPoints += pointsEarned;
    MOCK_CURRENT_USER.lifetimePoints += pointsEarned;

    return {
      success: true,
      data: {
        orderId: `ord_${Date.now()}`,
        orderCode: `#ORD-${Math.floor(1000 + Math.random() * 9000)}`,
        subtotal,
        discountAmount,
        tipAmount,
        totalAmount,
        pointsEarned,
        status: "COMPLETED",
        createdAt: new Date().toLocaleString("vi-VN"),
        storeName: "Linn Sushi Sentrum",
      },
      message: "Đặt đơn hàng thành công",
      timestamp: new Date().toISOString(),
    };
  },

  // 5. Thông báo
  async getNotifications(): Promise<ApiResponse<NotificationDto[]>> {
    try {
      const res = await apiClient.get<any>(ENDPOINTS.NOTIFICATIONS.LIST);
      if (res.success && res.data) {
        const content = res.data.content || res.data;
        if (Array.isArray(content) && content.length > 0) {
          const mapped: NotificationDto[] = content.map((n: any) => ({
            id: n.id,
            title: n.title,
            message: n.content || n.message,
            type: n.category || "PROMO",
            isRead: n.isRead ?? false,
            createdAt: n.createdAt,
          }));
          return {
            success: true,
            data: mapped,
            message: res.message || "Lấy thông báo thành công",
            timestamp: res.timestamp || new Date().toISOString(),
          };
        }
      }
    } catch (err: any) {
      console.warn("[apiService] getNotifications fallback to mock:", err.message);
    }

    return {
      success: true,
      data: MOCK_NOTIFICATIONS,
      message: "Lấy thông báo thành công (offline)",
      timestamp: new Date().toISOString(),
    };
  },
};
