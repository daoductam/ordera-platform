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
  WalletGiftDto,
  RewardCatalogDto,
} from "@/types";
import { apiClient } from "@/api/client";
import { ENDPOINTS, DEFAULT_STORE_ID } from "@/constants/api.constants";
import { toIsoDate } from "@/lib/utils";

export const apiService = {
  // 1. Hồ sơ thành viên & Hạng thẻ
  async getProfile(): Promise<ApiResponse<MemberProfileDto>> {
    const res = await apiClient.get<any>(ENDPOINTS.LOYALTY.ME);
    if (!res.success || !res.data) {
      throw new Error(res.message || "Không thể tải thông tin hồ sơ");
    }

    // BE MemberProfileResponse: điểm & hạng nằm trong `loyalty`, bộ đếm badge nằm trong `quickActionCounters`
    const d = res.data;
    const loyalty = d.loyalty ?? {};
    const counters = d.quickActionCounters ?? {};
    const tierName: string = loyalty.currentTier || "New";
    const mappedProfile: MemberProfileDto = {
      id: d.id || d.userId || "",
      userId: d.userId || d.id || "",
      fullName: d.fullName || "",
      phone: d.phoneNumber || "",
      email: d.email || "",
      dob: d.dateOfBirth || undefined,
      currentPoints: Number(loyalty.currentPoints ?? 0),
      lifetimePoints: Number(loyalty.lifetimePoints ?? 0),
      tier: {
        code: tierName.toUpperCase() as TierLevelDto["code"],
        name: tierName,
        minPoints: 0,
        maxPoints: Number(loyalty.nextTierMinPoints ?? 0),
        earnRate: Number(loyalty.earnPointsRate ?? 1),
        colorHex: loyalty.themeColorHex || "#1EB759",
        gradient: "from-slate-400 to-slate-600",
        perks: [],
      },
      nextTier: loyalty.nextTierName
        ? {
            code: String(loyalty.nextTierName).toUpperCase() as TierLevelDto["code"],
            name: loyalty.nextTierName,
            pointsRequired: Number(loyalty.nextTierMinPoints ?? 0),
            pointsRemaining: Number(loyalty.pointsToNextTier ?? 0),
            progressPercentage: Number(loyalty.progressPercentage ?? 0),
          }
        : undefined,
      avatarUrl: d.avatarUrl || undefined,
      hasMissingPointsNotice: Boolean(d.hasMissingPointsNotice),
      counters: {
        activeVouchersCount: Number(counters.activeVouchersCount ?? 0),
        availableGiftsCount: Number(counters.availableGiftsCount ?? 0),
        activeOrdersCount: Number(counters.activeOrdersCount ?? 0),
        unreadNotificationsCount: Number(counters.unreadNotificationsCount ?? 0),
      },
    };

    return {
      success: true,
      data: mappedProfile,
      message: res.message || "Lấy thông tin thành viên thành công",
      timestamp: res.timestamp || new Date().toISOString(),
    };
  },

  /** PUT /loyalty/members/me — BE `UpdateProfileRequest` (fullName, email bắt buộc; dateOfBirth ISO). */
  async updateProfile(data: {
    fullName: string;
    email: string;
    dateOfBirth?: string;
  }): Promise<ApiResponse<any>> {
    return apiClient.put(ENDPOINTS.LOYALTY.UPDATE_PROFILE, {
      fullName: data.fullName,
      email: data.email,
      dateOfBirth: toIsoDate(data.dateOfBirth),
    });
  },

  /** POST /loyalty/members/complete-profile — Figma 04.04 bổ sung thông tin sau OTP. */
  async completeProfile(data: {
    fullName: string;
    email: string;
    dateOfBirth?: string;
  }): Promise<ApiResponse<any>> {
    return apiClient.post(ENDPOINTS.LOYALTY.COMPLETE_PROFILE, {
      fullName: data.fullName,
      email: data.email,
      dateOfBirth: toIsoDate(data.dateOfBirth),
    });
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
  /** GET /rewards/my-wallet — BE MyRewardsWalletResponse {vouchers: UserVoucherItemResponse[], gifts: UserGiftItemResponse[]} */
  async getMyWallet(): Promise<ApiResponse<{ vouchers: VoucherDto[]; gifts: WalletGiftDto[] }>> {
    const res = await apiClient.get<any>(ENDPOINTS.REWARDS.MY_WALLET);
    if (!res.success || !res.data) {
      throw new Error(res.message || "Không thể tải ví ưu đãi");
    }

    const vouchers: VoucherDto[] = (res.data.vouchers || []).map((v: any) => ({
      id: v.userVoucherId || v.voucherId,
      code: v.code,
      title: v.title,
      description: v.description,
      discountType: v.discountType === "PERCENTAGE" ? "PERCENT" : "FIXED_AMOUNT",
      discountValue: Number(v.discountValue ?? 0),
      pointsCost: 0,
      minOrderValue: Number(v.minOrderValue ?? 0),
      validFrom: v.validFrom,
      validTo: v.validUntil,
      status: v.status,
    }));

    const gifts: WalletGiftDto[] = (res.data.gifts || []).map((g: any) => ({
      id: g.userGiftId || g.giftId,
      giftId: g.giftId,
      title: g.title,
      description: g.description || "",
      imageUrl: g.imageUrl || "",
      redemptionCode: g.redemptionCode,
      status: g.status,
      validUntil: g.validUntil,
    }));

    return {
      success: true,
      data: { vouchers, gifts },
      message: res.message,
      timestamp: res.timestamp,
    };
  },

  async getMyVouchers(): Promise<ApiResponse<VoucherDto[]>> {
    const res = await apiService.getMyWallet();
    return { ...res, data: res.data.vouchers };
  },

  /** GET /rewards/catalog — BE RewardsCatalogResponse {memberAvailablePoints, vouchers, gifts} */
  async getRewardCatalog(): Promise<ApiResponse<RewardCatalogDto>> {
    const res = await apiClient.get<any>(ENDPOINTS.REWARDS.CATALOG);
    if (!res.success || !res.data) {
      throw new Error(res.message || "Không thể tải danh mục đổi thưởng");
    }

    return {
      success: true,
      data: {
        memberAvailablePoints: Number(res.data.memberAvailablePoints ?? 0),
        vouchers: (res.data.vouchers || []).map((v: any) => ({
          id: v.id,
          code: v.code,
          title: v.title,
          description: v.description,
          discountType: v.discountType === "PERCENTAGE" ? "PERCENT" : "FIXED_AMOUNT",
          discountValue: Number(v.discountValue ?? 0),
          pointsCost: Number(v.pointsCost ?? 0),
          minOrderValue: Number(v.minOrderValue ?? 0),
          validFrom: "",
          validTo: v.validUntil,
          status: "ACTIVE",
        })),
        gifts: (res.data.gifts || []).map((g: any) => ({
          id: g.id,
          title: g.title,
          description: g.description || "",
          imageUrl: g.imageUrl || "",
          pointsCost: Number(g.pointsCost ?? 0),
          stockQuantity: Number(g.stockQuantity ?? 0),
        })),
      },
      message: res.message,
      timestamp: res.timestamp,
    };
  },

  /** POST /rewards/vouchers/{voucherId}/redeem — voucherId là UUID voucher trong catalog */
  async redeemReward(voucherId: string): Promise<ApiResponse<any>> {
    const res = await apiClient.post<any>(ENDPOINTS.REWARDS.REDEEM_VOUCHER(voucherId));
    if (!res.success || !res.data) {
      throw new Error(res.message || "Đổi ưu đãi thất bại");
    }
    return res;
  },

  /** POST /rewards/gifts/{giftId}/redeem — giftId là UUID quà trong catalog */
  async redeemGift(giftId: string): Promise<ApiResponse<any>> {
    const res = await apiClient.post<any>(ENDPOINTS.REWARDS.REDEEM_GIFT(giftId));
    if (!res.success || !res.data) {
      throw new Error(res.message || "Đổi quà thất bại");
    }
    return res;
  },

  async getRewardsSummary(): Promise<ApiResponse<any>> {
    return apiClient.get(ENDPOINTS.REWARDS.SUMMARY);
  },

  // 4. Giỏ hàng & Checkout
  /** POST /orders/checkout — BE `CheckoutOrderRequest`, kèm Idempotency-Key chống double submit. */
  async submitOrder(
    req: CheckoutRequestDto,
    idempotencyKey: string
  ): Promise<ApiResponse<OrderResultDto>> {
    const res = await apiClient.post<any>(
      ENDPOINTS.ORDERS.CHECKOUT,
      {
        cartId: req.cartId,
        pickupMethod: req.pickupMethod,
        tableNumber: req.tableNumber,
        pickupPersonName: req.pickupPersonName,
        pickupPersonPhone: req.pickupPersonPhone,
        voucherCode: req.voucherCode,
        rewardGiftId: req.rewardGiftId,
        tipAmount: req.tipAmount ?? 0,
        paymentMethod: req.paymentMethod,
        eReceiptEmail: req.eReceiptEmail,
      },
      { headers: { "Idempotency-Key": idempotencyKey } }
    );

    if (!res.success || !res.data) {
      throw new Error(res.message || "Đặt hàng không thành công");
    }

    // BE CheckoutOrderResponse
    const d = res.data;
    return {
      success: true,
      data: {
        orderId: d.orderId,
        orderCode: d.orderCode || d.orderNumber,
        subtotal: 0,
        discountAmount: 0,
        tipAmount: req.tipAmount ?? 0,
        totalAmount: Number(d.totalAmount ?? 0),
        pointsEarned: Number(d.pointsEarned ?? 0),
        status: d.status,
        createdAt: d.createdAt,
        storeName: "",
      },
      message: res.message || "Đặt đơn hàng thành công",
      timestamp: res.timestamp || new Date().toISOString(),
    };
  },

  /** GET /orders?tab=ACTIVE|PAST — BE trả PageResponse<OrderSummaryResponse> */
  async getMyOrders(
    tab: "ACTIVE" | "PAST" = "ACTIVE",
    page = 0,
    size = 20
  ): Promise<ApiResponse<any>> {
    return apiClient.get(`${ENDPOINTS.ORDERS.LIST}?tab=${tab}&page=${page}&size=${size}`);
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
