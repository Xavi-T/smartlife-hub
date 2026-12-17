import { NextRequest, NextResponse } from "next/server";
import {
  handleNutritionApiError,
  requireNutritionAdmin,
} from "@/lib/nutritionServer";

export async function GET(request: NextRequest) {
  const auth = await requireNutritionAdmin();
  if (auth.error) return auth.error;
  const { db } = auth;

  try {
    const { searchParams } = new URL(request.url);
    const group = (searchParams.get("group") || "all").trim();

    let query = db
      .from("nutrition_templates")
      .select("*")
      .order("updated_at", { ascending: false });

    if (group && group !== "all") {
      query = query.in("patient_group", ["all", group]);
    }

    const { data: templates, error } = await query;
    if (error) throw error;

    return NextResponse.json({ templates: templates || [] });
  } catch (error) {
    return handleNutritionApiError(error, "Không thể tải thư viện mẫu tư vấn");
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireNutritionAdmin();
  if (auth.error) return auth.error;
  const { db } = auth;

  try {
    const body = await request.json();
    const title = String(body.title || "").trim();

    if (!title) {
      return NextResponse.json(
        { error: "Vui lòng nhập tên mẫu tư vấn" },
        { status: 400 },
      );
    }

    const { data: template, error } = await db
      .from("nutrition_templates")
      .insert({
        title,
        patient_group: body.patient_group || "all",
        diagnosis_template: body.diagnosis_template || null,
        diet_plan_template: body.diet_plan_template || null,
        supplement_template: Array.isArray(body.supplement_template)
          ? body.supplement_template
          : [],
        home_care_template: body.home_care_template || null,
      })
      .select("*")
      .single();

    if (error) throw error;

    return NextResponse.json({ template }, { status: 201 });
  } catch (error) {
    return handleNutritionApiError(error, "Không thể tạo mẫu tư vấn mới");
  }
}
