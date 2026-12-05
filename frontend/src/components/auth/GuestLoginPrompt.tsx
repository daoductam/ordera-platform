import React from "react";
import { useNavigate } from "react-router-dom";
import { LogIn } from "lucide-react";

export interface GuestLoginPromptProps {
  title: string;
  description: string;
}

/**
 * Thẻ nhắc đăng nhập cho các màn chỉ dành cho hội viên (ví ưu đãi, lịch sử đơn...).
 * Khách vãng lai vẫn có thể quay lại đặt món mà không cần tài khoản.
 */
export const GuestLoginPrompt: React.FC<GuestLoginPromptProps> = ({ title, description }) => {
  const navigate = useNavigate();

  return (
    <section
      aria-label="Yêu cầu đăng nhập"
      className="bg-gradient-to-br from-amber-50 to-orange-50 rounded-3xl p-6 border border-amber-200 text-center space-y-4 shadow-sm"
    >
      <div className="w-14 h-14 bg-amber-500 rounded-full mx-auto flex items-center justify-center text-white shadow-lg shadow-amber-500/30">
        <LogIn className="w-6 h-6" />
      </div>
      <div>
        <h2 className="text-base font-black text-slate-900">{title}</h2>
        <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">{description}</p>
      </div>
      <button
        type="button"
        onClick={() => navigate("/auth")}
        className="w-full py-3 bg-amber-500 hover:bg-amber-600 text-slate-950 font-black rounded-2xl text-sm transition-all shadow-md active:scale-95"
      >
        Đăng nhập / Đăng ký
      </button>
      <button
        type="button"
        onClick={() => navigate("/")}
        className="w-full py-3 bg-white hover:bg-slate-50 text-slate-800 font-bold rounded-2xl text-sm border border-slate-200 transition-all active:scale-95"
      >
        Go to Shop
      </button>
    </section>
  );
};
