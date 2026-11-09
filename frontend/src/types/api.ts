/**
 * Universal Response Envelope & RFC 7807 Error Envelope Types
 * Aligned with Backend Spring Boot ApiResponse<T>
 */

export interface ApiResponse<T> {
  success: boolean;
  message: string;
  data: T;
  timestamp: string;
}

export interface ApiErrorDetail {
  field?: string;
  rejectedValue?: any;
  message: string;
}

export interface ApiErrorPayload {
  code: string;
  message: string;
  details?: ApiErrorDetail[] | Record<string, any> | null;
}

export interface ApiErrorResponse {
  success: false;
  error: ApiErrorPayload;
  timestamp: string;
}

export interface PageResponse<T> {
  content: T[];
  pageNumber: number;
  pageSize: number;
  totalElements: number;
  totalPages: number;
  isFirst: boolean;
  isLast: boolean;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  totalItems: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev?: boolean;
}

export interface ApiPaginatedResponse<T> {
  success: boolean;
  message: string;
  data: T[];
  meta: PaginationMeta;
  timestamp: string;
}

/**
 * 03. Auth & Identity DTOs
 */
export interface SendOtpRequestDto {
  channel: "SMS" | "EMAIL";
  phoneNumber: string;
}

export interface SendOtpResponseDto {
  phoneNumber: string;
  maskedPhoneNumber?: string;
  channel: string;
  cooldownSeconds: number;
  resendAllowedAfterSeconds: number;
}

export interface VerifyOtpRequestDto {
  phoneNumber: string;
  otpCode: string;
}

export interface AuthUserDto {
  id: string;
  phoneNumber: string;
  email?: string;
  fullName: string;
  role: string;
  phoneVerified?: boolean;
  emailVerified?: boolean;
  tierName?: string;
  currentPoints?: number;
  lifetimePoints?: number;
  avatarUrl?: string;
}

export interface VerifyOtpResponseDto {
  isProfileComplete: boolean;
  accessToken?: string;
  refreshToken?: string;
  tokenType?: string;
  expiresIn?: number;
  user?: AuthUserDto | null;
  tempAuthToken?: string;
}

export interface SendRegisterOtpRequestDto {
  channel: "SMS" | "EMAIL";
  recipient: string;
  fullName: string;
}

export interface SendRegisterOtpResponseDto {
  channel: string;
  recipientMasked: string;
  cooldownSeconds: number;
}

export interface VerifyRegisterOtpRequestDto {
  channel: "SMS" | "EMAIL";
  recipient: string;
  otpCode: string;
  fullName: string;
}

export interface VerifyRegisterOtpResponseDto {
  accessToken: string;
  refreshToken: string;
  tokenType: string;
  expiresIn: number;
  user: AuthUserDto;
}

export interface RefreshTokenRequestDto {
  refreshToken: string;
}

export interface RefreshTokenResponseDto {
  accessToken: string;
  refreshToken: string;
  tokenType: string;
  expiresIn: number;
}

/**
 * 06. Cart & Orders DTOs
 */
export interface CartModifierItemRequestDto {
  modifierOptionId: string;
  modifierGroupId?: string;
  name: string;
  priceDelta: number;
}

export interface AddCartItemRequestDto {
  storeId: string;
  productId: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  modifiers?: CartModifierItemRequestDto[];
  allergyNote?: string;
}

export interface UpdateCartItemQuantityRequestDto {
  quantity: number;
}

export interface CartResponseDto {
  id: string;
  tenantId: string;
  storeId: string;
  totalItemCount: number;
  subtotal: number;
  comment?: string;
  items: Array<{
    id: string;
    productId: string;
    productName: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
    modifiers: CartModifierItemRequestDto[];
    allergyNote?: string;
  }>;
}

export interface PreviewCheckoutRequestDto {
  storeId: string;
  fulfillmentType: "DINE_IN" | "TAKEAWAY" | "DELIVERY";
  tableNumber?: string;
  voucherCode?: string;
  tipAmount?: number;
  redeemPoints?: number;
  items?: Array<{
    productId: string;
    quantity: number;
    unitPrice: number;
  }>;
}

export interface PreviewCheckoutResponseDto {
  subtotal: number;
  vatRate: number;
  vatAmount: number;
  discountAmount: number;
  tipAmount: number;
  pointsDiscountAmount: number;
  finalTotal: number;
  earnedPoints: number;
  currentPointsBalance: number;
}
