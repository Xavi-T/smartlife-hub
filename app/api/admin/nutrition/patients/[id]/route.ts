import { NextRequest, NextResponse } from "next/server";
import {
  handleNutritionApiError,
  requireNutritionAdmin,
} from "@/lib/nutritionServer";
import { normalizeZaloPhone } from "@/lib/nutritionHelpers";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireNutritionAdmin();
  if (auth.error) return auth.error;
  const { db } = auth;

  try {
    const { id } = await context.params;

    const { data: patient, error: patientError } = await db
      .from("nutrition_patients")
      .select("*, contact:nutrition_contacts(*)")
      .eq("id", id)
      .maybeSingle();

    if (patientError) throw patientError;
    if (!patient) {
      return NextResponse.json(
        { error: "Không tìm thấy hồ sơ khách hàng" },
        { status: 404 },
      );
    }

    const [{ data: visits, error: visitsError }, { data: siblings, error: siblingsError }] =
      await Promise.all([
        db
          .from("nutrition_visits")
          .select("*")
          .eq("patient_id", id)
          .order("visit_date", { ascending: false }),
        db
          .from("nutrition_patients")
          .select("id, full_name, nickname, patient_group, gender, birth_date")
          .eq("contact_id", patient.contact_id)
          .neq("id", id)
          .order("created_at", { ascending: true }),
      ]);

    if (visitsError) throw visitsError;
    if (siblingsError) throw siblingsError;

    return NextResponse.json({
      patient,
      visits: visits || [],
      siblings: siblings || [],
    });
  } catch (error) {
    return handleNutritionApiError(error, "Không thể tải chi tiết hồ sơ");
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

    const { data: existing, error: fetchError } = await db
      .from("nutrition_patients")
      .select("id, contact_id")
      .eq("id", id)
      .maybeSingle();

    if (fetchError) throw fetchError;
    if (!existing) {
      return NextResponse.json(
        { error: "Không tìm thấy hồ sơ khách hàng" },
        { status: 404 },
      );
    }

    // Cập nhật thông tin contact nếu có gửi kèm
    if (body.contact) {
      const contactUpdate: Record<string, unknown> = {};
      if (body.contact.zalo_phone) {
        const normalized = normalizeZaloPhone(body.contact.zalo_phone);
        if (normalized.length >= 8) {
          contactUpdate.zalo_phone = normalized;
        }
      }
      if (typeof body.contact.contact_name === "string" && body.contact.contact_name.trim()) {
        contactUpdate.contact_name = body.contact.contact_name.trim();
      }
      if (body.contact.contact_relation !== undefined) {
        contactUpdate.contact_relation = body.contact.contact_relation || null;
      }
      if (body.contact.secondary_phone !== undefined) {
        contactUpdate.secondary_phone = body.contact.secondary_phone
          ? normalizeZaloPhone(body.contact.secondary_phone)
          : null;
      }
      if (body.contact.address !== undefined) {
        contactUpdate.address = body.contact.address || null;
      }

      if (Object.keys(contactUpdate).length > 0) {
        const { error: contactUpdateError } = await db
          .from("nutrition_contacts")
          .update(contactUpdate)
          .eq("id", existing.contact_id);
        if (contactUpdateError) throw contactUpdateError;
      }
    }

    const patientUpdate: Record<string, unknown> = {};
    if (typeof body.full_name === "string" && body.full_name.trim()) {
      patientUpdate.full_name = body.full_name.trim();
    }
    if (body.nickname !== undefined) patientUpdate.nickname = body.nickname || null;
    if (body.gender === "male" || body.gender === "female") {
      patientUpdate.gender = body.gender;
    }
    if (body.birth_date !== undefined) patientUpdate.birth_date = body.birth_date || null;
    if (body.patient_group) patientUpdate.patient_group = body.patient_group;
    if (body.allergies !== undefined) patientUpdate.allergies = body.allergies || null;
    if (body.medical_history !== undefined) {
      patientUpdate.medical_history = body.medical_history || null;
    }
    if (body.profile_metadata !== undefined) {
      patientUpdate.profile_metadata = body.profile_metadata || {};
    }
    if (body.notes !== undefined) patientUpdate.notes = body.notes || null;

    const { data: updated, error: updateError } = await db
      .from("nutrition_patients")
      .update(patientUpdate)
      .eq("id", id)
      .select("*, contact:nutrition_contacts(*)")
      .single();

    if (updateError) throw updateError;

    return NextResponse.json({ patient: updated });
  } catch (error) {
    return handleNutritionApiError(error, "Không thể cập nhật hồ sơ");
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
      .from("nutrition_patients")
      .delete()
      .eq("id", id);

    if (error) throw error;

    return NextResponse.json({ success: true });
  } catch (error) {
    return handleNutritionApiError(error, "Không thể xóa hồ sơ khách hàng");
  }
}
