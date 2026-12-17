export type PatientGroup = "child" | "pregnant" | "elderly" | "adult";

export type PatientGender = "male" | "female";

export type FollowupStatus =
  | "pending"
  | "reminded"
  | "confirmed"
  | "completed"
  | "rescheduled";

export interface PatientProfileMetadata {
  // Nhóm Trẻ em
  father_name?: string;
  mother_name?: string;
  father_height_cm?: number | null;
  mother_height_cm?: number | null;
  caregiver?: string;
  birth_weight_kg?: number | null;
  birth_height_cm?: number | null;
  gestational_weeks_at_birth?: number | null;

  // Nhóm Mẹ bầu
  due_date?: string;
  pre_pregnancy_weight_kg?: number | null;
  pregnancy_notes?: string;

  // Nhóm Người lớn tuổi / Người lớn
  current_medications?: string;
  chewing_swallowing_notes?: string;
  lifestyle_notes?: string;
  target_weight_kg?: number | null;
}

export interface VisitExtraMetrics {
  head_circumference_cm?: number | null;
  gestational_weeks?: number | null;
  waist_cm?: number | null;
  blood_pressure?: string;
  blood_glucose?: string;
  quick_tags?: string[];
}

export interface SupplementItem {
  name: string;
  dosage: string;
  timing: string;
  duration?: string;
  notes?: string;
}

export interface NutritionContact {
  id: string;
  zalo_phone: string;
  contact_name: string;
  contact_relation: string | null;
  secondary_phone: string | null;
  address: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface NutritionPatient {
  id: string;
  contact_id: string;
  full_name: string;
  nickname: string | null;
  gender: PatientGender;
  birth_date: string | null;
  patient_group: PatientGroup;
  allergies: string | null;
  medical_history: string | null;
  profile_metadata: PatientProfileMetadata;
  notes: string | null;
  created_at: string;
  updated_at: string;
  contact?: NutritionContact;
}

export interface NutritionVisit {
  id: string;
  share_token: string;
  patient_id: string;
  visit_date: string;
  age_months: number | null;
  weight_kg: number | null;
  height_cm: number | null;
  bmi: number | null;
  extra_metrics: VisitExtraMetrics;
  chief_complaint: string | null;
  diet_history: string | null;
  clinical_findings: string | null;
  diagnosis_summary: string | null;
  diet_plan: string | null;
  supplement_plan: SupplementItem[];
  home_care_notes: string | null;
  next_visit_date: string | null;
  next_visit_goal: string | null;
  followup_status: FollowupStatus;
  followup_note: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  patient?: NutritionPatient;
}

export interface NutritionTemplate {
  id: string;
  title: string;
  patient_group: PatientGroup | "all";
  diagnosis_template: string | null;
  diet_plan_template: string | null;
  supplement_template: SupplementItem[];
  home_care_template: string | null;
  created_at: string;
  updated_at: string;
}

export interface NutritionPatientListItem extends NutritionPatient {
  contact: NutritionContact;
  total_visits: number;
  latest_visit: Pick<
    NutritionVisit,
    | "id"
    | "share_token"
    | "visit_date"
    | "weight_kg"
    | "height_cm"
    | "bmi"
    | "diagnosis_summary"
    | "next_visit_date"
    | "next_visit_goal"
    | "followup_status"
  > | null;
}

export interface PublicNutritionSlipData {
  visit: NutritionVisit;
  previousVisit: Pick<
    NutritionVisit,
    "id" | "visit_date" | "weight_kg" | "height_cm" | "bmi" | "age_months"
  > | null;
  history: Array<
    Pick<
      NutritionVisit,
      "id" | "visit_date" | "weight_kg" | "height_cm" | "bmi" | "age_months"
    >
  >;
  patient: NutritionPatient;
  contact: Pick<
    NutritionContact,
    "contact_name" | "contact_relation" | "zalo_phone"
  >;
}
