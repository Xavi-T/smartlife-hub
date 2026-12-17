import { NextRequest, NextResponse } from "next/server";
import {
  handleNutritionApiError,
  requireNutritionAdmin,
} from "@/lib/nutritionServer";
import { normalizeZaloPhone } from "@/lib/nutritionHelpers";
import type {
  NutritionContact,
  NutritionPatient,
  NutritionVisit,
  PatientGroup,
} from "@/types/nutrition";

function getLocalDateIso(date = new Date()): string {
  const vnDate = new Date(
    date.toLocaleString("en-US", { timeZone: "Asia/Ho_Chi_Minh" }),
  );
  const y = vnDate.getFullYear();
  const m = String(vnDate.getMonth() + 1).padStart(2, "0");
  const d = String(vnDate.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export async function GET(request: NextRequest) {
  const auth = await requireNutritionAdmin();
  if (auth.error) return auth.error;
  const { db } = auth;

  try {
    const { searchParams } = new URL(request.url);
    const search = (searchParams.get("search") || "").trim().toLowerCase();
    const group = (searchParams.get("group") || "all").trim();
    const zaloPhoneLookup = normalizeZaloPhone(
      searchParams.get("zalo_phone") || "",
    );

    // Tra cứu nhanh theo đúng SĐT Zalo (khi bác sĩ nhập SĐT ở modal Khám mới)
    if (zaloPhoneLookup) {
      const { data: contact, error: contactError } = await db
        .from("nutrition_contacts")
        .select("*")
        .eq("zalo_phone", zaloPhoneLookup)
        .maybeSingle();

      if (contactError) throw contactError;

      if (!contact) {
        return NextResponse.json({ contact: null, patients: [] });
      }

      const { data: familyPatients, error: patientsError } = await db
        .from("nutrition_patients")
        .select("*")
        .eq("contact_id", contact.id)
        .order("created_at", { ascending: false });

      if (patientsError) throw patientsError;

      return NextResponse.json({
        contact,
        patients: familyPatients || [],
      });
    }

    const [{ data: patientsData, error: patientsError }, { data: visitsData, error: visitsError }] =
      await Promise.all([
        db
          .from("nutrition_patients")
          .select("*, contact:nutrition_contacts(*)")
          .order("updated_at", { ascending: false }),
        db
          .from("nutrition_visits")
          .select(
            "id, share_token, patient_id, visit_date, weight_kg, height_cm, bmi, diagnosis_summary, next_visit_date, next_visit_goal, followup_status",
          )
          .order("visit_date", { ascending: false }),
      ]);

    if (patientsError) throw patientsError;
    if (visitsError) throw visitsError;

    const visits = (visitsData || []) as Array<
      Pick<
        NutritionVisit,
        | "id"
        | "share_token"
        | "patient_id"
        | "visit_date"
        | "weight_kg"
        | "height_cm"
        | "bmi"
        | "diagnosis_summary"
        | "next_visit_date"
        | "next_visit_goal"
        | "followup_status"
      >
    >;

    const visitCountMap = new Map<string, number>();
    const latestVisitMap = new Map<string, (typeof visits)[number]>();

    const todayStr = getLocalDateIso();
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    const sevenDaysAgoStr = getLocalDateIso(sevenDaysAgo);

    const sevenDaysLater = new Date();
    sevenDaysLater.setDate(sevenDaysLater.getDate() + 7);
    const sevenDaysLaterStr = getLocalDateIso(sevenDaysLater);

    let todayVisits = 0;
    let weekVisits = 0;

    for (const visit of visits) {
      visitCountMap.set(
        visit.patient_id,
        (visitCountMap.get(visit.patient_id) || 0) + 1,
      );
      if (!latestVisitMap.has(visit.patient_id)) {
        latestVisitMap.set(visit.patient_id, visit);
      }

      const visitDay = getLocalDateIso(new Date(visit.visit_date));
      if (visitDay === todayStr) todayVisits += 1;
      if (visitDay >= sevenDaysAgoStr) weekVisits += 1;
    }

    let upcomingFollowups = 0;
    let overdueFollowups = 0;

    const allPatients = ((patientsData || []) as Array<
      NutritionPatient & { contact: NutritionContact }
    >).map((p) => {
      const latest = latestVisitMap.get(p.id) || null;
      if (
        latest &&
        latest.next_visit_date &&
        latest.followup_status !== "completed"
      ) {
        if (latest.next_visit_date < todayStr) {
          overdueFollowups += 1;
        } else if (latest.next_visit_date <= sevenDaysLaterStr) {
          upcomingFollowups += 1;
        }
      }

      return {
        ...p,
        total_visits: visitCountMap.get(p.id) || 0,
        latest_visit: latest,
      };
    });

    const filtered = allPatients.filter((item) => {
      if (group !== "all" && item.patient_group !== group) {
        return false;
      }

      if (!search) return true;
      const phoneSearch = search.replace(/\D/g, "");
      const meta = item.profile_metadata || {};
      const haystack = [
        item.full_name,
        item.nickname || "",
        item.contact?.contact_name || "",
        item.contact?.zalo_phone || "",
        item.contact?.secondary_phone || "",
        meta.mother_name || "",
        meta.father_name || "",
      ]
        .join(" ")
        .toLowerCase();

      return (
        haystack.includes(search) ||
        (phoneSearch.length >= 3 &&
          (item.contact?.zalo_phone || "").includes(phoneSearch))
      );
    });

    return NextResponse.json({
      patients: filtered,
      stats: {
        totalPatients: allPatients.length,
        todayVisits,
        weekVisits,
        upcomingFollowups,
        overdueFollowups,
      },
    });
  } catch (error) {
    return handleNutritionApiError(error, "Không thể tải danh sách hồ sơ dinh dưỡng");
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireNutritionAdmin();
  if (auth.error) return auth.error;
  const { db } = auth;

  try {
    const body = await request.json();

    const zaloPhone = normalizeZaloPhone(body.zalo_phone || "");
    const contactName = String(body.contact_name || "").trim();
    const fullName = String(body.full_name || "").trim();
    const patientGroup = (body.patient_group || "child") as PatientGroup;
    const gender = body.gender === "male" ? "male" : "female";

    if (!zaloPhone || zaloPhone.length < 8) {
      return NextResponse.json(
        { error: "Vui lòng nhập số điện thoại Zalo hợp lệ (ít nhất 8 số)" },
        { status: 400 },
      );
    }

    if (!fullName) {
      return NextResponse.json(
        { error: "Vui lòng nhập họ tên người khám" },
        { status: 400 },
      );
    }

    // Tìm hoặc tạo contact theo zalo_phone
    let contactId: string | null = body.contact_id || null;

    if (!contactId) {
      const { data: existingContact, error: findContactError } = await db
        .from("nutrition_contacts")
        .select("*")
        .eq("zalo_phone", zaloPhone)
        .maybeSingle();

      if (findContactError) throw findContactError;

      if (existingContact) {
        contactId = existingContact.id;
        // Cập nhật tên / địa chỉ liên hệ nếu bác sĩ có nhập mới
        const contactUpdates: Record<string, unknown> = {};
        if (contactName && contactName !== existingContact.contact_name) {
          contactUpdates.contact_name = contactName;
        }
        if (body.contact_relation) {
          contactUpdates.contact_relation = String(body.contact_relation).trim();
        }
        if (body.address) {
          contactUpdates.address = String(body.address).trim();
        }
        if (body.secondary_phone) {
          contactUpdates.secondary_phone = normalizeZaloPhone(
            body.secondary_phone,
          );
        }
        if (Object.keys(contactUpdates).length > 0) {
          await db
            .from("nutrition_contacts")
            .update(contactUpdates)
            .eq("id", existingContact.id);
        }
      } else {
        const { data: newContact, error: createContactError } = await db
          .from("nutrition_contacts")
          .insert({
            zalo_phone: zaloPhone,
            contact_name: contactName || fullName,
            contact_relation:
              String(body.contact_relation || "").trim() ||
              (patientGroup === "child" ? "Bố / Mẹ" : "Bản thân / Người nhà"),
            secondary_phone: body.secondary_phone
              ? normalizeZaloPhone(body.secondary_phone)
              : null,
            address: body.address ? String(body.address).trim() : null,
            notes: body.contact_notes ? String(body.contact_notes).trim() : null,
          })
          .select("*")
          .single();

        if (createContactError) throw createContactError;
        contactId = newContact.id;
      }
    }

    const { data: patient, error: createPatientError } = await db
      .from("nutrition_patients")
      .insert({
        contact_id: contactId,
        full_name: fullName,
        nickname: body.nickname ? String(body.nickname).trim() : null,
        gender,
        birth_date: body.birth_date || null,
        patient_group: patientGroup,
        allergies: body.allergies ? String(body.allergies).trim() : null,
        medical_history: body.medical_history
          ? String(body.medical_history).trim()
          : null,
        profile_metadata: body.profile_metadata || {},
        notes: body.notes ? String(body.notes).trim() : null,
      })
      .select("*, contact:nutrition_contacts(*)")
      .single();

    if (createPatientError) throw createPatientError;

    return NextResponse.json({ patient }, { status: 201 });
  } catch (error) {
    return handleNutritionApiError(error, "Không thể tạo hồ sơ khách hàng dinh dưỡng");
  }
}
