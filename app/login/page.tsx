"use client";

import {
  Suspense,
  useEffect,
  useRef,
  useState,
  useTransition,
} from "react";
import { useSearchParams } from "next/navigation";
import { loginWithPin } from "@/actions/auth";
import {
  Lock,
  AlertCircle,
  Loader2,
  Delete,
  Eye,
  EyeOff,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import { APP_CONFIG } from "@/lib/appConfig";

const PIN_LENGTH = 6;

function PinLoginForm() {
  const searchParams = useSearchParams();
  const redirectTo = searchParams.get("redirect") || "/admin";

  const [digits, setDigits] = useState<string[]>(Array(PIN_LENGTH).fill(""));
  const [showDigits, setShowDigits] = useState(false);
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    inputRefs.current[0]?.focus();
  }, []);

  const submitPin = (pinValue: string) => {
    if (pinValue.length !== PIN_LENGTH || isPending) return;
    setError("");

    startTransition(async () => {
      const result = await loginWithPin(pinValue, redirectTo);
      if (result && !result.success) {
        setError(result.error || "Mã PIN không chính xác");
        toast.error(result.error || "Mã PIN không chính xác");
        setDigits(Array(PIN_LENGTH).fill(""));
        setTimeout(() => {
          inputRefs.current[0]?.focus();
        }, 50);
      }
    });
  };

  const handleDigitChange = (index: number, rawValue: string) => {
    const cleaned = rawValue.replace(/\D/g, "");
    if (!cleaned) {
      const next = [...digits];
      next[index] = "";
      setDigits(next);
      return;
    }

    // Hỗ trợ dán nhiều số cùng lúc
    if (cleaned.length > 1) {
      const next = [...digits];
      for (let i = 0; i < cleaned.length && index + i < PIN_LENGTH; i++) {
        next[index + i] = cleaned[i];
      }
      setDigits(next);
      const nextFocus = Math.min(index + cleaned.length, PIN_LENGTH - 1);
      inputRefs.current[nextFocus]?.focus();

      const fullPin = next.join("");
      if (fullPin.length === PIN_LENGTH) {
        submitPin(fullPin);
      }
      return;
    }

    const next = [...digits];
    next[index] = cleaned;
    setDigits(next);
    setError("");

    if (index < PIN_LENGTH - 1) {
      inputRefs.current[index + 1]?.focus();
    } else {
      submitPin(next.join(""));
    }
  };

  const handleKeyDown = (
    index: number,
    e: React.KeyboardEvent<HTMLInputElement>,
  ) => {
    if (e.key === "Backspace") {
      if (digits[index]) {
        const next = [...digits];
        next[index] = "";
        setDigits(next);
      } else if (index > 0) {
        const next = [...digits];
        next[index - 1] = "";
        setDigits(next);
        inputRefs.current[index - 1]?.focus();
      }
    } else if (e.key === "ArrowLeft" && index > 0) {
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === "ArrowRight" && index < PIN_LENGTH - 1) {
      inputRefs.current[index + 1]?.focus();
    } else if (e.key === "Enter") {
      const fullPin = digits.join("");
      if (fullPin.length === PIN_LENGTH) {
        submitPin(fullPin);
      }
    }
  };

  const handleKeypadPress = (num: string) => {
    if (isPending) return;
    const firstEmptyIndex = digits.findIndex((d) => !d);
    if (firstEmptyIndex === -1) return;
    handleDigitChange(firstEmptyIndex, num);
  };

  const handleKeypadBackspace = () => {
    if (isPending) return;
    for (let i = PIN_LENGTH - 1; i >= 0; i--) {
      if (digits[i]) {
        const next = [...digits];
        next[i] = "";
        setDigits(next);
        inputRefs.current[i]?.focus();
        break;
      }
    }
  };

  const handleClear = () => {
    if (isPending) return;
    setDigits(Array(PIN_LENGTH).fill(""));
    setError("");
    inputRefs.current[0]?.focus();
  };

  const fullPin = digits.join("");

  return (
    <div className="min-h-screen bg-gradient-to-br from-emerald-50 via-white to-sky-50 flex items-center justify-center p-4">
      <div className="max-w-md w-full">
        {/* Brand Header */}
        <div className="text-center mb-7">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-gradient-to-br from-emerald-600 to-teal-600 rounded-2xl shadow-lg shadow-emerald-600/20 mb-4">
            <ShieldCheck className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 mb-1">
            {APP_CONFIG.shopName}
          </h1>
          <p className="text-gray-600 text-sm font-medium">
            Nhập mã PIN 6 số để vào trang quản trị
          </p>
        </div>

        {/* PIN Card */}
        <div className="bg-white rounded-2xl shadow-xl border border-gray-100 p-6 sm:p-8">
          {error && (
            <div className="flex items-start gap-3 p-3.5 mb-5 bg-red-50 border border-red-200 rounded-xl">
              <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="text-sm font-semibold text-red-900">
                  Xác thực thất bại
                </p>
                <p className="text-xs text-red-700 mt-0.5">{error}</p>
              </div>
            </div>
          )}

          {/* 6-digit OTP inputs */}
          <div className="flex items-center justify-between gap-2 sm:gap-3 mb-4">
            {digits.map((digit, index) => (
              <input
                key={index}
                ref={(el) => {
                  inputRefs.current[index] = el;
                }}
                type={showDigits ? "text" : "password"}
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={PIN_LENGTH}
                value={digit}
                disabled={isPending}
                aria-label={`Mã PIN số ${index + 1}`}
                onChange={(e) => handleDigitChange(index, e.target.value)}
                onKeyDown={(e) => handleKeyDown(index, e)}
                className={`w-11 h-14 sm:w-13 sm:h-15 text-center text-2xl font-bold rounded-xl border-2 transition-all outline-none ${
                  error
                    ? "border-red-400 bg-red-50/40 text-red-700"
                    : digit
                      ? "border-emerald-500 bg-emerald-50/40 text-gray-900"
                      : "border-gray-300 bg-gray-50/50 text-gray-900"
                } focus:border-emerald-600 focus:ring-4 focus:ring-emerald-100 disabled:opacity-50`}
              />
            ))}
          </div>

          <div className="flex items-center justify-between mb-6 text-xs text-gray-500">
            <button
              type="button"
              onClick={() => setShowDigits((prev) => !prev)}
              className="inline-flex items-center gap-1.5 text-gray-600 hover:text-gray-900 font-medium cursor-pointer"
            >
              {showDigits ? (
                <>
                  <EyeOff className="w-3.5 h-3.5" /> Ẩn mã PIN
                </>
              ) : (
                <>
                  <Eye className="w-3.5 h-3.5" /> Hiện mã PIN
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleClear}
              className="text-gray-500 hover:text-gray-800 font-medium cursor-pointer"
            >
              Nhập lại
            </button>
          </div>

          {/* Bàn phím số chạm nhanh cho điện thoại / tablet */}
          <div className="grid grid-cols-3 gap-2.5 mb-5">
            {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((num) => (
              <button
                key={num}
                type="button"
                disabled={isPending}
                onClick={() => handleKeypadPress(num)}
                className="h-12 rounded-xl bg-gray-50 hover:bg-emerald-50 active:scale-95 border border-gray-200 text-lg font-semibold text-gray-800 transition-all cursor-pointer disabled:opacity-50"
              >
                {num}
              </button>
            ))}
            <button
              type="button"
              disabled={isPending}
              onClick={handleClear}
              className="h-12 rounded-xl bg-gray-50 hover:bg-gray-100 active:scale-95 border border-gray-200 text-xs font-semibold text-gray-600 transition-all cursor-pointer disabled:opacity-50"
            >
              Xóa hết
            </button>
            <button
              type="button"
              disabled={isPending}
              onClick={() => handleKeypadPress("0")}
              className="h-12 rounded-xl bg-gray-50 hover:bg-emerald-50 active:scale-95 border border-gray-200 text-lg font-semibold text-gray-800 transition-all cursor-pointer disabled:opacity-50"
            >
              0
            </button>
            <button
              type="button"
              disabled={isPending}
              onClick={handleKeypadBackspace}
              aria-label="Xóa một số"
              className="h-12 rounded-xl bg-gray-50 hover:bg-red-50 active:scale-95 border border-gray-200 flex items-center justify-center text-gray-700 hover:text-red-600 transition-all cursor-pointer disabled:opacity-50"
            >
              <Delete className="w-5 h-5" />
            </button>
          </div>

          <button
            type="button"
            disabled={isPending || fullPin.length !== PIN_LENGTH}
            onClick={() => submitPin(fullPin)}
            className="w-full flex items-center justify-center gap-2 py-3 px-4 bg-gradient-to-r from-emerald-600 to-teal-600 text-white font-semibold rounded-xl hover:from-emerald-700 hover:to-teal-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2 transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-emerald-600/25 cursor-pointer"
          >
            {isPending ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                Đang xác thực...
              </>
            ) : (
              <>
                <Lock className="w-4 h-4" />
                Mở khóa trang quản trị
              </>
            )}
          </button>

          <p className="text-center text-xs text-gray-400 mt-5">
            Phiên đăng nhập tự động lưu trong 30 ngày trên thiết bị này
          </p>
        </div>

        <p className="text-center text-xs text-gray-500 mt-5">
          {APP_CONFIG.shopName} © {new Date().getFullYear()}
        </p>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-emerald-50">
          <Loader2 className="w-6 h-6 animate-spin text-emerald-600" />
        </div>
      }
    >
      <PinLoginForm />
    </Suspense>
  );
}
