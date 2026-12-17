import { NextRequest, NextResponse } from "next/server";
import {
  handleNutritionApiError,
  requireNutritionAdmin,
} from "@/lib/nutritionServer";
import { calculateAgeMonths, calculateBmi } from "@/lib/nutritionHelpers";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireNutritionAdmin();
  if (auth.error) return auth.error;
  const { db } = auth;

  try {
    const { id } = await context.params;
    const { data: visit, error } = await db
      .from("nutrition_visits")
      .select("*, patient:nutrition_patients(*, contact:nutrition_contacts(*))")
      .eq("id", id)
      .maybeSingle();

    if (error) throw error;
    if (!visit) {
      return NextResponse.json(
        { error: "Không tìm thấy phiếu khám" },
        { status: 404 },
      );
    }

    return NextResponse.json({ visit });
  } catch (error) {
    return handleNutritionApiError(error, "Không thể tải thông tin lần khám");
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireNutritionAdmin();
  if (auth.error) return auth.error;
  const { db } = auth;

  try {
    const { id } = await context.params;
    const body = await request.json();

    const { data: existing, error: existingError } = await db
      .from("nutrition_visits")
      .select("*, patient:nutrition_patients(birth_date)")
      .eq("id", id)
      .maybeSingle();

    if (existingError) throw existingError;
    if (!existing) {
      return NextResponse.json(
        { error: "Không tìm thấy phiếu khám" },
        { status: 404 },
      );
    }

    const updates: Record<string, unknown> = {};

    if (body.visit_date !== undefined) {
      updates.visit_date = new Date(body.visit_date).toISOString();
      const birthDate = (existing.patient as { birth_date?: string | null } | null)
        ?.birth_date;
      updates.age_months = calculateAgeMonths(birthDate, updates.visit_date as string);
    }

    const nextWeight =
      body.weight_kg !== undefined
        ? body.weight_kg === "" || body.weight_kg === null
          ? null
          : Number(body.weight_kg)
        : existing.weight_kg;
    const nextHeight =
      body.height_cm !== undefined
        ? body.height_cm === "" || body.height_cm === null
          ? null
          : Number(body.height_cm)
        : existing.height_cm;

    if (body.weight_kg !== undefined) updates.weight_kg = nextWeight;
    if (body.height_cm !== undefined) updates.height_cm = nextHeight;
    if (body.weight_kg !== undefined || body.height_cm !== undefined) {
      updates.bmi = calculateBmi(nextWeight, nextHeight);
    }

    if (body.extra_metrics !== undefined) updates.extra_metrics = body.extra_metrics;
    if (body.chief_complaint !== undefined)
      updates.chief_complaint = body.chief_complaint || null;
    if (body.diet_history !== undefined)
      updates.diet_history = body.diet_history || null;
    if (body.clinical_findings !== undefined)
      updates.clinical_findings = body.clinical_findings || null;
    if (body.diagnosis_summary !== undefined)
      updates.diagnosis_summary = body.diagnosis_summary || null;
    if (body.diet_plan !== undefined) updates.diet_plan = body.diet_plan || null;
    if (body.supplement_plan !== undefined)
      updates.supplement_plan = Array.isArray(body.supplement_plan)
        ? body.supplement_plan
        : [];
    if (body.home_care_notes !== undefined)
      updates.home_care_notes = body.home_care_notes || null;
    if (body.next_visit_date !== undefined)
      updates.next_visit_date = body.next_visit_date || null;
    if (body.next_visit_goal !== undefined)
      updates.next_visit_goal = body.next_visit_goal || null;
    if (body.followup_status !== undefined)
      updates.followup_status = body.followup_status;
    if (body.followup_note !== undefined)
      updates.followup_note = body.followup_note || null;

    const { data: visit, error: updateError } = await db
      .from("nutrition_visits")
      .update(updates)
      .eq("id", id)
      .select("*, patient:nutrition_patients(*, contact:nutrition_contacts(*))")
      .single();

    if (updateError) throw updateError;

    return NextResponse.json({ visit });
  } catch (error) {
    return handleNutritionApiError(error, "Không thể cập nhật lần khám");
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireNutritionAdmin();
  if (auth.error) return auth.error;
  const { db } = auth;

  try {
    const { id } = await context.params;
    const { error } = await db.from("nutrition_visits").delete().eq("id", id);

    if (error) throw error;

    return NextResponse.json({ success: true });
  } catch (error) {
    return handleNutritionApiError(error, "Không thể xóa phiếu khám");
  }
}
