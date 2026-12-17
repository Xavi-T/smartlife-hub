import { NextRequest, NextResponse } from "next/server";
import {
  createNutritionServiceClient,
  handleNutritionApiError,
} from "@/lib/nutritionServer";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ token: string }> },
) {
  try {
    const { token } = await context.params;
    const cleanToken = (token || "").trim();

    if (!cleanToken || cleanToken.length < 12) {
      return NextResponse.json(
        { error: "Liên kết phiếu tư vấn không hợp lệ" },
        { status: 404 },
      );
    }

    const db = createNutritionServiceClient();
    if (!db) {
      return NextResponse.json(
        { error: "Máy chủ chưa cấu hình kết nối dữ liệu" },
        { status: 500 },
      );
    }

    const { data: visit, error: visitError } = await db
      .from("nutrition_visits")
      .select("*, patient:nutrition_patients(*, contact:nutrition_contacts(*))")
      .eq("share_token", cleanToken)
      .maybeSingle();

    if (visitError) throw visitError;
    if (!visit || !visit.patient) {
      return NextResponse.json(
        { error: "Không tìm thấy phiếu tư vấn dinh dưỡng này" },
        { status: 404 },
      );
    }

    // Lấy lịch sử chỉ số của riêng khách hàng này (tới thời điểm khám hiện tại) để vẽ biểu đồ tiến triển
    const { data: historyRows, error: historyError } = await db
      .from("nutrition_visits")
      .select("id, visit_date, weight_kg, height_cm, bmi, age_months")
      .eq("patient_id", visit.patient_id)
      .lte("visit_date", visit.visit_date)
      .order("visit_date", { ascending: true });

    if (historyError) throw historyError;

    const history = historyRows || [];
    const currentIndex = history.findIndex((row) => row.id === visit.id);
    const previousVisit = currentIndex > 0 ? history[currentIndex - 1] : null;

    const patientObj = visit.patient as Record<string, unknown>;
    const contactObj = (patientObj.contact || {}) as Record<string, unknown>;

    return NextResponse.json(
      {
        visit: {
          id: visit.id,
          share_token: visit.share_token,
          patient_id: visit.patient_id,
          visit_date: visit.visit_date,
          age_months: visit.age_months,
          weight_kg: visit.weight_kg,
          height_cm: visit.height_cm,
          bmi: visit.bmi,
          extra_metrics: visit.extra_metrics || {},
          chief_complaint: visit.chief_complaint,
          diet_history: visit.diet_history,
          clinical_findings: visit.clinical_findings,
          diagnosis_summary: visit.diagnosis_summary,
          diet_plan: visit.diet_plan,
          supplement_plan: visit.supplement_plan || [],
          home_care_notes: visit.home_care_notes,
          next_visit_date: visit.next_visit_date,
          next_visit_goal: visit.next_visit_goal,
          followup_status: visit.followup_status,
        },
        previousVisit,
        history,
        patient: {
          id: patientObj.id,
          full_name: patientObj.full_name,
          nickname: patientObj.nickname,
          gender: patientObj.gender,
          birth_date: patientObj.birth_date,
          patient_group: patientObj.patient_group,
          allergies: patientObj.allergies,
          medical_history: patientObj.medical_history,
          profile_metadata: patientObj.profile_metadata || {},
        },
        contact: {
          contact_name: contactObj.contact_name || "",
          contact_relation: contactObj.contact_relation || "",
          zalo_phone: contactObj.zalo_phone || "",
        },
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      },
    );
  } catch (error) {
    return handleNutritionApiError(error, "Không thể tải phiếu tư vấn dinh dưỡng");
  }
}
