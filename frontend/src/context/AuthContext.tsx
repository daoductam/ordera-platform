import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import { apiClient } from "@/api/client";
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

interface AuthContextType {
  user: AuthUser;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;
  sendLoginOtp: (phoneNumber: string) => Promise<boolean>;
  verifyLoginOtp: (
    phoneNumber: string,
    otpCode: string
  ) => Promise<{ success: boolean; isProfileComplete: boolean }>;
  sendRegisterOtp: (
    channel: "SMS" | "EMAIL",
    recipient: string,
    fullName: string
  ) => Promise<boolean>;
  verifyRegisterOtp: (data: {
    channel: "SMS" | "EMAIL";
    recipient: string;
    otpCode: string;
    fullName: string;
  }) => Promise<boolean>;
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
  const sendLoginOtp = useCallback(async (phoneNumber: string): Promise<boolean> => {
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

      return Boolean(res.success);
    } catch (err: any) {
      setError(err.message || "Gửi mã OTP thất bại");
      return false;
    } finally {
      setIsLoading(false);
    }
  }, []);

  // 2. Verify Login OTP
  const verifyLoginOtp = useCallback(
    async (
      phoneNumber: string,
      otpCode: string
    ): Promise<{ success: boolean; isProfileComplete: boolean }> => {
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

          if (accessToken) {
            localStorage.setItem(STORAGE_KEYS.ACCESS_TOKEN, accessToken);
          }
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

        setError(res.message || "Xác thực OTP thất bại");
        return { success: false, isProfileComplete: false };
      } catch (err: any) {
        setError(err.message || "Xác thực OTP không thành công");
        return { success: false, isProfileComplete: false };
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  // 3. Send Register OTP
  const sendRegisterOtp = useCallback(
    async (channel: "SMS" | "EMAIL", recipient: string, fullName: string): Promise<boolean> => {
      setIsLoading(true);
      setError(null);
      try {
        const res = await apiClient.post<SendRegisterOtpResponseDto>(
          ENDPOINTS.AUTH.REGISTER_OTP_SEND,
          {
            channel,
            recipient,
            fullName,
          },
          { skipAuth: true }
        );
        return Boolean(res.success);
      } catch (err: any) {
        setError(err.message || "Gửi mã đăng ký OTP thất bại");
        return false;
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  // 4. Verify Register OTP
  const verifyRegisterOtp = useCallback(
    async (data: {
      channel: "SMS" | "EMAIL";
      recipient: string;
      otpCode: string;
      fullName: string;
    }): Promise<boolean> => {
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
            phone: apiUser.phoneNumber || (data.channel === "SMS" ? data.recipient : ""),
            email: apiUser.email || (data.channel === "EMAIL" ? data.recipient : ""),
            tierName: (apiUser.tierName as any) || "New",
            currentPoints: apiUser.currentPoints || 0,
            lifetimePoints: apiUser.lifetimePoints || 0,
            isLoggedIn: true,
          };

          setUser(newUser);
          return true;
        }

        setError(res.message || "Xác thực tài khoản mới không thành công");
        return false;
      } catch (err: any) {
        setError(err.message || "Xác thực đăng ký thất bại");
        return false;
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  // 5. Logout
  const logout = useCallback(async (): Promise<void> => {
    setIsLoading(true);
    try {
      await apiClient.post(ENDPOINTS.AUTH.LOGOUT, {});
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
