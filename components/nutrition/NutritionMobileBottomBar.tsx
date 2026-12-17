"use client";

import { usePathname, useRouter } from "next/navigation";
import {
  CalendarOutlined,
  MedicineBoxOutlined,
  PlusOutlined,
  TeamOutlined,
} from "@ant-design/icons";

interface NutritionMobileBottomBarProps {
  onPrimaryAction?: () => void;
  primaryLabel?: string;
  followupBadge?: number;
}

export function NutritionMobileBottomBar({
  onPrimaryAction,
  primaryLabel = "Khám mới",
  followupBadge = 0,
}: NutritionMobileBottomBarProps) {
  const pathname = usePathname();
  const router = useRouter();

  const isPatientsActive =
    pathname === "/admin/nutrition" ||
    pathname.startsWith("/admin/nutrition/patients");
  const isFollowupsActive = pathname.startsWith("/admin/nutrition/follow-ups");

  return (
    <nav
      aria-label="Điều hướng dinh dưỡng"
      className="fixed bottom-0 inset-x-0 z-40 md:hidden bg-white/95 backdrop-blur border-t border-gray-200 px-3 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] shadow-[0_-4px_20px_rgba(0,0,0,0.06)]"
    >
      <div className="max-w-md mx-auto grid grid-cols-3 items-center gap-2">
        <button
          type="button"
          onClick={() => router.push("/admin/nutrition")}
          className={`flex flex-col items-center justify-center py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
            isPatientsActive
              ? "text-emerald-700 bg-emerald-50"
              : "text-gray-500"
          }`}
        >
          <TeamOutlined style={{ fontSize: 18, marginBottom: 2 }} />
          <span>Hồ sơ</span>
        </button>

        <button
          type="button"
          onClick={() => {
            if (onPrimaryAction) {
              onPrimaryAction();
            } else {
              router.push("/admin/nutrition?create=1");
            }
          }}
          className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-2xl bg-emerald-600 active:bg-emerald-700 text-white text-xs font-bold shadow-md shadow-emerald-600/25 cursor-pointer"
        >
          {primaryLabel.includes("Khám") ? (
            <MedicineBoxOutlined style={{ fontSize: 16 }} />
          ) : (
            <PlusOutlined style={{ fontSize: 16 }} />
          )}
          <span>{primaryLabel}</span>
        </button>

        <button
          type="button"
          onClick={() => router.push("/admin/nutrition/follow-ups")}
          className={`relative flex flex-col items-center justify-center py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
            isFollowupsActive
              ? "text-blue-700 bg-blue-50"
              : "text-gray-500"
          }`}
        >
          <CalendarOutlined style={{ fontSize: 18, marginBottom: 2 }} />
          <span>Lịch hẹn</span>
          {followupBadge > 0 && (
            <span className="absolute top-0.5 right-4 min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center">
              {followupBadge > 99 ? "99+" : followupBadge}
            </span>
          )}
        </button>
      </div>
    </nav>
  );
}
