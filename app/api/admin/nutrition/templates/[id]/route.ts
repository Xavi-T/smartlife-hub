import { NextRequest, NextResponse } from "next/server";
import {
  handleNutritionApiError,
  requireNutritionAdmin,
} from "@/lib/nutritionServer";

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

    const updates: Record<string, unknown> = {};
    if (typeof body.title === "string" && body.title.trim()) {
      updates.title = body.title.trim();
    }
    if (body.patient_group !== undefined) {
      updates.patient_group = body.patient_group;
    }
    if (body.diagnosis_template !== undefined) {
      updates.diagnosis_template = body.diagnosis_template || null;
    }
    if (body.diet_plan_template !== undefined) {
      updates.diet_plan_template = body.diet_plan_template || null;
    }
    if (body.supplement_template !== undefined) {
      updates.supplement_template = Array.isArray(body.supplement_template)
        ? body.supplement_template
        : [];
    }
    if (body.home_care_template !== undefined) {
      updates.home_care_template = body.home_care_template || null;
    }

    const { data: template, error } = await db
      .from("nutrition_templates")
      .update(updates)
      .eq("id", id)
      .select("*")
      .single();

    if (error) throw error;

    return NextResponse.json({ template });
  } catch (error) {
    return handleNutritionApiError(error, "Không thể cập nhật mẫu tư vấn");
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
    const { error } = await db
      .from("nutrition_templates")
      .delete()
      .eq("id", id);

    if (error) throw error;

    return NextResponse.json({ success: true });
  } catch (error) {
    return handleNutritionApiError(error, "Không thể xóa mẫu tư vấn");
  }
}
