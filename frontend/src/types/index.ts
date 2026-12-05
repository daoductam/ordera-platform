// ==========================================
// 1. API RESPONSE ENVELOPES & CORE DTOs
// ==========================================
export * from './api';

// ==========================================
// 2. LOYALTY & TIERS DTOs
// ==========================================
export type TierCode = 'NEW' | 'SILVER' | 'GOLD' | 'PLATINUM' | 'DIAMOND' | 'RUBY';

export interface TierLevelDto {
  code: TierCode;
  name: string;
  minPoints: number;
  maxPoints: number;
  earnRate: number;
  colorHex: string;
  gradient: string;
  perks: string[];
}

export interface NextTierProgressDto {
  code: TierCode;
  name: string;
  pointsRequired: number;
  pointsRemaining: number;
  progressPercentage: number;
}

export interface MemberProfileDto {
  id: string;
  userId: string;
  fullName: string;
  phone: string;
  email?: string;
  dob?: string;
  currentPoints: number;
  lifetimePoints: number;
  tier: TierLevelDto;
  nextTier?: NextTierProgressDto;
  avatarUrl?: string;
  hasMissingPointsNotice?: boolean;
  counters?: QuickActionCountersDto;
}

export interface QuickActionCountersDto {
  activeVouchersCount: number;
  availableGiftsCount: number;
  activeOrdersCount: number;
  unreadNotificationsCount: number;
}

export type PointsTransactionType = 'EARN' | 'REDEEM' | 'EXPIRE' | 'ADJUST_ADD' | 'ADJUST_SUB';

export interface PointsLedgerEntryDto {
  id: string;
  transactionType: PointsTransactionType;
  pointsDelta: number;
  balanceAfter: number;
  referenceId?: string;
  note: string;
  createdAt: string;
}

// ==========================================
// 3. REWARDS & VOUCHERS DTOs
// ==========================================
export type DiscountType = 'PERCENT' | 'FIXED_AMOUNT' | 'FREE_ITEM';

export interface VoucherDto {
  id: string;
  code: string;
  title: string;
  description?: string;
  discountType: DiscountType;
  discountValue: number;
  pointsCost: number;
  minOrderValue: number;
  validFrom: string;
  validTo: string;
  status?: 'ACTIVE' | 'USED' | 'EXPIRED';
  imageUrl?: string;
}

/** Quà tặng trong ví hội viên (BE UserGiftItemResponse) */
export interface WalletGiftDto {
  id: string;
  giftId: string;
  title: string;
  description: string;
  imageUrl: string;
  redemptionCode?: string;
  status?: string;
  validUntil?: string;
}

/** Quà tặng trong catalog đổi điểm (BE CatalogGiftItemResponse) */
export interface CatalogGiftDto {
  id: string;
  title: string;
  description: string;
  imageUrl: string;
  pointsCost: number;
  stockQuantity: number;
}

export interface RewardCatalogDto {
  memberAvailablePoints: number;
  vouchers: VoucherDto[];
  gifts: CatalogGiftDto[];
}

// ==========================================
// 4. STORES, MENU & ORDERS DTOs
// ==========================================
export interface StoreDto {
  id: string;
  name: string;
  address: string;
  distanceKm?: number;
  phone: string;
  isOpen: boolean;
}

export interface ProductDto {
  id: string;
  name: string;
  price: number;
  originalPrice?: number;
  category: string;
  description: string;
  image: string;
  isPopular?: boolean;
}

export interface CartItemDto {
  /** ID dòng giỏ hàng phía BE (CartItemDetailResponse.itemId) — dùng cho PATCH/DELETE /cart/items/{itemId} */
  itemId?: string;
  productId: string;
  productName: string;
  price: number;
  quantity: number;
  image?: string;
  selectedOptions?: string[];
  note?: string;
}

/** Khớp BE `CheckoutOrderRequest` */
export type PaymentMethodCode = 'CARD' | 'VIPPS' | 'APPLE_PAY' | 'COUNTER_CASH';

export interface CheckoutRequestDto {
  cartId: string;
  pickupMethod: 'COUNTER' | 'TABLE';
  tableNumber?: string;
  pickupPersonName: string;
  /** E.164 */
  pickupPersonPhone: string;
  voucherCode?: string;
  rewardGiftId?: string;
  tipAmount?: number;
  paymentMethod: PaymentMethodCode;
  eReceiptEmail?: string;
}

export interface OrderResultDto {
  orderId: string;
  orderCode: string;
  subtotal: number;
  discountAmount: number;
  tipAmount: number;
  totalAmount: number;
  pointsEarned: number;
  status: string;
  createdAt: string;
  storeName: string;
}

export interface NotificationDto {
  id: string;
  title: string;
  message: string;
  type: 'POINT_EARNED' | 'TIER_UPGRADE' | 'PROMO' | 'SYSTEM';
  isRead: boolean;
  createdAt: string;
}

export * from './profile';
export * from './notification';
export * from './order';
export * from './reward';
export * from './checkout';
export * from './auth';
export * from './store-discovery';


