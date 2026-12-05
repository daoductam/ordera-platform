import React, { useState, useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import type { MemberProfile, MemberTierName } from "@/types/profile";
import { AccountOverview } from "@/components/profile/AccountOverview";
import { ProfileDetailView } from "@/components/profile/ProfileDetailView";
import { EditProfileDrawer } from "@/components/profile/EditProfileDrawer";
import { UpdateProfileView } from "@/components/profile/UpdateProfileView";
import { ExtendedAccountDrawer } from "@/components/profile/ExtendedAccountDrawer";
import { TierDetailModal } from "@/components/profile/TierDetailModal";
import { NotificationListView } from "@/components/notifications/NotificationListView";
import { NotificationDetailModal } from "@/components/notifications/NotificationDetailModal";
import { useAuth } from "@/context/AuthContext";
import { apiService } from "@/services/apiService";
import { toDisplayDate } from "@/lib/utils";

export const AccountPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, isAuthenticated, logout, refreshProfile } = useAuth();

  const [profile, setProfile] = useState<MemberProfile>({
    id: user.id || "",
    name: user.name || "Member",
    phone: user.phone || "",
    email: user.email || "",
    tier: (user.tierName as MemberTierName) || "New",
    currentPoints: user.currentPoints ?? 0,
    lifetimePoints: user.lifetimePoints ?? 0,
    nextTierPointsNeeded: 200,
    nextTierName: "Silver",
    voucherCount: 0,
    giftCount: 0,
    ordersCount: 0,
    unreadNotificationsCount: 0,
  });

  useEffect(() => {
    if (!isAuthenticated) return;

    let isMounted = true;
    const loadProfile = async () => {
      try {
        const [profileRes, summaryRes] = await Promise.allSettled([
          apiService.getProfile(),
          apiService.getRewardsSummary(),
        ]);

        if (!isMounted) return;

        if (profileRes.status === "fulfilled" && profileRes.value.success) {
          const d = profileRes.value.data;
          setProfile((prev) => ({
            ...prev,
            id: d.userId || d.id,
            name: d.fullName,
            phone: d.phone || prev.phone,
            email: d.email || "",
            dateOfBirth: toDisplayDate(d.dob),
            avatarUrl: d.avatarUrl,
            currentPoints: d.currentPoints,
            lifetimePoints: d.lifetimePoints,
            tier: (d.tier?.name as MemberTierName) || prev.tier,
            nextTierPointsNeeded: d.nextTier?.pointsRemaining ?? 0,
            nextTierName: (d.nextTier?.name as MemberTierName) || prev.tier,
            voucherCount: d.counters?.activeVouchersCount ?? prev.voucherCount,
            giftCount: d.counters?.availableGiftsCount ?? prev.giftCount,
            ordersCount: d.counters?.activeOrdersCount ?? prev.ordersCount,
            unreadNotificationsCount:
              d.counters?.unreadNotificationsCount ?? prev.unreadNotificationsCount,
            hasMissingPointsNotice: d.hasMissingPointsNotice,
          }));
          if (!d.fullName || !d.email) {
            setViewMode("updateProfile");
          }
        }

        // BE RewardsSummaryResponse: activeVouchersCount, availableGiftsCount
        if (summaryRes.status === "fulfilled" && summaryRes.value.success) {
          const s = summaryRes.value.data;
          setProfile((prev) => ({
            ...prev,
            voucherCount: s?.activeVouchersCount ?? prev.voucherCount,
            giftCount: s?.availableGiftsCount ?? prev.giftCount,
          }));
        }
      } catch (err) {
        console.warn("[AccountPage] loadProfile error:", err);
      }
    };

    loadProfile();
    return () => {
      isMounted = false;
    };
  }, [isAuthenticated]);

  // Màn hình view chính đang hiển thị
  const [viewMode, setViewMode] = useState<
    "overview" | "profileDetail" | "updateProfile" | "notifications"
  >(() => (searchParams.get("view") === "update-profile" ? "updateProfile" : "overview"));

  // Modals & Drawers
  const [isEditDrawerOpen, setIsEditDrawerOpen] = useState(false);
  const [isExtendedMenuOpen, setIsExtendedMenuOpen] = useState(false);
  const [isTierModalOpen, setIsTierModalOpen] = useState(false);
  const [selectedTierForModal, setSelectedTierForModal] = useState<MemberTierName>("New");
  const [isMissingPointsModalOpen, setIsMissingPointsModalOpen] = useState(false);

  // Giao diện Khách chưa đăng nhập
  if (!isAuthenticated) {
    return (
      <div className="bg-slate-900 min-h-screen flex flex-col items-center">
        <div className="w-full max-w-md bg-white min-h-screen relative shadow-2xl p-6 flex flex-col justify-between">
          <div className="space-y-6 pt-4">
            <div className="flex items-center justify-between">
              <h1 className="text-xl font-black text-slate-900">Tài khoản thành viên</h1>
            </div>

            <div className="bg-gradient-to-br from-amber-50 to-orange-50 rounded-3xl p-6 border border-amber-200 text-center space-y-4 shadow-sm">
              <div className="w-20 h-20 bg-amber-500 rounded-full mx-auto flex items-center justify-center text-white text-3xl shadow-lg shadow-amber-500/30">
                👤
              </div>
              <div>
                <h2 className="text-lg font-black text-slate-900">Bạn chưa đăng nhập</h2>
                <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                  Đăng nhập để xem điểm thưởng thực tế, tích lũy điểm khi gọi món và tận hưởng ưu đãi 6 hạng thẻ thành viên Ordera.
                </p>
              </div>
              <button
                onClick={() => navigate("/auth")}
                className="w-full py-3.5 bg-amber-500 hover:bg-amber-600 text-slate-950 font-black rounded-2xl text-sm transition-all shadow-md active:scale-95"
              >
                Đăng nhập / Đăng ký ngay
              </button>
            </div>

            <div className="space-y-2.5 pt-2">
              <div
                className="p-4 bg-slate-50 hover:bg-slate-100 rounded-2xl flex items-center justify-between text-xs text-slate-700 font-bold cursor-pointer transition-all border border-slate-100"
                onClick={() => navigate("/")}
              >
                <span>🍣 Khám phá thực đơn cửa hàng</span>
                <span>→</span>
              </div>
              <div
                className="p-4 bg-slate-50 hover:bg-slate-100 rounded-2xl flex items-center justify-between text-xs text-slate-700 font-bold cursor-pointer transition-all border border-slate-100"
                onClick={() => navigate("/tier")}
              >
                <span>⭐ Xem đặc quyền 6 hạng thẻ</span>
                <span>→</span>
              </div>
              <div
                className="p-4 bg-slate-50 hover:bg-slate-100 rounded-2xl flex items-center justify-between text-xs text-slate-700 font-bold cursor-pointer transition-all border border-slate-100"
                onClick={() => navigate("/rewards")}
              >
                <span>🎁 Kho quà tặng & Voucher đổi điểm</span>
                <span>→</span>
              </div>
            </div>
          </div>

          <div className="text-center text-[11px] text-slate-400 pb-20 font-medium">
            Ordera Multi-Tenant Loyalty Platform © 2026
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-slate-900 min-h-screen flex flex-col items-center">
      <div className="w-full max-w-md bg-white min-h-screen relative shadow-2xl">
        {/* VIEW 1: TỔNG QUAN TÀI KHOẢN (Figma 04.01, 04.02, 04.03, 05.01) */}
        {viewMode === "overview" && (
          <AccountOverview
            profile={profile}
            onBack={() => navigate("/")}
            onOpenNotifications={() => setViewMode("notifications")}
            onOpenProfileDetail={() => setViewMode("profileDetail")}
            onOpenVouchers={() => navigate("/rewards")}
            onOpenGifts={() => navigate("/rewards")}
            onOpenOrders={() => navigate("/orders")}
            onOpenTierModal={(tier) => {
              setSelectedTierForModal(tier);
              setIsTierModalOpen(true);
            }}
            onSelectTier={(tier) => {
              setSelectedTierForModal(tier);
            }}
            onLearnMoreMissingPoints={() => setIsMissingPointsModalOpen(true)}
            onLogout={async () => {
              await logout();
              navigate("/auth");
            }}
          />
        )}

        {/* VIEW 2: CHI TIẾT HỒ SƠ (Figma 04.07) */}
        {viewMode === "profileDetail" && (
          <ProfileDetailView
            profile={profile}
            onBack={() => setViewMode("overview")}
            onEdit={() => setIsEditDrawerOpen(true)}
          />
        )}

        {/* VIEW 3: BỔ SUNG THÔNG TIN (Figma 04.04) */}
        {viewMode === "updateProfile" && (
          <UpdateProfileView
            initial={{
              name: profile.name,
              email: profile.email,
              phone: profile.phone || user.phone,
              dateOfBirth: profile.dateOfBirth,
            }}
            onBack={() => setViewMode("overview")}
            onSave={async (updated) => {
              try {
                await apiService.completeProfile({
                  fullName: updated.name,
                  email: updated.email,
                  dateOfBirth: updated.dateOfBirth,
                });
                setProfile((prev) => ({
                  ...prev,
                  name: updated.name,
                  email: updated.email,
                  dateOfBirth: updated.dateOfBirth,
                }));
                await refreshProfile();
                setViewMode("overview");
                return true;
              } catch (err) {
                alert(err instanceof Error ? err.message : "Cập nhật hồ sơ thất bại");
                return false;
              }
            }}
          />
        )}

        {/* VIEW 4: DANH SÁCH THÔNG BÁO (Figma 05.02) */}
        {viewMode === "notifications" && (
          <NotificationListView
            onBack={() => setViewMode("overview")}
            onSelectNotification={() => setIsMissingPointsModalOpen(true)}
            onOpenSupportModal={() => setIsMissingPointsModalOpen(true)}
          />
        )}

        {/* DRAWER CHỈNH SỬA HỒ SƠ (Figma 04.08 & 04.09) */}
        <EditProfileDrawer
          isOpen={isEditDrawerOpen}
          profile={profile}
          onClose={() => setIsEditDrawerOpen(false)}
          onSave={async (updated) => {
            try {
              await apiService.updateProfile({
                fullName: updated.name,
                email: updated.email,
                dateOfBirth: updated.dateOfBirth,
              });
              setProfile((prev) => ({
                ...prev,
                name: updated.name,
                email: updated.email,
                dateOfBirth: updated.dateOfBirth,
              }));
              await refreshProfile();
            } catch (err) {
              alert(err instanceof Error ? err.message : "Cập nhật hồ sơ thất bại");
            }
          }}
        />

        {/* DRAWER MENU MỞ RỘNG (Figma 04.06) */}
        <ExtendedAccountDrawer
          isOpen={isExtendedMenuOpen}
          profile={profile}
          onClose={() => setIsExtendedMenuOpen(false)}
          onOpenProfileDetail={() => setViewMode("profileDetail")}
          onOpenVouchers={() => navigate("/rewards")}
          onOpenGifts={() => navigate("/rewards")}
          onOpenOrders={() => navigate("/orders")}
          onLogout={async () => {
            await logout();
            navigate("/auth");
          }}
        />

        {/* MODAL CHI TIẾT 6 HẠNG THÀNH VIÊN (Figma 04.10 - 04.15) */}
        <TierDetailModal
          isOpen={isTierModalOpen}
          tier={selectedTierForModal}
          currentPoints={profile.currentPoints}
          onClose={() => setIsTierModalOpen(false)}
          onSelectTier={(newTier) => {
            setSelectedTierForModal(newTier);
          }}
        />

        {/* MODAL HỖ TRỢ THIẾU ĐIỂM (Figma 05.03) */}
        <NotificationDetailModal
          isOpen={isMissingPointsModalOpen}
          onClose={() => setIsMissingPointsModalOpen(false)}
        />
      </div>
    </div>
  );
};
