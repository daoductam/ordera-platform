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
import { apiClient } from "@/api/client";
import { ENDPOINTS, DEFAULT_STORE_ID } from "@/constants/api.constants";

export const apiService = {
  // 1. Hồ sơ thành viên & Hạng thẻ
  async getProfile(): Promise<ApiResponse<MemberProfileDto>> {
    const res = await apiClient.get<any>(ENDPOINTS.LOYALTY.ME);
    if (!res.success || !res.data) {
      throw new Error(res.message || "Không thể tải thông tin hồ sơ");
    }

    const d = res.data;
    const mappedProfile: MemberProfileDto = {
      id: d.id || d.userId || "",
      userId: d.userId || d.id || "",
      fullName: d.fullName || "Member",
      phone: d.phone || d.phoneNumber || "",
      email: d.email || "",
      dob: d.dateOfBirth || d.dob,
      currentPoints: d.currentPoints ?? 0,
      lifetimePoints: d.lifetimePoints ?? 0,
      tier: {
        code: (d.tierName?.toUpperCase() as any) || "NEW",
        name: d.tierName || "New",
        minPoints: d.minPointsRequired ?? d.minPoints ?? 0,
        maxPoints: d.maxPoints ?? 199,
        earnRate: d.earnPointsRate ?? d.earnRate ?? 1,
        colorHex: d.themeColorHex || d.colorHex || "#1EB759",
        gradient: d.gradient || "from-slate-400 to-slate-600",
        perks: d.benefitsSummary || ["Tích lũy điểm thưởng"],
      },
      nextTier: d.nextTierName
        ? {
            code: d.nextTierName.toUpperCase() as any,
            name: d.nextTierName,
            pointsRequired: d.nextTierPointsRequired ?? 200,
            pointsRemaining: d.nextTierPointsRemaining ?? 0,
            progressPercentage: d.nextTierProgressPercentage ?? 0,
          }
        : undefined,
    };

    return {
      success: true,
      data: mappedProfile,
      message: res.message || "Lấy thông tin thành viên thành công",
      timestamp: res.timestamp || new Date().toISOString(),
    };
  },

  async updateProfile(data: {
    fullName: string;
    email?: string;
    phoneNumber?: string;
    dateOfBirth?: string;
  }): Promise<ApiResponse<any>> {
    return apiClient.put(ENDPOINTS.LOYALTY.UPDATE_PROFILE, data);
  },

  async getTiers(): Promise<ApiResponse<TierLevelDto[]>> {
    const res = await apiClient.get<any[]>(ENDPOINTS.LOYALTY.TIERS, { skipAuth: true });
    if (!res.success || !Array.isArray(res.data)) {
      throw new Error(res.message || "Không thể tải danh sách hạng thẻ");
    }

    const mappedTiers: TierLevelDto[] = res.data.map((t) => ({
      code: (t.tierName?.toUpperCase() as any) || "NEW",
      name: t.tierName || t.name,
      minPoints: t.minPointsRequired ?? t.minPoints ?? 0,
      maxPoints: t.maxPoints ?? 0,
      earnRate: t.earnPointsRate ?? t.earnRate ?? 1,
      colorHex: t.themeColorHex || "#1EB759",
      gradient: "from-slate-400 to-slate-600",
      perks: Array.isArray(t.benefitsSummary) ? t.benefitsSummary : [t.benefitsSummary || "Tích điểm"],
    }));

    return {
      success: true,
      data: mappedTiers,
      message: res.message || "Lấy danh sách hạng thẻ thành công",
      timestamp: res.timestamp || new Date().toISOString(),
    };
  },

  async getPointsLedger(page = 0, size = 20): Promise<ApiPaginatedResponse<PointsLedgerEntryDto>> {
    const res = await apiClient.get<any>(`${ENDPOINTS.LOYALTY.POINTS_HISTORY}?page=${page}&size=${size}`);
    if (!res.success || !res.data) {
      throw new Error(res.message || "Không thể tải lịch sử điểm");
    }

    const content = res.data.content || (Array.isArray(res.data) ? res.data : []);
    const mappedEntries: PointsLedgerEntryDto[] = content.map((entry: any) => ({
      id: entry.id,
      transactionType: entry.transactionType || "EARN",
      pointsDelta: entry.pointsDelta ?? entry.amount ?? 0,
      balanceAfter: entry.balanceAfter ?? 0,
      referenceId: entry.referenceId,
      note: entry.reason || entry.note || "Giao dịch tích lũy",
      createdAt: entry.createdAt || new Date().toISOString(),
    }));

    return {
      success: true,
      data: mappedEntries,
      meta: {
        page: res.data.pageNumber || page,
        limit: res.data.pageSize || size,
        totalItems: res.data.totalElements || mappedEntries.length,
        totalPages: res.data.totalPages || 1,
        hasNext: !res.data.isLast,
      },
      message: res.message || "Lấy lịch sử biến động điểm thành công",
      timestamp: res.timestamp || new Date().toISOString(),
    };
  },

  // 2. Cửa hàng & Thực đơn
  async getStores(): Promise<ApiResponse<StoreDto[]>> {
    const res = await apiClient.get<any[]>(ENDPOINTS.STORES.LIST, { skipAuth: true });
    if (!res.success || !Array.isArray(res.data)) {
      throw new Error(res.message || "Không thể tải danh sách chi nhánh");
    }

    const mappedStores: StoreDto[] = res.data.map((s) => ({
      id: s.id,
      name: s.name,
      address: s.address,
      distanceKm: s.distanceKm ?? 0.8,
      phone: s.phoneNumber || "+4722334455",
      isOpen: s.open ?? s.isOpenNow ?? true,
    }));

    return {
      success: true,
      data: mappedStores,
      message: res.message || "Lấy danh sách cửa hàng thành công",
      timestamp: res.timestamp || new Date().toISOString(),
    };
  },

  async getStoreMenu(storeId = DEFAULT_STORE_ID): Promise<ApiResponse<any>> {
    return apiClient.get<any>(ENDPOINTS.CATALOG.STORE_MENU(storeId), { skipAuth: true });
  },

  async getProducts(storeId = DEFAULT_STORE_ID): Promise<ApiResponse<ProductDto[]>> {
    const res = await apiClient.get<any>(ENDPOINTS.CATALOG.STORE_MENU(storeId), { skipAuth: true });
    if (!res.success || !res.data) {
      throw new Error(res.message || "Không thể tải thực đơn món ăn");
    }

    const categories = res.data.categories || [];
    const productsList: ProductDto[] = [];

    categories.forEach((cat: any) => {
      // 1. Món trực tiếp trong category (nếu có)
      if (Array.isArray(cat.products)) {
        cat.products.forEach((p: any) => {
          productsList.push({
            id: p.id,
            name: p.name,
            price: Number(p.basePrice || p.price || 0),
            originalPrice: p.originalPrice ? Number(p.originalPrice) : undefined,
            category: cat.categoryName || cat.name || "Sushi & Maki",
            description: p.description || "",
            image:
              p.imageUrl ||
              "https://images.unsplash.com/photo-1579871494447-9811cf80d66c?w=500&auto=format&fit=crop&q=80",
            isPopular: p.isPopular ?? false,
          });
        });
      }

      // 2. Món trong subcategories
      if (Array.isArray(cat.subcategories)) {
        cat.subcategories.forEach((sub: any) => {
          if (Array.isArray(sub.products)) {
            sub.products.forEach((p: any) => {
              productsList.push({
                id: p.id,
                name: p.name,
                price: Number(p.basePrice || p.price || 0),
                originalPrice: p.originalPrice ? Number(p.originalPrice) : undefined,
                category: cat.categoryName || sub.subcategoryName || "Sushi & Maki",
                description: p.description || "",
                image:
                  p.imageUrl ||
                  "https://images.unsplash.com/photo-1579871494447-9811cf80d66c?w=500&auto=format&fit=crop&q=80",
                isPopular: p.isPopular ?? false,
              });
            });
          }
        });
      }
    });

    return {
      success: true,
      data: productsList,
      message: res.message || "Lấy danh sách thực đơn thành công",
      timestamp: res.timestamp || new Date().toISOString(),
    };
  },

  async getPromotionBanners(storeId = DEFAULT_STORE_ID): Promise<ApiResponse<any[]>> {
    return apiClient.get<any[]>(ENDPOINTS.CATALOG.PROMOTION_BANNERS(storeId), { skipAuth: true });
  },

  // 3. Ưu đãi & Đổi thưởng
  async getMyVouchers(): Promise<ApiResponse<VoucherDto[]>> {
    const res = await apiClient.get<any>(ENDPOINTS.REWARDS.MY_WALLET);
    if (!res.success || !res.data) {
      throw new Error(res.message || "Không thể tải kho voucher");
    }

    const vouchers = res.data.vouchers || [];
    const mappedVouchers: VoucherDto[] = vouchers.map((v: any) => ({
      id: v.id,
      code: v.code,
      title: v.title,
      description: v.description,
      discountType: v.discountType === "PERCENTAGE" ? "PERCENT" : "FIXED_AMOUNT",
      discountValue: Number(v.discountValue || 0),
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
  },

  async getRewardCatalog(): Promise<ApiResponse<VoucherDto[]>> {
    const res = await apiClient.get<any>(ENDPOINTS.REWARDS.CATALOG, { skipAuth: true });
    if (!res.success || !res.data) {
      throw new Error(res.message || "Không thể tải danh mục đổi thưởng");
    }

    const vouchers = res.data.vouchers || [];
    const mappedCatalog: VoucherDto[] = vouchers.map((v: any) => ({
      id: v.id,
      code: v.code || `REWARD-${v.id.substring(0, 4)}`,
      title: v.title,
      description: v.description,
      discountType: v.discountType === "PERCENTAGE" ? "PERCENT" : "FIXED_AMOUNT",
      discountValue: Number(v.discountValue || 0),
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
  },

  async redeemReward(voucherId: string): Promise<ApiResponse<VoucherDto>> {
    const res = await apiClient.post<any>(ENDPOINTS.REWARDS.REDEEM_VOUCHER(voucherId));
    if (!res.success || !res.data) {
      throw new Error(res.message || "Đổi ưu đãi thất bại");
    }

    const v = res.data.voucher || res.data;
    const newVoucher: VoucherDto = {
      id: v.id,
      code: v.code,
      title: v.title || "Voucher ưu đãi",
      discountType: v.discountType === "PERCENTAGE" ? "PERCENT" : "FIXED_AMOUNT",
      discountValue: Number(v.discountValue || 0),
      pointsCost: Number(v.pointsCost || 0),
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
  },

  async redeemGift(giftId: string): Promise<ApiResponse<any>> {
    return apiClient.post(ENDPOINTS.REWARDS.REDEEM_GIFT(giftId));
  },

  async getRewardsSummary(): Promise<ApiResponse<any>> {
    return apiClient.get(ENDPOINTS.REWARDS.SUMMARY);
  },

  // 4. Giỏ hàng & Checkout
  async submitOrder(req: CheckoutRequestDto): Promise<ApiResponse<OrderResultDto>> {
    const res = await apiClient.post<any>(ENDPOINTS.ORDERS.CHECKOUT, {
      storeId: req.storeId || DEFAULT_STORE_ID,
      pickupMethod: req.orderType,
      voucherCode: req.voucherCode,
      tipAmount: req.tipAmount || 0,
      customerName: req.customerName,
      customerPhone: req.customerPhone,
    });

    if (!res.success || !res.data) {
      throw new Error(res.message || "Đặt hàng không thành công");
    }

    const d = res.data;
    return {
      success: true,
      data: {
        orderId: d.orderId,
        orderCode: d.orderNumber || d.orderCode || `#ORD-${d.orderId?.substring(0, 4)}`,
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
  },

  async getMyOrders(tab: "ACTIVE" | "PAST" = "ACTIVE"): Promise<ApiResponse<any>> {
    return apiClient.get(`${ENDPOINTS.ORDERS.LIST}?tab=${tab}`);
  },

  async getOrderDetail(orderId: string): Promise<ApiResponse<any>> {
    return apiClient.get(ENDPOINTS.ORDERS.DETAIL(orderId));
  },

  // 5. Thông báo
  async getNotifications(): Promise<ApiResponse<NotificationDto[]>> {
    const res = await apiClient.get<any>(ENDPOINTS.NOTIFICATIONS.LIST);
    if (!res.success || !res.data) {
      throw new Error(res.message || "Không thể tải thông báo");
    }

    const content = res.data.content || (Array.isArray(res.data) ? res.data : []);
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
  },
};
