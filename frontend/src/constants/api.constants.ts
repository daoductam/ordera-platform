/**
 * Centralized API Constants for Ordera Mobile PWA
 * Standardized across all HTTP requests, storage keys, endpoints, and timeouts.
 * Never hardcode URLs or secrets in components.
 */

export const API_BASE_URL = "/api/v1";

/**
 * Default Linn Sushi Sentrum Tenant ID & Store ID (from Seed V10)
 */
export const DEFAULT_TENANT_ID = "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11";
export const DEFAULT_STORE_ID = "b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22";

/**
 * Default HTTP Request Timeout (10 seconds)
 */
export const DEFAULT_TIMEOUT_MS = 10000;

/**
 * Local Storage Keys
 */
export const STORAGE_KEYS = {
  ACCESS_TOKEN: "ordera_access_token",
  REFRESH_TOKEN: "ordera_refresh_token",
  USER_PROFILE: "ordera_user_profile",
  TENANT_ID: "ordera_tenant_id",
  CURRENT_STORE_ID: "ordera_store_id",
  CART: "ordera_cart",
} as const;

/**
 * Centralized Endpoint Registry
 */
export const ENDPOINTS = {
  // 03. Auth & Identity
  AUTH: {
    LOGIN_OTP_SEND: "/auth/otp/send",
    LOGIN_OTP_VERIFY: "/auth/otp/verify",
    REGISTER_OTP_SEND: "/auth/register/otp/send",
    REGISTER_OTP_VERIFY: "/auth/register/otp/verify",
    REFRESH_TOKEN: "/auth/refresh-token",
    LOGOUT: "/auth/logout",
  },

  // 01. Tenant & Stores
  STORES: {
    LIST: "/stores",
    DETAIL: (storeId: string) => `/stores/${storeId}`,
    TABLES: (storeId: string) => `/stores/${storeId}/tables`,
    RESOLVE_QR: (qrToken: string) => `/stores/tables/qr/${qrToken}`,
    FAVORITES: "/stores/favorites",
    TOGGLE_FAVORITE: (storeId: string) => `/stores/${storeId}/favorite`,
    FULFILLMENT_OPTIONS: (storeId: string) => `/stores/${storeId}/fulfillment-options`,
  },

  // 02. Catalog & Products
  CATALOG: {
    STORE_MENU: (storeId: string) => `/stores/${storeId}/menu`,
    PRODUCT_DETAIL: (productId: string) => `/products/${productId}`,
    PRODUCT_MODIFIERS: (productId: string) => `/products/${productId}/modifiers`,
    SEARCH: (storeId: string) => `/stores/${storeId}/products/search`,
    PROMOTION_BANNERS: (storeId: string) => `/stores/${storeId}/promotions/banners`,
  },

  // 06. Cart & Orders
  CART: {
    GET_MY_CART: "/cart",
    ADD_ITEM: "/cart/items",
    UPDATE_ITEM: (itemId: string) => `/cart/items/${itemId}`,
    DELETE_ITEM: (itemId: string) => `/cart/items/${itemId}`,
    UPDATE_COMMENT: "/cart/comment",
  },

  ORDERS: {
    CHECKOUT_PREVIEW: "/orders/checkout/preview",
    CHECKOUT: "/orders/checkout",
    LIST: "/orders",
    DETAIL: (orderId: string) => `/orders/${orderId}`,
    REORDER: (orderId: string) => `/orders/${orderId}/reorder`,
    SEND_RECEIPT: (orderId: string) => `/orders/${orderId}/send-receipt`,
  },

  // 05. Rewards & Vouchers
  REWARDS: {
    MY_WALLET: "/rewards/my-wallet",
    CATALOG: "/rewards/catalog",
    REDEEM_VOUCHER: (voucherId: string) => `/rewards/vouchers/${voucherId}/redeem`,
    REDEEM_GIFT: (giftId: string) => `/rewards/gifts/${giftId}/redeem`,
    SUMMARY: "/rewards/summary",
  },

  // 04. Loyalty & Members
  LOYALTY: {
    ME: "/loyalty/members/me",
    UPDATE_PROFILE: "/loyalty/members/me",
    COMPLETE_PROFILE: "/loyalty/members/complete-profile",
    UPLOAD_AVATAR: "/loyalty/members/me/avatar",
    TIERS: "/loyalty/tiers",
    POINTS_HISTORY: "/loyalty/members/me/points",
  },

  // 08. Notifications
  NOTIFICATIONS: {
    UNREAD_COUNT: "/notifications/unread-count",
    LIST: "/notifications",
    DETAIL: (id: string) => `/notifications/${id}`,
    MARK_READ: (id: string) => `/notifications/${id}/read`,
    MARK_ALL_READ: "/notifications/mark-all-read",
  },
} as const;
