import { NextRequest, NextResponse } from "next/server";
import {
  handleNutritionApiError,
  requireNutritionAdmin,
} from "@/lib/nutritionServer";
import {
  calculateAgeMonths,
  calculateBmi,
  generateShareToken,
} from "@/lib/nutritionHelpers";

export async function POST(request: NextRequest) {
  const auth = await requireNutritionAdmin();
  if (auth.error) return auth.error;
  const { db, user } = auth;

  try {
    const body = await request.json();
    const patientId = String(body.patient_id || "").trim();

    if (!patientId) {
      return NextResponse.json(
        { error: "Thiếu thông tin khách hàng (patient_id)" },
        { status: 400 },
      );
    }

    const { data: patient, error: patientError } = await db
      .from("nutrition_patients")
      .select("id, birth_date")
      .eq("id", patientId)
      .maybeSingle();

    if (patientError) throw patientError;
    if (!patient) {
      return NextResponse.json(
        { error: "Không tìm thấy hồ sơ khách hàng" },
        { status: 404 },
      );
    }

    const visitDate = body.visit_date
      ? new Date(body.visit_date).toISOString()
      : new Date().toISOString();

    const weightKg =
      body.weight_kg !== undefined && body.weight_kg !== null && body.weight_kg !== ""
        ? Number(body.weight_kg)
        : null;
    const heightCm =
      body.height_cm !== undefined && body.height_cm !== null && body.height_cm !== ""
        ? Number(body.height_cm)
        : null;

    const computedAgeMonths = calculateAgeMonths(patient.birth_date, visitDate);
    const computedBmi = calculateBmi(weightKg, heightCm);
    const shareToken = generateShareToken(24);

    const supplementPlan = Array.isArray(body.supplement_plan)
      ? body.supplement_plan
          .filter(
            (item: { name?: string }) =>
              item && typeof item.name === "string" && item.name.trim(),
          )
          .map(
            (item: {
              name: string;
              dosage?: string;
              timing?: string;
              duration?: string;
              notes?: string;
            }) => ({
              name: item.name.trim(),
              dosage: (item.dosage || "").trim(),
              timing: (item.timing || "").trim(),
              duration: (item.duration || "").trim(),
              notes: (item.notes || "").trim(),
            }),
          )
      : [];

    const { data: visit, error: createError } = await db
      .from("nutrition_visits")
      .insert({
        share_token: shareToken,
        patient_id: patientId,
        visit_date: visitDate,
        age_months: computedAgeMonths,
        weight_kg: weightKg,
        height_cm: heightCm,
        bmi: computedBmi,
        extra_metrics: body.extra_metrics || {},
        chief_complaint: body.chief_complaint
          ? String(body.chief_complaint).trim()
          : null,
        diet_history: body.diet_history
          ? String(body.diet_history).trim()
          : null,
        clinical_findings: body.clinical_findings
          ? String(body.clinical_findings).trim()
          : null,
        diagnosis_summary: body.diagnosis_summary
          ? String(body.diagnosis_summary).trim()
          : null,
        diet_plan: body.diet_plan ? String(body.diet_plan).trim() : null,
        supplement_plan: supplementPlan,
        home_care_notes: body.home_care_notes
          ? String(body.home_care_notes).trim()
          : null,
        next_visit_date: body.next_visit_date || null,
        next_visit_goal: body.next_visit_goal
          ? String(body.next_visit_goal).trim()
          : null,
        followup_status: "pending",
        created_by: user.email || "admin",
      })
      .select("*, patient:nutrition_patients(*, contact:nutrition_contacts(*))")
      .single();

    if (createError) throw createError;

    // Đánh dấu các lịch hẹn cũ của cùng bệnh nhân là đã tái khám (completed)
    await db
      .from("nutrition_visits")
      .update({ followup_status: "completed" })
      .eq("patient_id", patientId)
      .neq("id", visit.id)
      .not("next_visit_date", "is", null)
      .in("followup_status", ["pending", "reminded", "confirmed", "rescheduled"]);

    // Cập nhật updated_at của bệnh nhân để đẩy lên đầu danh sách
    await db
      .from("nutrition_patients")
      .update({ updated_at: new Date().toISOString() })
      .eq("id", patientId);

    return NextResponse.json({ visit }, { status: 201 });
  } catch (error) {
    return handleNutritionApiError(error, "Không thể lưu lần khám dinh dưỡng");
  }
}
