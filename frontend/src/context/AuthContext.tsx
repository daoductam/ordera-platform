import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import { apiClient } from "@/api/client";
import { ENDPOINTS, STORAGE_KEYS } from "@/constants/api.constants";
import type {
  SendOtpResponseDto,
  VerifyOtpResponseDto,
  SendRegisterOtpResponseDto,
  VerifyRegisterOtpResponseDto,
} from "@/types/api";
import type { AuthUser } from "@/types/auth";
import { MOCK_LOGGED_IN_USER, MOCK_GUEST_USER } from "@/mock/authMock";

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
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.USER_PROFILE);
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch {
        // Fallback
      }
    }
    // Check if token exists
    const token = localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN);
    if (token) {
      return MOCK_LOGGED_IN_USER;
    }
    return MOCK_GUEST_USER;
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

  // Listen to auth-expired event from apiClient
  useEffect(() => {
    const handleAuthExpired = (event: Event) => {
      const customEvent = event as CustomEvent<{ message: string }>;
      setUser(MOCK_GUEST_USER);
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
      console.warn("[Auth] API sendLoginOtp error, falling back to mock flow:", err.message);
      // Fallback: allow mock testing if backend offline
      return true;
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
            id: apiUser?.id || "u_david_001",
            name: apiUser?.fullName || "David Nguyen",
            phone: apiUser?.phoneNumber || phoneNumber,
            email: apiUser?.email || "david.nguyen@ordera.no",
            tierName: apiUser?.tierName || "Silver",
            currentPoints: apiUser?.currentPoints ?? 120,
            lifetimePoints: apiUser?.lifetimePoints ?? 300,
            isLoggedIn: true,
          };

          setUser(loggedInUser);
          return { success: true, isProfileComplete: Boolean(isProfileComplete) };
        }

        return { success: false, isProfileComplete: false };
      } catch (err: any) {
        console.warn("[Auth] API verifyLoginOtp error, falling back to mock flow:", err.message);
        // Fallback for demo when backend is offline
        const mockUser: AuthUser = {
          ...MOCK_LOGGED_IN_USER,
          phone: phoneNumber,
          isLoggedIn: true,
        };
        setUser(mockUser);
        localStorage.setItem(STORAGE_KEYS.ACCESS_TOKEN, "mock_token_" + Date.now());
        return { success: true, isProfileComplete: true };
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
        console.warn("[Auth] API sendRegisterOtp error, fallback to mock flow:", err.message);
        return true;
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
            tierName: apiUser.tierName || "New",
            currentPoints: apiUser.currentPoints || 0,
            lifetimePoints: apiUser.lifetimePoints || 0,
            isLoggedIn: true,
          };

          setUser(newUser);
          return true;
        }

        return false;
      } catch (err: any) {
        console.warn("[Auth] API verifyRegisterOtp error, fallback to mock flow:", err.message);
        const newUser: AuthUser = {
          id: `u_${Date.now()}`,
          name: data.fullName,
          phone: data.channel === "SMS" ? data.recipient : "+47 91285249",
          email: data.channel === "EMAIL" ? data.recipient : "user@ordera.no",
          tierName: "New",
          currentPoints: 0,
          lifetimePoints: 0,
          isLoggedIn: true,
        };
        setUser(newUser);
        localStorage.setItem(STORAGE_KEYS.ACCESS_TOKEN, "mock_token_" + Date.now());
        return true;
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
      setUser(MOCK_GUEST_USER);
      setIsLoading(false);
    }
  }, []);

  const updateUser = useCallback((updated: Partial<AuthUser>) => {
    setUser((prev) => ({ ...prev, ...updated }));
  }, []);

  return (
    <AuthContext.Provider
      value={{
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
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};
