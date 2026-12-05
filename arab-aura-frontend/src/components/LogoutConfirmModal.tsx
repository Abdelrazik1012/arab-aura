import React, { useState, useEffect, useCallback } from "react";
import { useLanguage } from "../context/LanguageContext";
import { useTheme } from "../context/ThemeContext";
import { authService } from "../services/authService";
import { LogoutIcon } from "./Icons";

interface LogoutRequestDetail {
  onConfirm?: () => void;
}

declare global {
  interface Window {
    __auraLogoutModalMounted?: boolean;
  }
}

export const LogoutConfirmModal: React.FC = () => {
  const { lang } = useLanguage();
  const { isDarkMode } = useTheme();
  const isRtl = lang === "ar";

  const [isOpen, setIsOpen] = useState(false);
  const [pendingCallback, setPendingCallback] = useState<(() => void) | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  useEffect(() => {
    window.__auraLogoutModalMounted = true;

    const handleRequest = (event: Event) => {
      const detail = (event as CustomEvent<LogoutRequestDetail>).detail;
      setPendingCallback(() => detail?.onConfirm || null);
      setIsOpen(true);
    };

    window.addEventListener("aura-request-logout", handleRequest);
    return () => {
      window.__auraLogoutModalMounted = false;
      window.removeEventListener("aura-request-logout", handleRequest);
    };
  }, []);

  const handleCancel = useCallback(() => {
    setIsOpen(false);
    setPendingCallback(null);
  }, []);

  const handleConfirm = useCallback(() => {
    setIsOpen(false);
    authService.logout();
    if (pendingCallback) {
      pendingCallback();
    }
    setPendingCallback(null);
    setToastMsg(
      isRtl
        ? "تم تسجيل الخروج من حسابك بنجاح"
        : "You have been signed out safely",
    );
    window.setTimeout(() => setToastMsg(null), 3000);
  }, [pendingCallback, isRtl]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") handleCancel();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, handleCancel]);

  const isAdminSession = localStorage.getItem("original_admin") === "true";
  const currentName = localStorage.getItem("user_name") || "";
  const currentEmail = localStorage.getItem("user_email") || "";

  return (
    <>
      {isOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="logout-modal-title"
          dir={isRtl ? "rtl" : "ltr"}
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4 animate-fadeIn"
          onClick={handleCancel}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-md rounded-2xl border p-6 shadow-2xl transition-all ${
              isDarkMode
                ? "bg-slate-900 border-slate-700 text-white"
                : "bg-white border-slate-200 text-slate-900"
            }`}
          >
            <div className="flex items-center gap-3 mb-4">
              <div className="w-12 h-12 rounded-2xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center shrink-0">
                <LogoutIcon className="w-6 h-6 text-rose-500" />
              </div>
              <div>
                <h2
                  id="logout-modal-title"
                  className="text-lg font-black leading-tight"
                >
                  {isRtl ? "تأكيد تسجيل الخروج" : "Confirm Sign Out"}
                </h2>
                {(currentName || currentEmail) && (
                  <p className="text-xs opacity-65 mt-0.5 truncate max-w-[260px]">
                    {currentName || currentEmail}
                  </p>
                )}
              </div>
            </div>

            <p className="text-sm opacity-80 leading-relaxed mb-4">
              {isRtl
                ? "هل أنت متأكد من رغبتك في تسجيل الخروج من حسابك الآن؟ سيتم إنهاء الجلسة الحالية وحماية بياناتك."
                : "Are you sure you want to sign out now? Your active session will be safely terminated."}
            </p>

            {isAdminSession && (
              <div className="mb-4 px-3.5 py-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-500 text-xs font-bold">
                {isRtl
                  ? "⚠️ تنبيه: سيؤدي تسجيل الخروج إلى إغلاق وضع الأدمن (Role-Play) بالكامل."
                  : "⚠️ Notice: Signing out will completely close Admin Mode (Role-Play)."}
              </div>
            )}

            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={handleCancel}
                className={`flex-1 py-2.5 px-4 rounded-xl text-sm font-bold border transition cursor-pointer ${
                  isDarkMode
                    ? "bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200"
                    : "bg-slate-100 hover:bg-slate-200 border-slate-300 text-slate-700"
                }`}
              >
                {isRtl ? "إلغاء" : "Cancel"}
              </button>
              <button
                type="button"
                onClick={handleConfirm}
                className="flex-1 py-2.5 px-4 rounded-xl text-sm font-black bg-rose-600 hover:bg-rose-700 text-white shadow-lg shadow-rose-600/25 transition cursor-pointer"
              >
                {isRtl ? "نعم، تسجيل الخروج" : "Yes, Sign Out"}
              </button>
            </div>
          </div>
        </div>
      )}

      {toastMsg && (
        <div
          role="status"
          dir={isRtl ? "rtl" : "ltr"}
          className="fixed top-5 left-1/2 -translate-x-1/2 z-[10000] px-5 py-3 rounded-2xl bg-emerald-600 text-white text-sm font-bold shadow-2xl border border-emerald-400/40 flex items-center gap-2"
        >
          <span>✅</span>
          <span>{toastMsg}</span>
        </div>
      )}
    </>
  );
};

export default LogoutConfirmModal;
