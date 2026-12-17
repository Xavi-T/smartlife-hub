import { NextResponse } from "next/server";
import {
  handleNutritionApiError,
  requireNutritionAdmin,
} from "@/lib/nutritionServer";

function getVietnamTodayIso(): string {
  const vnDate = new Date(
    new Date().toLocaleString("en-US", { timeZone: "Asia/Ho_Chi_Minh" }),
  );
  const y = vnDate.getFullYear();
  const m = String(vnDate.getMonth() + 1).padStart(2, "0");
  const d = String(vnDate.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export async function GET() {
  const auth = await requireNutritionAdmin();
  if (auth.error) return auth.error;
  const { db } = auth;

  try {
    const { data: visits, error } = await db
      .from("nutrition_visits")
      .select("*, patient:nutrition_patients(*, contact:nutrition_contacts(*))")
      .not("next_visit_date", "is", null)
      .order("next_visit_date", { ascending: true });

    if (error) throw error;

    const todayStr = getVietnamTodayIso();
    const sevenDaysLater = new Date(`${todayStr}T00:00:00`);
    sevenDaysLater.setDate(sevenDaysLater.getDate() + 7);
    const sevenDaysLaterStr = sevenDaysLater.toISOString().slice(0, 10);

    const rows = visits || [];
    const summary = {
      today: 0,
      upcoming: 0,
      overdue: 0,
      completed: 0,
      total: rows.length,
    };

    const enriched = rows.map((visit) => {
      const nextDate = String(visit.next_visit_date || "");
      let bucket: "today" | "upcoming" | "overdue" | "future" | "completed" =
        "future";

      if (visit.followup_status === "completed") {
        bucket = "completed";
        summary.completed += 1;
      } else if (nextDate < todayStr) {
        bucket = "overdue";
        summary.overdue += 1;
      } else if (nextDate === todayStr) {
        bucket = "today";
        summary.today += 1;
      } else if (nextDate <= sevenDaysLaterStr) {
        bucket = "upcoming";
        summary.upcoming += 1;
      }

      return {
        ...visit,
        bucket,
      };
    });

    return NextResponse.json({
      followups: enriched,
      summary,
      today: todayStr,
    });
  } catch (error) {
    return handleNutritionApiError(error, "Không thể tải danh sách lịch hẹn tái khám");
  }
}
