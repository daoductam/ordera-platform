import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import { apiClient, ApiError } from "@/api/client";

const HTTP_TOO_MANY_REQUESTS = 429;
import { apiService } from "@/services/apiService";
import { ENDPOINTS, STORAGE_KEYS } from "@/constants/api.constants";
import type {
  SendOtpResponseDto,
  VerifyOtpResponseDto,
  SendRegisterOtpResponseDto,
  VerifyRegisterOtpResponseDto,
} from "@/types/api";
import type { AuthUser } from "@/types/auth";

export const EMPTY_GUEST_USER: AuthUser = {
  id: "",
  name: "Khách",
  phone: "",
  email: "",
  tierName: "New",
  currentPoints: 0,
  lifetimePoints: 0,
  isLoggedIn: false,
};

/** Khớp BE `SendRegisterOtpRequest` / `VerifyRegisterOtpRequest`. */
export interface RegisterOtpPayload {
  fullName: string;
  /** E.164, ví dụ +4797362748 */
  phoneNumber: string;
  email: string;
  /** ISO YYYY-MM-DD */
  dateOfBirth?: string;
}

export type VerifyLoginResult =
  | { success: true; isProfileComplete: boolean }
  | { success: false; message: string };

const errorMessageOf = (err: unknown, fallback: string): string =>
  err instanceof Error && err.message ? err.message : fallback;

