"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ClipboardList,
  HeartPulse,
  MessageCircle,
  Phone,
  Pill,
  Printer,
  Scale,
  Ruler,
  Activity,
  Sparkles,
  TrendingUp,
  MapPin,
  Loader2,
  Download,
  ImageDown,
} from "lucide-react";
import { APP_CONFIG } from "@/lib/appConfig";
import type { PublicNutritionSlipData } from "@/types/nutrition";
import {
  PATIENT_GROUP_META,
  calculateMidParentalHeight,
  formatAgeLabel,
  formatDateVN,
  generateFollowupIcs,
  getAdultBmiClassification,
} from "@/lib/nutritionHelpers";
import { downloadOrShareSlipPng } from "@/lib/nutritionSlipImage";
import { NutritionGrowthChart } from "@/components/nutrition/NutritionGrowthChart";

interface PublicConsultationSlipProps {
  token: string;
}

export function PublicConsultationSlip({ token }: PublicConsultationSlipProps) {
  const [data, setData] = useState<PublicNutritionSlipData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savingImage, setSavingImage] = useState(false);

  useEffect(() => {
    let active = true;
    const loadSlip = async () => {
      try {
        setLoading(true);
        const res = await fetch(
          `/api/public/nutrition/${encodeURIComponent(token)}`,
          { cache: "no-store" },
        );
        const payload = await res.json();
        if (!res.ok) {
          throw new Error(
            payload.error || "Không tìm thấy phiếu tư vấn dinh dưỡng này",
          );
        }
        if (active) {
          setData(payload);
          setError(null);
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Không thể tải phiếu tư vấn",
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    loadSlip();
    return () => {
      active = false;
    };
  }, [token]);

  const weightDiff = useMemo(() => {
    if (
      !data ||
      data.visit.weight_kg === null ||
      !data.previousVisit ||
      data.previousVisit.weight_kg === null
    ) {
      return null;
    }
    return (
      Math.round(
        (Number(data.visit.weight_kg) - Number(data.previousVisit.weight_kg)) *
          100,
      ) / 100
    );
  }, [data]);

  const heightDiff = useMemo(() => {
    if (
      !data ||
      data.visit.height_cm === null ||
      !data.previousVisit ||
      data.previousVisit.height_cm === null
    ) {
      return null;
    }
    return (
      Math.round(
        (Number(data.visit.height_cm) - Number(data.previousVisit.height_cm)) *
          100,
      ) / 100
    );
  }, [data]);

  const handleDownloadCalendar = () => {
    if (!data?.visit.next_visit_date) return;
    const ics = generateFollowupIcs({
      nextVisitDate: data.visit.next_visit_date,
      patientName: data.patient.full_name,
      goal: data.visit.next_visit_goal,
      shareUrl: typeof window !== "undefined" ? window.location.href : undefined,
    });
    const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `lich-tai-kham-${data.visit.next_visit_date}.ics`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleSaveSlipImage = async () => {
    if (!data || savingImage) return;
    try {
      setSavingImage(true);
      await downloadOrShareSlipPng({
        visit: data.visit,
        patient: data.patient,
        shareUrl:
          typeof window !== "undefined" ? window.location.href : undefined,
        preferNativeShare: false,
      });
    } catch {
      // Ignore user cancel
    } finally {
      setSavingImage(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-emerald-50 via-white to-slate-50 flex flex-col items-center justify-center p-6 text-emerald-700">
        <Loader2 className="w-8 h-8 animate-spin mb-3" />
        <p className="text-sm font-medium">Đang tải phiếu tư vấn dinh dưỡng...</p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-2xl shadow-lg border border-slate-200 p-8 text-center">
          <div className="w-14 h-14 mx-auto rounded-full bg-amber-50 text-amber-600 flex items-center justify-center mb-4">
            <AlertTriangle className="w-7 h-7" />
          </div>
          <h1 className="text-lg font-bold text-slate-900 mb-2">
            Không tìm thấy phiếu tư vấn
          </h1>
          <p className="text-sm text-slate-600 mb-6">
            {error || "Liên kết có thể bị thiếu ký tự. Vui lòng nhắn Zalo để bác sĩ gửi lại."}
          </p>
          <a
            href={APP_CONFIG.nutritionDoctor.zalo}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 text-white font-semibold text-sm hover:bg-blue-700 transition-colors"
          >
            <MessageCircle className="w-4 h-4" />
            Nhắn Zalo bác sĩ ({APP_CONFIG.nutritionDoctor.phone})
          </a>
        </div>
      </div>
    );
  }

  const { visit, previousVisit, history, patient, contact } = data;
  const groupMeta = PATIENT_GROUP_META[patient.patient_group];
  const bmiClass = getAdultBmiClassification(visit.bmi);
  const meta = patient.profile_metadata || {};
  const midParentalHeight =
    patient.patient_group === "child"
      ? calculateMidParentalHeight(
          meta.father_height_cm,
          meta.mother_height_cm,
          patient.gender,
        )
      : null;

  const pregnancyGain =
    patient.patient_group === "pregnant" &&
    visit.weight_kg !== null &&
    meta.pre_pregnancy_weight_kg
      ? Math.round(
          (Number(visit.weight_kg) - Number(meta.pre_pregnancy_weight_kg)) * 100,
        ) / 100
      : null;

  return (
    <div className="min-h-screen bg-gradient-to-b from-emerald-50/80 via-slate-50 to-slate-100 pt-4 pb-24 sm:py-6 px-3 sm:px-6 print:bg-white print:p-0">
      <div className="max-w-2xl mx-auto space-y-4">
        {/* Thanh tiện ích trên cùng (ẩn khi in) */}
        <div className="flex items-center justify-between gap-2 print:hidden">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-800 bg-emerald-100/80 px-3 py-1.5 rounded-full">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Lưu vĩnh viễn
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={savingImage}
              onClick={handleSaveSlipImage}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-emerald-200 text-emerald-800 hover:bg-emerald-50 text-xs font-semibold shadow-sm cursor-pointer disabled:opacity-50"
            >
              <ImageDown className="w-3.5 h-3.5" />
              {savingImage ? "Đang tạo..." : "Lưu ảnh phiếu"}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold shadow-sm cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              In / Lưu PDF
            </button>
          </div>
        </div>

        {/* Thẻ phiếu tư vấn chính */}
        <article className="bg-white rounded-3xl shadow-xl shadow-slate-200/70 border border-slate-200/80 overflow-hidden print:shadow-none print:border-0 print:rounded-none">
          {/* Header thương hiệu SmartLife Hub */}
          <header className="bg-gradient-to-r from-emerald-700 via-emerald-600 to-teal-600 text-white p-5 sm:p-7">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={APP_CONFIG.defaultLogo}
                  alt={APP_CONFIG.shopName}
                  className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-white object-contain p-1.5 shadow-md"
                />
                <div>
                  <div className="text-lg sm:text-xl font-extrabold tracking-tight">
                    {APP_CONFIG.shopName}
                  </div>
                  <div className="text-emerald-100 text-xs sm:text-sm">
                    {APP_CONFIG.shopTagline}
                  </div>
                </div>
              </div>
              <div className="text-right text-xs text-emerald-100 hidden sm:block">
                <div className="font-semibold text-white">
                  PHIẾU TƯ VẤN DINH DƯỠNG
                </div>
                <div>Ngày khám: {formatDateVN(visit.visit_date)}</div>
              </div>
            </div>

            <div className="mt-4 pt-4 border-t border-white/20 flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs uppercase tracking-wider text-emerald-100">
                  Hồ sơ khách hàng
                </div>
                <h1 className="text-xl sm:text-2xl font-bold text-white mt-0.5">
                  {patient.full_name}
                  {patient.nickname ? ` (${patient.nickname})` : ""}
                </h1>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <span className="px-3 py-1 rounded-full bg-white/20 backdrop-blur-sm text-xs font-semibold">
                  {groupMeta.shortLabel}
                </span>
                <span className="px-3 py-1 rounded-full bg-white/20 backdrop-blur-sm text-xs font-semibold">
                  {patient.gender === "male" ? "Nam" : "Nữ"} •{" "}
                  {formatAgeLabel(
                    patient.birth_date,
                    patient.patient_group,
                    visit.visit_date,
                  )}
                </span>
              </div>
            </div>

            <div className="mt-2 text-xs text-emerald-100 sm:hidden">
              Ngày khám: <strong className="text-white">{formatDateVN(visit.visit_date)}</strong>
            </div>
          </header>

          {/* Nội dung chính */}
          <div className="p-5 sm:p-7 space-y-6">
            {/* Cảnh báo dị ứng nếu có */}
            {patient.allergies && (
              <div className="flex items-start gap-2.5 rounded-2xl bg-red-50 border border-red-200 p-3.5 text-sm text-red-900">
                <AlertTriangle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold">Lưu ý dị ứng: </span>
                  <span>{patient.allergies}</span>
                </div>
              </div>
            )}

            {/* Chỉ số nhân trắc nổi bật */}
            <section>
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500 flex items-center gap-1.5">
                  <Activity className="w-4 h-4 text-emerald-600" />
                  Chỉ số ghi nhận
                </h2>
                {previousVisit && (
                  <span className="text-xs text-slate-400">
                    So với lần trước ({formatDateVN(previousVisit.visit_date)})
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {/* Cân nặng */}
                <div className="rounded-2xl bg-emerald-50/70 border border-emerald-100 p-3.5">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-800">
                    <Scale className="w-3.5 h-3.5" /> Cân nặng
                  </div>
                  <div className="text-2xl font-extrabold text-emerald-900 mt-1">
                    {visit.weight_kg !== null ? `${visit.weight_kg} kg` : "—"}
                  </div>
                  {weightDiff !== null && (
                    <div
                      className={`text-xs font-semibold mt-1 ${
                        weightDiff >= 0 ? "text-emerald-700" : "text-amber-700"
                      }`}
                    >
                      {weightDiff >= 0 ? `+${weightDiff}` : weightDiff} kg so với
                      lần trước
                    </div>
                  )}
                </div>

                {/* Chiều cao */}
                <div className="rounded-2xl bg-sky-50/70 border border-sky-100 p-3.5">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-sky-800">
                    <Ruler className="w-3.5 h-3.5" /> Chiều cao
                  </div>
                  <div className="text-2xl font-extrabold text-sky-900 mt-1">
                    {visit.height_cm !== null ? `${visit.height_cm} cm` : "—"}
                  </div>
                  {heightDiff !== null && (
                    <div className="text-xs font-semibold text-sky-700 mt-1">
                      {heightDiff >= 0 ? `+${heightDiff}` : heightDiff} cm so với
                      lần trước
                    </div>
                  )}
                </div>

                {/* Chỉ số thứ 3 linh hoạt theo nhóm */}
                <div className="col-span-2 sm:col-span-1 rounded-2xl bg-violet-50/70 border border-violet-100 p-3.5">
                  {patient.patient_group === "pregnant" ? (
                    <>
                      <div className="text-xs font-medium text-violet-800">
                        Tuần thai / Tăng cân
                      </div>
                      <div className="text-2xl font-extrabold text-violet-900 mt-1">
                        {visit.extra_metrics?.gestational_weeks
                          ? `${visit.extra_metrics.gestational_weeks} tuần`
                          : visit.bmi
                            ? `BMI ${visit.bmi}`
                            : "—"}
                      </div>
                      {pregnancyGain !== null && (
                        <div className="text-xs font-semibold text-violet-700 mt-1">
                          Tăng {pregnancyGain >= 0 ? `+${pregnancyGain}` : pregnancyGain}{" "}
                          kg từ trước bầu
                        </div>
                      )}
                    </>
                  ) : (
                    <>
                      <div className="text-xs font-medium text-violet-800">
                        Chỉ số BMI
                      </div>
                      <div className="text-2xl font-extrabold text-violet-900 mt-1">
                        {visit.bmi !== null ? visit.bmi : "—"}
                      </div>
                      {patient.patient_group !== "child" && bmiClass && (
                        <div className="text-xs font-semibold text-violet-700 mt-1">
                          Phân loại: {bmiClass.label}
                        </div>
                      )}
                      {patient.patient_group === "child" &&
                        visit.extra_metrics?.head_circumference_cm && (
                          <div className="text-xs font-semibold text-violet-700 mt-1">
                            Vòng đầu: {visit.extra_metrics.head_circumference_cm}{" "}
                            cm
                          </div>
                        )}
                    </>
                  )}
                </div>
              </div>

              {/* Thông tin bổ sung nhỏ gọn */}
              <div className="mt-3 flex flex-wrap gap-2 text-xs">
                {midParentalHeight && (
                  <span className="px-3 py-1 rounded-full bg-slate-100 text-slate-700">
                    Chiều cao tiềm năng theo bố mẹ:{" "}
                    <strong>~{midParentalHeight.targetCm} cm</strong> (
                    {midParentalHeight.minCm}–{midParentalHeight.maxCm} cm)
                  </span>
                )}
                {visit.extra_metrics?.blood_pressure && (
                  <span className="px-3 py-1 rounded-full bg-slate-100 text-slate-700">
                    Huyết áp: <strong>{visit.extra_metrics.blood_pressure}</strong>
                  </span>
                )}
                {visit.extra_metrics?.blood_glucose && (
                  <span className="px-3 py-1 rounded-full bg-slate-100 text-slate-700">
                    Đường huyết: <strong>{visit.extra_metrics.blood_glucose}</strong>
                  </span>
                )}
                {visit.extra_metrics?.waist_cm && (
                  <span className="px-3 py-1 rounded-full bg-slate-100 text-slate-700">
                    Vòng eo: <strong>{visit.extra_metrics.waist_cm} cm</strong>
                  </span>
                )}
              </div>
            </section>

            {/* Biểu đồ tiến triển nếu có >= 2 lần khám */}
            {history.length >= 2 && (
              <section className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4">
                <h2 className="text-sm font-bold text-slate-800 flex items-center gap-1.5 mb-3">
                  <TrendingUp className="w-4 h-4 text-emerald-600" />
                  Biểu đồ theo dõi tiến triển ({history.length} lần khám)
                </h2>
                <NutritionGrowthChart
                  visits={history}
                  patientGroup={patient.patient_group}
                  compact
                />
              </section>
            )}

            {/* Đánh giá của bác sĩ */}
            {visit.diagnosis_summary && (
              <section className="rounded-2xl bg-emerald-50/60 border border-emerald-200/80 p-4 sm:p-5">
                <h2 className="text-sm font-bold text-emerald-900 flex items-center gap-2 mb-2">
                  <HeartPulse className="w-4 h-4 text-emerald-600" />
                  Đánh giá tình trạng dinh dưỡng
                </h2>
                <p className="text-sm sm:text-[15px] text-slate-800 leading-relaxed whitespace-pre-line">
                  {visit.diagnosis_summary}
                </p>
              </section>
            )}

            {/* Chế độ ăn & Dinh dưỡng */}
            {visit.diet_plan && (
              <section className="rounded-2xl border border-slate-200 p-4 sm:p-5">
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2 mb-2.5">
                  <ClipboardList className="w-4 h-4 text-emerald-600" />
                  Chế độ ăn & Dinh dưỡng khuyến nghị
                </h2>
                <div className="text-sm sm:text-[15px] text-slate-700 leading-relaxed whitespace-pre-line">
                  {visit.diet_plan}
                </div>
              </section>
            )}

            {/* Hướng dẫn bổ sung vi chất / sản phẩm */}
            {Array.isArray(visit.supplement_plan) &&
              visit.supplement_plan.length > 0 && (
                <section className="rounded-2xl border border-slate-200 p-4 sm:p-5">
                  <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2 mb-3">
                    <Pill className="w-4 h-4 text-teal-600" />
                    Hướng dẫn bổ sung vi chất / dinh dưỡng
                  </h2>
                  <div className="space-y-2.5">
                    {visit.supplement_plan.map((item, idx) => (
                      <div
                        key={idx}
                        className="rounded-xl bg-teal-50/50 border border-teal-100 p-3.5"
                      >
                        <div className="font-bold text-slate-900 text-sm sm:text-[15px]">
                          {idx + 1}. {item.name}
                        </div>
                        <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs sm:text-sm text-slate-700">
                          {item.dosage && (
                            <span>
                              <strong className="text-teal-800">Liều dùng:</strong>{" "}
                              {item.dosage}
                            </span>
                          )}
                          {item.timing && (
                            <span>
                              <strong className="text-teal-800">Thời điểm:</strong>{" "}
                              {item.timing}
                            </span>
                          )}
                          {item.duration && (
                            <span>
                              <strong className="text-teal-800">Thời gian:</strong>{" "}
                              {item.duration}
                            </span>
                          )}
                        </div>
                        {item.notes && (
                          <div className="mt-1 text-xs text-slate-600">
                            Ghi chú: {item.notes}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              )}

            {/* Lời dặn theo dõi tại nhà */}
            {visit.home_care_notes && (
              <section className="rounded-2xl bg-amber-50/60 border border-amber-200/80 p-4 sm:p-5">
                <h2 className="text-sm font-bold text-amber-900 flex items-center gap-2 mb-2">
                  <Sparkles className="w-4 h-4 text-amber-600" />
                  Lời dặn theo dõi tại nhà
                </h2>
                <div className="text-sm sm:text-[15px] text-slate-800 leading-relaxed whitespace-pre-line">
                  {visit.home_care_notes}
                </div>
              </section>
            )}

            {/* Lịch hẹn tái khám */}
            {visit.next_visit_date && (
              <section className="rounded-2xl bg-gradient-to-r from-blue-50 to-sky-50 border border-blue-200 p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-bold uppercase tracking-wide text-blue-700 flex items-center gap-1.5">
                      <Calendar className="w-4 h-4" />
                      Lịch hẹn tái khám định kỳ
                    </div>
                    <div className="text-xl font-extrabold text-blue-950 mt-1">
                      {formatDateVN(visit.next_visit_date)}
                    </div>
                    {visit.next_visit_goal && (
                      <p className="text-xs sm:text-sm text-blue-900/80 mt-1">
                        Mục tiêu đánh giá lại: {visit.next_visit_goal}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={handleDownloadCalendar}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-600 text-white text-xs sm:text-sm font-semibold hover:bg-blue-700 shadow-sm cursor-pointer print:hidden"
                  >
                    <Download className="w-4 h-4" />
                    Thêm vào lịch điện thoại
                  </button>
                </div>
              </section>
            )}

            {/* Nút liên hệ tư vấn trực tiếp với bác sĩ */}
            <section className="rounded-2xl bg-slate-900 text-white p-5 print:hidden">
              <div className="text-sm font-bold mb-1">
                Cần hỏi thêm hoặc trao đổi trong quá trình thực hiện?
              </div>
              <p className="text-xs text-slate-300 mb-4">
                Mọi điều chỉnh chế độ ăn hoặc bổ sung vi chất nên được trao đổi
                trực tiếp với bác sĩ phụ trách để phù hợp nhất với thể trạng
                hiện tại.
              </p>
              <div className="flex flex-wrap gap-2.5">
                <a
                  href={APP_CONFIG.nutritionDoctor.zalo}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 min-w-[200px] inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-sm transition-colors"
                >
                  <MessageCircle className="w-4 h-4" />
                  Nhắn Zalo bác sĩ tư vấn
                </a>
                <a
                  href={`tel:${APP_CONFIG.nutritionDoctor.phoneRaw}`}
                  className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-white/10 hover:bg-white/20 text-white font-semibold text-sm transition-colors"
                >
                  <Phone className="w-4 h-4" />
                  {APP_CONFIG.nutritionDoctor.phone}
                </a>
              </div>
            </section>
          </div>

          {/* Footer thương hiệu */}
          <footer className="bg-slate-50 border-t border-slate-200 px-5 py-4 text-xs text-slate-500 flex flex-wrap items-center justify-between gap-2">
            <div>
              <strong className="text-slate-700">{APP_CONFIG.shopName}</strong>
              <span className="mx-1.5">•</span>
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3 h-3" />
                {APP_CONFIG.shopAddress}
              </span>
            </div>
            <div>
              Liên hệ bác sĩ: {APP_CONFIG.nutritionDoctor.phone}
            </div>
          </footer>
        </article>
      </div>

      {/* Thanh hành động cố định dưới đáy cho khách xem trên điện thoại */}
      <div className="fixed bottom-0 inset-x-0 z-40 sm:hidden print:hidden bg-white/95 backdrop-blur border-t border-slate-200 px-3 pt-2.5 pb-[calc(0.65rem+env(safe-area-inset-bottom))] shadow-[0_-4px_20px_rgba(0,0,0,0.08)]">
        <div className="max-w-md mx-auto flex gap-2">
          <a
            href={APP_CONFIG.nutritionDoctor.zalo}
            target="_blank"
            rel="noopener noreferrer"
            className="flex-1 inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-blue-600 active:bg-blue-700 text-white font-bold text-sm shadow-sm"
          >
            <MessageCircle className="w-4 h-4" />
            Nhắn Zalo bác sĩ
          </a>
          {visit.next_visit_date ? (
            <button
              type="button"
              onClick={handleDownloadCalendar}
              className="inline-flex items-center justify-center gap-1.5 py-3 px-3.5 rounded-xl bg-emerald-600 active:bg-emerald-700 text-white font-bold text-sm cursor-pointer"
            >
              <Calendar className="w-4 h-4" />
              Lưu lịch
            </button>
          ) : (
            <button
              type="button"
              disabled={savingImage}
              onClick={handleSaveSlipImage}
              className="inline-flex items-center justify-center gap-1.5 py-3 px-3.5 rounded-xl bg-emerald-600 active:bg-emerald-700 text-white font-bold text-sm cursor-pointer disabled:opacity-50"
            >
              <ImageDown className="w-4 h-4" />
              Lưu ảnh
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
