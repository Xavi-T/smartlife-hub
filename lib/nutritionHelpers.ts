import { APP_CONFIG } from "@/lib/appConfig";
import type {
  FollowupStatus,
  NutritionContact,
  NutritionPatient,
  NutritionVisit,
  PatientGender,
  PatientGroup,
} from "@/types/nutrition";

export const PATIENT_GROUP_META: Record<
  PatientGroup,
  { label: string; shortLabel: string; color: string; bgClass: string }
> = {
  child: {
    label: "Trẻ em (Nhi khoa)",
    shortLabel: "Trẻ em",
    color: "blue",
    bgClass: "bg-sky-50 text-sky-700 border-sky-200",
  },
  pregnant: {
    label: "Mẹ bầu (Thai kỳ)",
    shortLabel: "Mẹ bầu",
    color: "magenta",
    bgClass: "bg-pink-50 text-pink-700 border-pink-200",
  },
  elderly: {
    label: "Người lớn tuổi",
    shortLabel: "Lớn tuổi",
    color: "orange",
    bgClass: "bg-amber-50 text-amber-700 border-amber-200",
  },
  adult: {
    label: "Người lớn",
    shortLabel: "Người lớn",
    color: "green",
    bgClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
};

export const FOLLOWUP_STATUS_META: Record<
  FollowupStatus,
  { label: string; color: string }
> = {
  pending: { label: "Chưa nhắc", color: "gold" },
  reminded: { label: "Đã nhắn Zalo", color: "blue" },
  confirmed: { label: "Đã xác nhận đến", color: "cyan" },
  completed: { label: "Đã tái khám", color: "green" },
  rescheduled: { label: "Dời lịch", color: "purple" },
};

export const QUICK_CHIPS_BY_GROUP: Record<PatientGroup, string[]> = {
  child: [
    "Biếng ăn",
    "Chậm tăng cân",
    "Thấp còi / Muốn tăng chiều cao",
    "Táo bón",
    "Rối loạn tiêu hóa",
    "Ngủ không sâu giấc / Quấy đêm",
    "Hay ốm vặt",
    "Thừa cân / Béo phì",
    "Ăn dặm",
    "Thiếu vi chất (D3/Sắt/Kẽm)",
  ],
  pregnant: [
    "Tăng cân chậm",
    "Tăng cân nhanh",
    "Nghén / Ăn kém",
    "Tiểu đường thai kỳ",
    "Thiếu máu / Thiếu sắt",
    "Chuột rút / Thiếu canxi",
    "Táo bón thai kỳ",
    "Thai nhỏ so với tuổi thai",
    "Tư vấn vi chất thai kỳ",
  ],
  elderly: [
    "Ăn kém / Sụt cân",
    "Nguy cơ suy dinh dưỡng / Mất cơ",
    "Tiểu đường",
    "Tăng huyết áp",
    "Rối loạn mỡ máu",
    "Bệnh tim mạch",
    "Gout / Acid uric cao",
    "Loãng xương / Đau khớp",
    "Khó nhai / Khó nuốt",
    "Táo bón / Kém hấp thu",
  ],
  adult: [
    "Giảm cân / Giảm mỡ",
    "Tăng cân / Tăng cơ",
    "Mỡ máu / Gan nhiễm mỡ",
    "Tiểu đường / Tiền tiểu đường",
    "Dạ dày / Trào ngược",
    "Mệt mỏi / Thiếu vi chất",
    "Xây dựng thực đơn lành mạnh",
  ],
};

export function normalizeZaloPhone(phone: string): string {
  const digits = (phone || "").replace(/\D/g, "");
  if (digits.startsWith("84") && digits.length >= 11) {
    return `0${digits.slice(2)}`;
  }
  return digits;
}

export function calculateAgeMonths(
  birthDate?: string | null,
  referenceDate?: string | Date | null,
): number | null {
  if (!birthDate) return null;
  const birth = new Date(birthDate);
  if (Number.isNaN(birth.getTime())) return null;

  const ref = referenceDate ? new Date(referenceDate) : new Date();
  if (Number.isNaN(ref.getTime())) return null;

  const years = ref.getFullYear() - birth.getFullYear();
  const months = ref.getMonth() - birth.getMonth();
  const days = ref.getDate() - birth.getDate();

  const totalMonths = years * 12 + months + days / 30.4375;
  if (totalMonths < 0) return 0;
  return Math.round(totalMonths * 10) / 10;
}

export function formatAgeLabel(
  birthDate?: string | null,
  patientGroup?: PatientGroup,
  referenceDate?: string | Date | null,
): string {
  const ageMonths = calculateAgeMonths(birthDate, referenceDate);
  if (ageMonths === null) return "Chưa rõ tuổi";

  if (patientGroup === "child" || ageMonths < 72) {
    if (ageMonths < 24) {
      return `${Math.round(ageMonths * 10) / 10} tháng`;
    }
    const years = Math.floor(ageMonths / 12);
    const remMonths = Math.round(ageMonths - years * 12);
    return remMonths > 0
      ? `${years} tuổi ${remMonths} tháng (${Math.round(ageMonths)} tháng)`
      : `${years} tuổi (${Math.round(ageMonths)} tháng)`;
  }

  const years = Math.floor(ageMonths / 12);
  return `${years} tuổi`;
}

export function calculateBmi(
  weightKg?: number | null,
  heightCm?: number | null,
): number | null {
  if (!weightKg || !heightCm || weightKg <= 0 || heightCm <= 0) return null;
  const heightM = heightCm / 100;
  const bmi = weightKg / (heightM * heightM);
  return Math.round(bmi * 10) / 10;
}

export function getAdultBmiClassification(bmi?: number | null): {
  label: string;
  color: string;
} | null {
  if (!bmi || bmi <= 0) return null;
  // Phân loại BMI châu Á (WHO Asia-Pacific)
  if (bmi < 18.5) return { label: "Thiếu cân", color: "orange" };
  if (bmi < 23) return { label: "Bình thường", color: "green" };
  if (bmi < 25) return { label: "Thừa cân", color: "gold" };
  return { label: "Béo phì", color: "red" };
}

export function calculateMidParentalHeight(
  fatherHeightCm?: number | null,
  motherHeightCm?: number | null,
  gender: PatientGender = "male",
): { targetCm: number; minCm: number; maxCm: number } | null {
  if (
    !fatherHeightCm ||
    !motherHeightCm ||
    fatherHeightCm < 100 ||
    motherHeightCm < 100
  ) {
    return null;
  }

  const raw =
    gender === "male"
      ? (fatherHeightCm + motherHeightCm + 13) / 2
      : (fatherHeightCm + motherHeightCm - 13) / 2;

  const targetCm = Math.round(raw * 10) / 10;
  return {
    targetCm,
    minCm: Math.round((targetCm - 6.5) * 10) / 10,
    maxCm: Math.round((targetCm + 6.5) * 10) / 10,
  };
}

export function generateShareToken(length = 24): string {
  const alphabet =
    "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  const bytes = new Uint8Array(length);
  globalThis.crypto.getRandomValues(bytes);
  let out = "";
  for (let i = 0; i < length; i++) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return out;
}

export function formatDateVN(dateValue?: string | null): string {
  if (!dateValue) return "—";
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return dateValue;
  return date.toLocaleDateString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

export function getGreetingTarget(
  patient: Pick<NutritionPatient, "full_name" | "nickname" | "patient_group">,
  contact: Pick<NutritionContact, "contact_name" | "contact_relation">,
): string {
  const displayName = patient.nickname
    ? `${patient.full_name} (${patient.nickname})`
    : patient.full_name;

  if (patient.patient_group === "child") {
    return `gia đình bé ${displayName}`;
  }
  if (patient.patient_group === "pregnant") {
    return `chị ${patient.full_name}`;
  }
  if (patient.patient_group === "elderly") {
    return `bác ${patient.full_name} và gia đình`;
  }
  return contact.contact_name || patient.full_name;
}

export function buildPublicSlipUrl(shareToken: string, origin?: string): string {
  const base = (origin || APP_CONFIG.shopWebsite).replace(/\/+$/, "");
  return `${base}/tu-van/${shareToken}`;
}

export function buildZaloChatUrl(zaloPhone: string): string {
  const normalized = normalizeZaloPhone(zaloPhone);
  return `https://zalo.me/${normalized}`;
}

export function buildZaloVisitMessage(params: {
  visit: NutritionVisit;
  patient: NutritionPatient;
  contact: NutritionContact;
  shareUrl: string;
}): string {
  const { visit, patient, contact, shareUrl } = params;
  const greeting = getGreetingTarget(patient, contact);
  const visitDateStr = formatDateVN(visit.visit_date);

  const metricParts: string[] = [];
  if (visit.weight_kg) metricParts.push(`Cân nặng: ${visit.weight_kg} kg`);
  if (visit.height_cm) metricParts.push(`Chiều cao: ${visit.height_cm} cm`);
  if (visit.bmi && patient.patient_group !== "child") {
    metricParts.push(`BMI: ${visit.bmi}`);
  }
  if (visit.extra_metrics?.gestational_weeks) {
    metricParts.push(`Tuần thai: ${visit.extra_metrics.gestational_weeks} tuần`);
  }

  const lines: string[] = [
    `Chào ${greeting},`,
    `${APP_CONFIG.shopName} xin gửi phiếu tổng kết buổi khám & tư vấn dinh dưỡng ngày ${visitDateStr}:`,
    "",
  ];

  if (metricParts.length > 0) {
    lines.push(`• Chỉ số ghi nhận: ${metricParts.join(" | ")}`);
  }

  if (visit.diagnosis_summary?.trim()) {
    const shortSummary =
      visit.diagnosis_summary.trim().length > 160
        ? `${visit.diagnosis_summary.trim().slice(0, 157)}...`
        : visit.diagnosis_summary.trim();
    lines.push(`• Đánh giá: ${shortSummary}`);
  }

  if (visit.next_visit_date) {
    lines.push(`• Lịch hẹn tái khám dự kiến: ${formatDateVN(visit.next_visit_date)}`);
  }

  lines.push(
    "",
    `Xem đầy đủ chế độ ăn, hướng dẫn dùng vi chất & biểu đồ theo dõi tại đây (link lưu vĩnh viễn):`,
    shareUrl,
    "",
    `Nếu có thắc mắc trong quá trình thực hiện, ${greeting} cứ nhắn trực tiếp Zalo này để bác sĩ hỗ trợ nhé!`,
  );

  return lines.join("\n");
}

export function buildZaloReminderMessage(params: {
  visit: Pick<
    NutritionVisit,
    "visit_date" | "next_visit_date" | "next_visit_goal" | "share_token"
  >;
  patient: Pick<NutritionPatient, "full_name" | "nickname" | "patient_group">;
  contact: Pick<NutritionContact, "contact_name" | "contact_relation">;
  shareUrl?: string;
}): string {
  const { visit, patient, contact, shareUrl } = params;
  const greeting = getGreetingTarget(patient, contact);
  const nextDateStr = formatDateVN(visit.next_visit_date);
  const lastDateStr = formatDateVN(visit.visit_date);

  const lines: string[] = [
    `Chào ${greeting},`,
    `${APP_CONFIG.shopName} xin nhắc lịch hẹn tái khám & theo dõi dinh dưỡng dự kiến vào ngày ${nextDateStr} (từ buổi khám ngày ${lastDateStr}).`,
  ];

  if (visit.next_visit_goal?.trim()) {
    lines.push(`• Nội dung đánh giá lại: ${visit.next_visit_goal.trim()}`);
  }

  if (shareUrl) {
    lines.push(`• Xem lại phiếu lần khám trước: ${shareUrl}`);
  }

  lines.push(
    "",
    `Anh/chị phản hồi giúp bác sĩ khung giờ thuận tiện để sắp xếp lịch đón tiếp chu đáo nhất nhé!`,
  );

  return lines.join("\n");
}

export function generateFollowupIcs(params: {
  nextVisitDate: string;
  patientName: string;
  goal?: string | null;
  shareUrl?: string;
}): string {
  const { nextVisitDate, patientName, goal, shareUrl } = params;
  const cleanDate = nextVisitDate.replace(/-/g, "").slice(0, 8);
  const nextDayDate = new Date(`${nextVisitDate}T00:00:00`);
  nextDayDate.setDate(nextDayDate.getDate() + 1);
  const endDateStr = nextDayDate.toISOString().slice(0, 10).replace(/-/g, "");
  const stamp = new Date()
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}Z$/, "Z");

  const descParts = [
    `Lịch tái khám dinh dưỡng cho ${patientName} tại ${APP_CONFIG.shopName}.`,
    goal ? `Mục tiêu đánh giá lại: ${goal}` : "",
    shareUrl ? `Xem phiếu tư vấn: ${shareUrl}` : "",
    `Zalo / SĐT Bác sĩ: ${APP_CONFIG.nutritionDoctor.phone}`,
  ].filter(Boolean);

  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    `PRODID:-//${APP_CONFIG.shopName}//Nutrition Followup//VI`,
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:nutrition-${cleanDate}-${Math.random().toString(36).slice(2, 10)}@smartlife-hub`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${cleanDate}`,
    `DTEND;VALUE=DATE:${endDateStr}`,
    `SUMMARY:Tái khám dinh dưỡng - ${patientName} (${APP_CONFIG.shopName})`,
    `DESCRIPTION:${descParts.join("\\n")}`,
    `LOCATION:${APP_CONFIG.shopAddress}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
}
