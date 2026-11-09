import {
  API_BASE_URL,
  DEFAULT_TENANT_ID,
  DEFAULT_TIMEOUT_MS,
  STORAGE_KEYS,
  ENDPOINTS,
} from "@/constants/api.constants";
import type { ApiResponse, ApiErrorResponse, RefreshTokenResponseDto } from "@/types/api";

export interface RequestOptions extends RequestInit {
  timeoutMs?: number;
  skipAuth?: boolean;
  tenantId?: string;
  _retry?: boolean;
}

export class ApiError extends Error {
  code: string;
  status: number;
  details?: any;

  constructor(message: string, code = "UNKNOWN_ERROR", status = 500, details?: any) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

// Queue system for concurrent 401 handling
type QueuedRequest = {
  resolve: (token: string) => void;
  reject: (error: any) => void;
};

let isRefreshing = false;
let failedQueue: QueuedRequest[] = [];

const processQueue = (error: any, token: string | null = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else if (token) {
      prom.resolve(token);
    }
  });
  failedQueue = [];
};

/**
 * Execute HTTP Request with interceptors, timeout & 401 token refresh queue.
 */
async function request<T>(
  endpoint: string,
  options: RequestOptions = {}
): Promise<ApiResponse<T>> {
  const {
    timeoutMs = DEFAULT_TIMEOUT_MS,
    skipAuth = false,
    tenantId = localStorage.getItem(STORAGE_KEYS.TENANT_ID) || DEFAULT_TENANT_ID,
    _retry = false,
    headers: customHeaders,
    ...restInit
  } = options;

  // Construct absolute or relative URL
  const url = endpoint.startsWith("http")
    ? endpoint
    : `${API_BASE_URL}${endpoint.startsWith("/") ? endpoint : `/${endpoint}`}`;

  // Assemble request headers
  const headers = new Headers(customHeaders);
  if (!headers.has("Content-Type") && !(restInit.body instanceof FormData)) {
    headers.set("Content-Type", "application/json; charset=UTF-8");
  }
  if (!headers.has("Accept")) {
    headers.set("Accept", "application/json");
  }
  if (!headers.has("X-Tenant-ID") && tenantId) {
    headers.set("X-Tenant-ID", tenantId);
  }

  // Inject Bearer token
  if (!skipAuth) {
    const accessToken = localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN);
    if (accessToken && !headers.has("Authorization")) {
      headers.set("Authorization", `Bearer ${accessToken}`);
    }
  }

  // Setup timeout with AbortController
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      ...restInit,
      headers,
      signal: options.signal || controller.signal,
    });

    clearTimeout(timeoutId);

    // Handle 401 Unauthorized -> Refresh Token Interceptor
    if (response.status === 401 && !_retry && !skipAuth) {
      const refreshToken = localStorage.getItem(STORAGE_KEYS.REFRESH_TOKEN);

      if (!refreshToken) {
        handleAuthFailure("Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại.");
        throw new ApiError("Chưa đăng nhập", "UNAUTHORIZED", 401);
      }

      if (isRefreshing) {
        // Queue this request while refresh is ongoing
        return new Promise<string>((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        }).then((newAccessToken) => {
          const newHeaders = new Headers(options.headers);
          newHeaders.set("Authorization", `Bearer ${newAccessToken}`);
          return request<T>(endpoint, {
            ...options,
            _retry: true,
            headers: newHeaders,
          });
        });
      }

      isRefreshing = true;

      try {
        const refreshResponse = await fetch(`${API_BASE_URL}${ENDPOINTS.AUTH.REFRESH_TOKEN}`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Tenant-ID": tenantId,
          },
          body: JSON.stringify({ refreshToken }),
        });

        if (!refreshResponse.ok) {
          throw new Error("Làm mới token thất bại");
        }

        const refreshResult = (await refreshResponse.json()) as ApiResponse<RefreshTokenResponseDto>;

        if (!refreshResult.success || !refreshResult.data?.accessToken) {
          throw new Error(refreshResult.message || "Token làm mới không hợp lệ");
        }

        const newAccessToken = refreshResult.data.accessToken;
        localStorage.setItem(STORAGE_KEYS.ACCESS_TOKEN, newAccessToken);
        if (refreshResult.data.refreshToken) {
          localStorage.setItem(STORAGE_KEYS.REFRESH_TOKEN, refreshResult.data.refreshToken);
        }

        processQueue(null, newAccessToken);

        // Replay original request
        const replayedHeaders = new Headers(options.headers);
        replayedHeaders.set("Authorization", `Bearer ${newAccessToken}`);
        return request<T>(endpoint, {
          ...options,
          _retry: true,
          headers: replayedHeaders,
        });
      } catch (refreshErr) {
        processQueue(refreshErr, null);
        handleAuthFailure("Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại.");
        throw new ApiError("Phiên làm việc đã hết hạn", "TOKEN_EXPIRED", 401);
      } finally {
        isRefreshing = false;
      }
    }

    // Parse response body
    const contentType = response.headers.get("Content-Type") || "";
    let data: any = null;

    if (contentType.includes("application/json")) {
      data = await response.json();
    } else {
      const text = await response.text();
      try {
        data = JSON.parse(text);
      } catch {
        data = text;
      }
    }

    // Check HTTP status code
    if (!response.ok) {
      const errorData = data as ApiErrorResponse;
      const errorCode = errorData?.error?.code || `HTTP_${response.status}`;
      const errorMessage =
        errorData?.error?.message ||
        (typeof data === "string" ? data : `Yêu cầu thất bại với mã ${response.status}`);
      const details = errorData?.error?.details;

      throw new ApiError(errorMessage, errorCode, response.status, details);
    }

    return data as ApiResponse<T>;
  } catch (err: any) {
    clearTimeout(timeoutId);
    if (err.name === "AbortError") {
      throw new ApiError(
        `Yêu cầu mạng quá thời gian chờ (${timeoutMs / 1000}s). Vui lòng thử lại.`,
        "TIMEOUT",
        408
      );
    }
    if (err instanceof ApiError) {
      throw err;
    }
    throw new ApiError(err.message || "Lỗi kết nối mạng", "NETWORK_ERROR", 0);
  }
}

function handleAuthFailure(reason: string) {
  localStorage.removeItem(STORAGE_KEYS.ACCESS_TOKEN);
  localStorage.removeItem(STORAGE_KEYS.REFRESH_TOKEN);
  localStorage.removeItem(STORAGE_KEYS.USER_PROFILE);
  window.dispatchEvent(
    new CustomEvent("ordera:auth-expired", { detail: { message: reason } })
  );
}

export const apiClient = {
  get: <T>(endpoint: string, options?: RequestOptions) =>
    request<T>(endpoint, { ...options, method: "GET" }),

  post: <T>(endpoint: string, body?: any, options?: RequestOptions) =>
    request<T>(endpoint, {
      ...options,
      method: "POST",
      body: body instanceof FormData ? body : body !== undefined ? JSON.stringify(body) : undefined,
    }),

  put: <T>(endpoint: string, body?: any, options?: RequestOptions) =>
    request<T>(endpoint, {
      ...options,
      method: "PUT",
      body: body instanceof FormData ? body : body !== undefined ? JSON.stringify(body) : undefined,
    }),

  patch: <T>(endpoint: string, body?: any, options?: RequestOptions) =>
    request<T>(endpoint, {
      ...options,
      method: "PATCH",
      body: body instanceof FormData ? body : body !== undefined ? JSON.stringify(body) : undefined,
    }),

  delete: <T>(endpoint: string, options?: RequestOptions) =>
    request<T>(endpoint, { ...options, method: "DELETE" }),
};