interface AuthContextType {
  user: AuthUser;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;
  /** Trả về `true` hoặc thông báo lỗi từ backend. */
  sendLoginOtp: (phoneNumber: string) => Promise<true | string>;
  verifyLoginOtp: (phoneNumber: string, otpCode: string) => Promise<VerifyLoginResult>;
  sendRegisterOtp: (data: RegisterOtpPayload & { channel: "SMS" | "EMAIL" }) => Promise<true | string>;
  verifyRegisterOtp: (data: RegisterOtpPayload & { otpCode: string }) => Promise<true | string>;
  logout: () => Promise<void>;
  updateUser: (updatedUser: Partial<AuthUser>) => void;
  clearError: () => void;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.USER_PROFILE);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed && parsed.isLoggedIn) {
          return parsed;
        }
      } catch {
        // Ignored
      }
    }
    return EMPTY_GUEST_USER;
  });

  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const isAuthenticated = Boolean(user.isLoggedIn);

  // Sync user state to localStorage
  useEffect(() => {
    if (user.isLoggedIn) {
      localStorage.setItem(STORAGE_KEYS.USER_PROFILE, JSON.stringify(user));
    } else {
      localStorage.removeItem(STORAGE_KEYS.USER_PROFILE);
    }
  }, [user]);

  const refreshProfile = useCallback(async () => {
    const token = localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN);
    if (!token) {
      setUser(EMPTY_GUEST_USER);
      return;
    }

    try {
      const res = await apiService.getProfile();
      if (res.success && res.data) {
        const p = res.data;
        setUser({
          id: p.userId || p.id,
          name: p.fullName,
          phone: p.phone,
          email: p.email || "",
          tierName: (p.tier?.name as any) || "New",
          currentPoints: p.currentPoints,
          lifetimePoints: p.lifetimePoints,
          isLoggedIn: true,
        });
      }
    } catch {
      // Token expired or invalid
      localStorage.removeItem(STORAGE_KEYS.ACCESS_TOKEN);
      localStorage.removeItem(STORAGE_KEYS.REFRESH_TOKEN);
      localStorage.removeItem(STORAGE_KEYS.USER_PROFILE);
      setUser(EMPTY_GUEST_USER);
    }
  }, []);

  // Check login on startup
  useEffect(() => {
    refreshProfile();
  }, [refreshProfile]);

  // Listen to auth-expired event from apiClient
  useEffect(() => {
    const handleAuthExpired = (event: Event) => {
      const customEvent = event as CustomEvent<{ message: string }>;
      setUser(EMPTY_GUEST_USER);
      setError(customEvent.detail?.message || "Phiên đăng nhập đã hết hạn");
    };

    window.addEventListener("ordera:auth-expired", handleAuthExpired);
    return () => window.removeEventListener("ordera:auth-expired", handleAuthExpired);
  }, []);

  const clearError = () => setError(null);

  // 1. Send Login OTP
  const sendLoginOtp = useCallback(async (phoneNumber: string): Promise<true | string> => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await apiClient.post<SendOtpResponseDto>(
        ENDPOINTS.AUTH.LOGIN_OTP_SEND,
        {
          channel: "SMS",
          phoneNumber,
        },
        { skipAuth: true }
      );

      return res.success ? true : res.message || "Gửi mã OTP thất bại";
    } catch (err) {
      // 429 OTP_COOLDOWN: mã trước đó vẫn còn hiệu lực -> cho phép nhập mã đã nhận
      if (err instanceof ApiError && err.status === HTTP_TOO_MANY_REQUESTS) {
        return true;
      }
      const message = errorMessageOf(err, "Gửi mã OTP thất bại");
      setError(message);
      return message;
    } finally {
      setIsLoading(false);
    }
  }, []);

  // 2. Verify Login OTP
  const verifyLoginOtp = useCallback(
    async (phoneNumber: string, otpCode: string): Promise<VerifyLoginResult> => {
      setIsLoading(true);
      setError(null);
      try {
        const res = await apiClient.post<VerifyOtpResponseDto>(
          ENDPOINTS.AUTH.LOGIN_OTP_VERIFY,
          {
            phoneNumber,
            otpCode,
          },
          { skipAuth: true }
        );

        if (res.success && res.data) {
          const { accessToken, refreshToken, isProfileComplete, user: apiUser } = res.data;

          // BE chưa cấp JWT cho SĐT chưa có tài khoản (chỉ trả tempAuthToken giả).
          // Không đánh dấu đăng nhập khi không có accessToken, tránh mọi API sau đó 401.
          if (!accessToken) {
            const message =
              "Số điện thoại chưa có tài khoản thành viên. Vui lòng đăng ký (Sign up) để tiếp tục.";
            setError(message);
            return { success: false, message };
          }

          localStorage.setItem(STORAGE_KEYS.ACCESS_TOKEN, accessToken);
          if (refreshToken) {
            localStorage.setItem(STORAGE_KEYS.REFRESH_TOKEN, refreshToken);
          }

          const loggedInUser: AuthUser = {
            id: apiUser?.id || "",
            name: apiUser?.fullName || "Member",
            phone: apiUser?.phoneNumber || phoneNumber,
            email: apiUser?.email || "",
            tierName: (apiUser?.tierName as any) || "New",
            currentPoints: apiUser?.currentPoints ?? 0,
            lifetimePoints: apiUser?.lifetimePoints ?? 0,
            isLoggedIn: true,
          };

          setUser(loggedInUser);
          return { success: true, isProfileComplete: Boolean(isProfileComplete) };
        }

        const message = res.message || "Xác thực OTP thất bại";
        setError(message);
        return { success: false, message };
      } catch (err) {
        const message = errorMessageOf(err, "Xác thực OTP không thành công");
        setError(message);
        return { success: false, message };
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  // 3. Send Register OTP — BE SendRegisterOtpRequest {channel, phoneNumber, email, fullName, dateOfBirth}
  const sendRegisterOtp = useCallback(
    async (data: RegisterOtpPayload & { channel: "SMS" | "EMAIL" }): Promise<true | string> => {
      setIsLoading(true);
      setError(null);
      try {
        const res = await apiClient.post<SendRegisterOtpResponseDto>(
          ENDPOINTS.AUTH.REGISTER_OTP_SEND,
          data,
          { skipAuth: true }
        );
        return res.success ? true : res.message || "Gửi mã đăng ký OTP thất bại";
      } catch (err) {
        const message = errorMessageOf(err, "Gửi mã đăng ký OTP thất bại");
        setError(message);
        return message;
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  // 4. Verify Register OTP — BE VerifyRegisterOtpRequest {phoneNumber, email, fullName, dateOfBirth, otpCode}
  const verifyRegisterOtp = useCallback(
    async (data: RegisterOtpPayload & { otpCode: string }): Promise<true | string> => {
      setIsLoading(true);
      setError(null);
      try {
        const res = await apiClient.post<VerifyRegisterOtpResponseDto>(
          ENDPOINTS.AUTH.REGISTER_OTP_VERIFY,
          data,
          { skipAuth: true }
        );

        if (res.success && res.data) {
          const { accessToken, refreshToken, user: apiUser } = res.data;

          if (accessToken) {
            localStorage.setItem(STORAGE_KEYS.ACCESS_TOKEN, accessToken);
          }
          if (refreshToken) {
            localStorage.setItem(STORAGE_KEYS.REFRESH_TOKEN, refreshToken);
          }

          const newUser: AuthUser = {
            id: apiUser.id,
            name: apiUser.fullName || data.fullName,
            phone: apiUser.phoneNumber || data.phoneNumber,
            email: apiUser.email || data.email,
            tierName: (apiUser.tierName as any) || "New",
            currentPoints: apiUser.currentPoints || 0,
            lifetimePoints: apiUser.lifetimePoints || 0,
            isLoggedIn: true,
          };

          setUser(newUser);
          return true;
        }

        const message = res.message || "Xác thực tài khoản mới không thành công";
        setError(message);
        return message;
      } catch (err) {
        const message = errorMessageOf(err, "Xác thực đăng ký thất bại");
        setError(message);
        return message;
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  // 5. Logout — gửi refreshToken để BE thu hồi cả refresh token
  const logout = useCallback(async (): Promise<void> => {
    setIsLoading(true);
    try {
      const refreshToken = localStorage.getItem(STORAGE_KEYS.REFRESH_TOKEN) || undefined;
      await apiClient.post(ENDPOINTS.AUTH.LOGOUT, { refreshToken });
    } catch (err) {
      console.warn("[Auth] Logout request warning:", err);
    } finally {
      localStorage.removeItem(STORAGE_KEYS.ACCESS_TOKEN);
      localStorage.removeItem(STORAGE_KEYS.REFRESH_TOKEN);
      localStorage.removeItem(STORAGE_KEYS.USER_PROFILE);
      setUser(EMPTY_GUEST_USER);
      setIsLoading(false);
    }
  }, []);

  const updateUser = useCallback((updated: Partial<AuthUser>) => {
    setUser((prev) => ({ ...prev, ...updated }));
  }, []);

  const value = {
    user,
    isAuthenticated,
    isLoading,
    error,
    sendLoginOtp,
    verifyLoginOtp,
    sendRegisterOtp,
    verifyRegisterOtp,
    logout,
    updateUser,
    clearError,
    refreshProfile,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};
