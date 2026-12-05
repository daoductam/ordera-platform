import React, { useRef, useState } from "react";
import { toE164Phone, toIsoDate } from "@/lib/utils";
import type { AuthScreenState, OtpChannel, RegisterFormData } from "@/types/auth";
import { DEFAULT_REGISTER_FORM } from "@/mock/authMock";
import { DrawerMenu } from "@/components/auth/DrawerMenu";
import { LoginView } from "@/components/auth/LoginView";
import { RegisterView } from "@/components/auth/RegisterView";
import { OtpVerificationModal } from "@/components/auth/OtpVerificationModal";
import { NewAccountView } from "@/components/auth/NewAccountView";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";

export const AuthFlowPage: React.FC = () => {
  const {
    user,
    isAuthenticated,
    sendLoginOtp,
    verifyLoginOtp,
    sendRegisterOtp,
    verifyRegisterOtp,
  } = useAuth();

  const [screenState, setScreenState] = useState<AuthScreenState>(
    isAuthenticated ? "DRAWER_LOGGED_IN" : "DRAWER_GUEST"
  );
  const [loginPhone, setLoginPhone] = useState("+4791285249");
  const [otpChannel, setOtpChannel] = useState<OtpChannel>("SMS");
  const [registerData, setRegisterData] = useState<RegisterFormData>(DEFAULT_REGISTER_FORM);
  const navigate = useNavigate();
  const isProfileCompleteRef = useRef(true);

  // Navigation handlers
  const handleGoToLogin = () => setScreenState("LOGIN");
  const handleGoToRegister = () => setScreenState("REGISTER_EMPTY");
  const handleGoToProfile = () => setScreenState("NEW_ACCOUNT");

  const isRegisterFlow =
    screenState === "CHANNEL_SELECT" ||
    screenState === "REGISTER_FILLED" ||
    screenState === "REGISTER_EMPTY";

  // Payload khớp BE SendRegisterOtpRequest / VerifyRegisterOtpRequest
  const buildRegisterPayload = (data: RegisterFormData) => ({
    fullName: data.name,
    phoneNumber: toE164Phone(data.phone),
    email: data.email,
    dateOfBirth: toIsoDate(data.dob),
  });

  const handleGetLoginCode = async (phone: string) => {
    const cleanPhone = toE164Phone(phone);
    setLoginPhone(cleanPhone);
    const result = await sendLoginOtp(cleanPhone);
    if (result !== true) {
      alert(result);
      return;
    }
    setScreenState("OTP_FILLED"); // Modal opens
  };

  // Figma 03.02 -> 03.03: Next chỉ mở popup chọn kênh, chưa gửi OTP
  const handleRegisterNext = (data: RegisterFormData) => {
    setRegisterData(data);
    setScreenState("CHANNEL_SELECT");
  };

  // Figma 03.04: bấm [Getcode] sau khi đã chọn kênh -> gửi OTP qua đúng kênh
  const handleRequestRegisterCode = (channel: OtpChannel) =>
    sendRegisterOtp({ ...buildRegisterPayload(registerData), channel });

  const handleVerifyOtp = async (code: string): Promise<true | string> => {
    if (isRegisterFlow) {
      return verifyRegisterOtp({ ...buildRegisterPayload(registerData), otpCode: code });
    }
    const result = await verifyLoginOtp(loginPhone, code);
    if (!result.success) return result.message;
    isProfileCompleteRef.current = result.isProfileComplete;
    return true;
  };

  const handleVerificationSuccess = () => {
    if (isRegisterFlow) {
      setScreenState("NEW_ACCOUNT"); // 03.10
      return;
    }
    // Figma 02.07: hồ sơ đủ -> 04.03, thiếu -> 04.04
    navigate(isProfileCompleteRef.current ? "/account" : "/account?view=update-profile");
  };

  return (
    <div className="min-h-screen bg-slate-900 flex flex-col justify-start">
      {/* RENDER MÀN HÌNH TƯƠNG ỨNG FIGMA */}
      <div className="flex-1 flex justify-center bg-slate-900">
        <div className="w-full max-w-md bg-white min-h-screen relative shadow-2xl">
          {/* 1. Màn hình 02.01 & 02.02: Drawer Menu */}
          {(screenState === "DRAWER_GUEST" || screenState === "DRAWER_LOGGED_IN") && (
            <DrawerMenu
              isOpen={true}
              onClose={() => navigate("/")}
              isLoggedIn={isAuthenticated}
              onGoToLogin={handleGoToLogin}
              onGoToRegister={handleGoToRegister}
              onGoToProfile={handleGoToProfile}
              onSeeAllShop={() => navigate("/")}
            />
          )}

          {/* 2. Màn hình 02.03: Log In */}
          {screenState === "LOGIN" && (
            <LoginView
              onBack={() => setScreenState("DRAWER_GUEST")}
              onGetCode={handleGetLoginCode}
              onGoToSignUp={handleGoToRegister}
              initialPhone="91285249"
            />
          )}

          {/* 3. Màn hình 03.01 & 03.02: Register Account */}
          {(screenState === "REGISTER_EMPTY" || screenState === "REGISTER_FILLED") && (
            <RegisterView
              onBack={() => setScreenState("LOGIN")}
              onNext={handleRegisterNext}
              onGoToSignIn={handleGoToLogin}
              initialData={screenState === "REGISTER_FILLED" ? DEFAULT_REGISTER_FORM : {}}
            />
          )}

          {/* 4. Màn hình 03.10: Tài khoản mới (New Member Dashboard) */}
          {screenState === "NEW_ACCOUNT" && (
            <NewAccountView
              user={user}
              onBack={() => setScreenState("DRAWER_LOGGED_IN")}
              onGoToVouchers={() => navigate("/rewards")}
              onGoToOrders={() => navigate("/cart")}
            />
          )}

          {/* 5. Modals OTP (02.04 - 02.07 & 03.03 - 03.09) */}
          {(screenState === "OTP_EMPTY" ||
            screenState === "OTP_FILLED" ||
            screenState === "CHANNEL_SELECT") && (
            <OtpVerificationModal
              isOpen={true}
              onClose={() => {
                if (screenState === "CHANNEL_SELECT") {
                  setScreenState("REGISTER_FILLED");
                } else {
                  setScreenState("LOGIN");
                }
              }}
              channel={otpChannel}
              onChangeChannel={(ch) => setOtpChannel(ch)}
              recipientText={
                !isRegisterFlow
                  ? loginPhone
                  : otpChannel === "SMS"
                    ? toE164Phone(registerData.phone)
                    : registerData.email
              }
              showChannelSelectFirst={screenState === "CHANNEL_SELECT"}
              onRequestCode={isRegisterFlow ? handleRequestRegisterCode : undefined}
              onVerifyOtp={handleVerifyOtp}
              onVerificationSuccess={handleVerificationSuccess}
            />
          )}
        </div>
      </div>
    </div>
  );
};

