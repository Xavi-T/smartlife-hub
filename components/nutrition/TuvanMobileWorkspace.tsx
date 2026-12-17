"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert,
  Button,
  Collapse,
  Empty,
  Input,
  Popconfirm,
  Select,
  Spin,
  Tag,
  message,
} from "antd";
import {
  ArrowLeftOutlined,
  CalendarOutlined,
  DeleteOutlined,
  EditOutlined,
  ExportOutlined,
  LockOutlined,
  MedicineBoxOutlined,
  MessageOutlined,
  PhoneOutlined,
  PlusOutlined,
  ReloadOutlined,
  SearchOutlined,
  TeamOutlined,
  UserAddOutlined,
  WarningOutlined,
} from "@ant-design/icons";
import { Delete, ShieldCheck, Loader2 } from "lucide-react";
import type {
  FollowupStatus,
  NutritionContact,
  NutritionPatient,
  NutritionPatientListItem,
  NutritionVisit,
  PatientGroup,
} from "@/types/nutrition";
import {
  FOLLOWUP_STATUS_META,
  PATIENT_GROUP_META,
  buildPublicSlipUrl,
  buildZaloChatUrl,
  buildZaloReminderMessage,
  calculateMidParentalHeight,
  formatAgeLabel,
  formatDateVN,
  getAdultBmiClassification,
} from "@/lib/nutritionHelpers";
import { APP_CONFIG } from "@/lib/appConfig";
import { PatientFormModal } from "@/components/nutrition/PatientFormModal";
import { VisitFormDrawer } from "@/components/nutrition/VisitFormDrawer";
import { ZaloShareModal } from "@/components/nutrition/ZaloShareModal";
import { NutritionGrowthChart } from "@/components/nutrition/NutritionGrowthChart";

interface TuvanMobileWorkspaceProps {
  initialUnlocked: boolean;
}

interface FollowupRow extends NutritionVisit {
  bucket: "today" | "upcoming" | "overdue" | "future" | "completed";
  patient: NutritionPatient & { contact: NutritionContact };
}

type SiblingPatient = Pick<
  NutritionPatient,
  "id" | "full_name" | "nickname" | "patient_group" | "gender" | "birth_date"
>;

const PIN_LENGTH = 6;

const GROUP_FILTERS: Array<{ value: PatientGroup | "all"; label: string }> = [
  { value: "all", label: "Tất cả" },
  { value: "child", label: "Trẻ em" },
  { value: "pregnant", label: "Mẹ bầu" },
  { value: "elderly", label: "Lớn tuổi" },
  { value: "adult", label: "Người lớn" },
];

export function TuvanMobileWorkspace({
  initialUnlocked,
}: TuvanMobileWorkspaceProps) {
  const [messageApi, contextHolder] = message.useMessage();
  const [unlocked, setUnlocked] = useState(initialUnlocked);

  // PIN Lock state
  const [pinDigits, setPinDigits] = useState<string[]>([]);
  const [pinError, setPinError] = useState("");
  const [pinSubmitting, setPinSubmitting] = useState(false);

  // Main Navigation state (zero page reloads!)
  const [activeTab, setActiveTab] = useState<"patients" | "followups">(
    "patients",
  );
  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(
    null,
  );

  // Patients list state
  const [patients, setPatients] = useState<NutritionPatientListItem[]>([]);
  const [stats, setStats] = useState({
    totalPatients: 0,
    todayVisits: 0,
    weekVisits: 0,
    upcomingFollowups: 0,
    overdueFollowups: 0,
  });
  const [loadingPatients, setLoadingPatients] = useState(false);
  const [schemaNotReady, setSchemaNotReady] = useState(false);
  const [search, setSearch] = useState("");
  const [groupFilter, setGroupFilter] = useState<PatientGroup | "all">("all");

  // Patient detail state
  const [detailPatient, setDetailPatient] = useState<
    (NutritionPatient & { contact: NutritionContact }) | null
  >(null);
  const [detailVisits, setDetailVisits] = useState<NutritionVisit[]>([]);
  const [detailSiblings, setDetailSiblings] = useState<SiblingPatient[]>([]);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Followups state
  const [followups, setFollowups] = useState<FollowupRow[]>([]);
  const [followupFilter, setFollowupFilter] = useState<
    "due" | "today" | "overdue" | "completed"
  >("due");
  const [loadingFollowups, setLoadingFollowups] = useState(false);

  // Modals / Drawers
  const [isPatientModalOpen, setIsPatientModalOpen] = useState(false);
  const [editingPatient, setEditingPatient] = useState<
    (NutritionPatient & { contact: NutritionContact }) | null
  >(null);
  const [presetContact, setPresetContact] = useState<NutritionContact | null>(
    null,
  );
  const [isVisitDrawerOpen, setIsVisitDrawerOpen] = useState(false);
  const [visitTargetPatient, setVisitTargetPatient] = useState<
    (NutritionPatient & { contact: NutritionContact }) | null
  >(null);
  const [visitPrevious, setVisitPrevious] = useState<NutritionVisit | null>(
    null,
  );
  const [editingVisit, setEditingVisit] = useState<NutritionVisit | null>(null);
  const [sharingPayload, setSharingPayload] = useState<{
    visit: NutritionVisit;
    patient: NutritionPatient;
    contact: NutritionContact;
  } | null>(null);

  // ---------- PIN UNLOCK LOGIC ----------
  const submitPin = useCallback(
    async (fullPin: string) => {
      if (fullPin.length !== PIN_LENGTH || pinSubmitting) return;
      try {
        setPinSubmitting(true);
        setPinError("");
        const res = await fetch("/api/auth/pin", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ pin: fullPin }),
        });
        const data = await res.json();
        if (!res.ok) {
          setPinError(data.error || "Mã mở khóa không đúng");
          setPinDigits([]);
          return;
        }
        setUnlocked(true);
        setPinDigits([]);
      } catch {
        setPinError("Lỗi kết nối, vui lòng thử lại");
        setPinDigits([]);
      } finally {
        setPinSubmitting(false);
      }
    },
    [pinSubmitting],
  );

  const pressPinKey = useCallback(
    (num: string) => {
      if (pinSubmitting) return;
      setPinError("");
      setPinDigits((prev) => {
        if (prev.length >= PIN_LENGTH) return prev;
        const next = [...prev, num];
        if (next.length === PIN_LENGTH) {
          submitPin(next.join(""));
        }
        return next;
      });
    },
    [pinSubmitting, submitPin],
  );

  const backspacePin = useCallback(() => {
    if (pinSubmitting) return;
    setPinDigits((prev) => prev.slice(0, -1));
  }, [pinSubmitting]);

  useEffect(() => {
    if (unlocked) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) {
        pressPinKey(e.key);
      } else if (e.key === "Backspace") {
        backspacePin();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [unlocked, pressPinKey, backspacePin]);

  const handleLock = async () => {
    await fetch("/api/auth/pin", { method: "DELETE" });
    setUnlocked(false);
    setSelectedPatientId(null);
    setPinDigits([]);
  };

  // ---------- DATA FETCHERS ----------
  const fetchPatients = useCallback(
    async (searchText = search, group = groupFilter) => {
      if (!unlocked) return;
      try {
        setLoadingPatients(true);
        const params = new URLSearchParams();
        if (searchText.trim()) params.set("search", searchText.trim());
        if (group !== "all") params.set("group", group);

        const res = await fetch(
          `/api/admin/nutrition/patients?${params.toString()}`,
        );
        if (res.status === 401) {
          setUnlocked(false);
          return;
        }
        const data = await res.json();
        if (!res.ok) {
          if (data.code === "SCHEMA_NOT_READY") {
            setSchemaNotReady(true);
            return;
          }
          throw new Error(data.error || "Lỗi tải danh sách");
        }
        setSchemaNotReady(false);
        setPatients(data.patients || []);
        if (data.stats) setStats(data.stats);
      } catch (err) {
        messageApi.error(
          err instanceof Error ? err.message : "Không thể tải danh sách",
        );
      } finally {
        setLoadingPatients(false);
      }
    },
    [unlocked, search, groupFilter, messageApi],
  );

  const fetchPatientDetail = useCallback(
    async (patientId: string, openVisitAfterLoad = false) => {
      if (!unlocked) return;
      try {
        setLoadingDetail(true);
        const res = await fetch(`/api/admin/nutrition/patients/${patientId}`);
        if (res.status === 401) {
          setUnlocked(false);
          return;
        }
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Không thể tải hồ sơ");

        setDetailPatient(data.patient);
        setDetailVisits(data.visits || []);
        setDetailSiblings(data.siblings || []);

        if (openVisitAfterLoad && data.patient) {
          setVisitTargetPatient(data.patient);
          setVisitPrevious((data.visits || [])[0] || null);
          setEditingVisit(null);
          setIsVisitDrawerOpen(true);
        }
      } catch (err) {
        messageApi.error(
          err instanceof Error ? err.message : "Lỗi tải chi tiết hồ sơ",
        );
      } finally {
        setLoadingDetail(false);
      }
    },
    [unlocked, messageApi],
  );

  const fetchFollowups = useCallback(async () => {
    if (!unlocked) return;
    try {
      setLoadingFollowups(true);
      const res = await fetch("/api/admin/nutrition/follow-ups");
      if (res.status === 401) {
        setUnlocked(false);
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        if (data.code === "SCHEMA_NOT_READY") {
          setSchemaNotReady(true);
          return;
        }
        throw new Error(data.error || "Không thể tải lịch hẹn");
      }
      setFollowups(data.followups || []);
    } catch (err) {
      messageApi.error(
        err instanceof Error ? err.message : "Lỗi tải lịch hẹn",
      );
    } finally {
      setLoadingFollowups(false);
    }
  }, [unlocked, messageApi]);

  useEffect(() => {
    if (!unlocked) return;
    const timer = setTimeout(() => {
      fetchPatients(search, groupFilter);
    }, 220);
    return () => clearTimeout(timer);
  }, [unlocked, search, groupFilter, fetchPatients]);

  useEffect(() => {
    if (unlocked && activeTab === "followups") {
      fetchFollowups();
    }
  }, [unlocked, activeTab, fetchFollowups]);

  const openPatientView = (patientId: string, startExam = false) => {
    setSelectedPatientId(patientId);
    fetchPatientDetail(patientId, startExam);
  };

  const handleQuickExamFromList = (patientId: string) => {
    openPatientView(patientId, true);
  };

  const handleDeleteVisit = async (visitId: string) => {
    try {
      const res = await fetch(`/api/admin/nutrition/visits/${visitId}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Xóa thất bại");
      messageApi.success("Đã xóa lần khám");
      if (selectedPatientId) fetchPatientDetail(selectedPatientId);
      fetchPatients();
    } catch {
      messageApi.error("Không thể xóa lần khám");
    }
  };

  const handleUpdateFollowupStatus = async (
    visitId: string,
    status: FollowupStatus,
  ) => {
    try {
      const res = await fetch(`/api/admin/nutrition/visits/${visitId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ followup_status: status }),
      });
      if (!res.ok) throw new Error("Cập nhật thất bại");
      messageApi.success("Đã cập nhật trạng thái");
      fetchFollowups();
      fetchPatients();
    } catch {
      messageApi.error("Không thể cập nhật trạng thái");
    }
  };

  const handleReminderZalo = async (row: FollowupRow) => {
    const shareUrl = buildPublicSlipUrl(
      row.share_token,
      typeof window !== "undefined" ? window.location.origin : undefined,
    );
    const text = buildZaloReminderMessage({
      visit: row,
      patient: row.patient,
      contact: row.patient.contact,
      shareUrl,
    });

    try {
      await navigator.clipboard.writeText(text);
      messageApi.success("Đã copy tin nhắn nhắc lịch — dán vào Zalo!");
    } catch {
      // Ignore clipboard failure
    }

    if (row.followup_status === "pending") {
      handleUpdateFollowupStatus(row.id, "reminded");
    }

    if (row.patient?.contact?.zalo_phone) {
      window.open(
        buildZaloChatUrl(row.patient.contact.zalo_phone),
        "_blank",
        "noopener",
      );
    }
  };

  const filteredFollowups = useMemo(() => {
    switch (followupFilter) {
      case "today":
        return followups.filter((f) => f.bucket === "today");
      case "overdue":
        return followups.filter((f) => f.bucket === "overdue");
      case "completed":
        return followups.filter((f) => f.bucket === "completed");
      default:
        return followups.filter(
          (f) =>
            f.bucket === "overdue" ||
            f.bucket === "today" ||
            f.bucket === "upcoming",
        );
    }
  }, [followups, followupFilter]);

  const totalDue = stats.upcomingFollowups + stats.overdueFollowups;
  const todayIso = new Date().toISOString().slice(0, 10);

  // =========================================================
  // MÀN HÌNH KHÓA MÃ PIN 6 SỐ (GỌN NHẸ, KHÔNG HEADER THỪA)
  // =========================================================
  if (!unlocked) {
    return (
      <div className="min-h-[100dvh] bg-gradient-to-b from-emerald-50 via-white to-slate-50 flex flex-col items-center justify-center px-5 py-8 select-none">
        {contextHolder}
        <div className="w-full max-w-xs flex flex-col items-center">
          <div className="w-14 h-14 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-lg shadow-emerald-600/25 mb-4">
            {pinSubmitting ? (
              <Loader2 className="w-7 h-7 animate-spin" />
            ) : (
              <ShieldCheck className="w-7 h-7" />
            )}
          </div>

          <h1 className="text-xl font-extrabold text-slate-900 tracking-tight">
            {APP_CONFIG.shopName}
          </h1>
          <p className="text-xs text-slate-500 mt-1 mb-6">
            Nhập mã mở khóa 6 số để vào hồ sơ tư vấn
          </p>

          {/* 6 chấm tròn PIN kiểu mobile app */}
          <div className="flex items-center justify-center gap-3.5 mb-3">
            {Array.from({ length: PIN_LENGTH }).map((_, i) => {
              const filled = i < pinDigits.length;
              return (
                <div
                  key={i}
                  className={`w-4 h-4 rounded-full transition-all duration-150 ${
                    pinError
                      ? "bg-red-500 scale-110"
                      : filled
                        ? "bg-emerald-600 scale-110"
                        : "bg-slate-200 border border-slate-300"
                  }`}
                />
              );
            })}
          </div>

          <div className="h-5 mb-5 text-center">
            {pinError && (
              <span className="text-xs font-semibold text-red-600">
                {pinError}
              </span>
            )}
          </div>

          {/* Bàn phím số lớn tối ưu thao tác ngón cái */}
          <div className="grid grid-cols-3 gap-3.5 w-full">
            {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((num) => (
              <button
                key={num}
                type="button"
                disabled={pinSubmitting}
                onClick={() => pressPinKey(num)}
                className="h-16 rounded-2xl bg-white border border-slate-200 shadow-sm active:scale-95 active:bg-emerald-50 text-2xl font-bold text-slate-800 transition-all cursor-pointer disabled:opacity-50"
              >
                {num}
              </button>
            ))}
            <button
              type="button"
              disabled={pinSubmitting}
              onClick={() => {
                setPinDigits([]);
                setPinError("");
              }}
              className="h-16 rounded-2xl text-xs font-semibold text-slate-500 active:bg-slate-100 cursor-pointer"
            >
              Xóa hết
            </button>
            <button
              type="button"
              disabled={pinSubmitting}
              onClick={() => pressPinKey("0")}
              className="h-16 rounded-2xl bg-white border border-slate-200 shadow-sm active:scale-95 active:bg-emerald-50 text-2xl font-bold text-slate-800 transition-all cursor-pointer disabled:opacity-50"
            >
              0
            </button>
            <button
              type="button"
              disabled={pinSubmitting}
              onClick={backspacePin}
              aria-label="Xóa số"
              className="h-16 rounded-2xl flex items-center justify-center text-slate-600 active:bg-red-50 active:text-red-600 cursor-pointer"
            >
              <Delete className="w-6 h-6" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================
  // KHÔNG GIAN LÀM VIỆC DI ĐỘNG /tuvan (KHÔNG HEADER THỪA)
  // =========================================================
  const detailMeta = detailPatient?.profile_metadata || {};
  const detailMidParental =
    detailPatient?.patient_group === "child"
      ? calculateMidParentalHeight(
          detailMeta.father_height_cm,
          detailMeta.mother_height_cm,
          detailPatient.gender,
        )
      : null;

  return (
    <div className="min-h-[100dvh] bg-slate-50 pb-24">
      {contextHolder}

      <div className="max-w-xl mx-auto px-3 pt-3">
        {schemaNotReady && (
          <Alert
            type="warning"
            showIcon
            className="mb-3"
            message="Chưa chạy SQL khởi tạo bảng trên Supabase"
            description="Chạy file database/nutrition_schema.sql trong Supabase SQL Editor (1 lần duy nhất) rồi bấm tải lại."
            action={
              <Button size="small" onClick={() => fetchPatients()}>
                Thử lại
              </Button>
            }
          />
        )}

        {/* ==================== CHẾ ĐỘ XEM CHI TIẾT 1 KHÁCH ==================== */}
        {selectedPatientId ? (
          <div className="space-y-3">
            {/* Thanh thao tác siêu gọn 1 dòng */}
            <div className="sticky top-0 z-20 -mx-3 px-3 py-2 bg-slate-50/95 backdrop-blur border-b border-slate-200/70 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setSelectedPatientId(null);
                  setDetailPatient(null);
                  fetchPatients();
                }}
                className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-700 active:text-emerald-700 py-1 pr-2 cursor-pointer"
              >
                <ArrowLeftOutlined />
                <span>Danh sách</span>
              </button>

              {detailPatient && (
                <div className="flex items-center gap-1.5">
                  <Button
                    size="small"
                    icon={<EditOutlined />}
                    onClick={() => {
                      setEditingPatient(detailPatient);
                      setPresetContact(null);
                      setIsPatientModalOpen(true);
                    }}
                  >
                    Sửa
                  </Button>
                  <Button
                    size="small"
                    icon={<UserAddOutlined />}
                    onClick={() => {
                      setEditingPatient(null);
                      setPresetContact(detailPatient.contact);
                      setIsPatientModalOpen(true);
                    }}
                  >
                    + Người thân
                  </Button>
                </div>
              )}
            </div>

            {loadingDetail || !detailPatient ? (
              <div className="py-16 text-center">
                <Spin size="large" />
              </div>
            ) : (
              <>
                {/* Thẻ tóm tắt khách hàng */}
                <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <h1 className="text-lg font-extrabold text-slate-900">
                          {detailPatient.full_name}
                          {detailPatient.nickname
                            ? ` (${detailPatient.nickname})`
                            : ""}
                        </h1>
                        <Tag
                          color={
                            PATIENT_GROUP_META[detailPatient.patient_group]
                              .color
                          }
                          style={{ margin: 0 }}
                        >
                          {
                            PATIENT_GROUP_META[detailPatient.patient_group]
                              .shortLabel
                          }
                        </Tag>
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {detailPatient.gender === "male" ? "Nam" : "Nữ"} •{" "}
                        {formatAgeLabel(
                          detailPatient.birth_date,
                          detailPatient.patient_group,
                        )}
                      </div>
                    </div>
                    <a
                      href={buildZaloChatUrl(
                        detailPatient.contact?.zalo_phone || "",
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-blue-50 text-blue-700 text-xs font-bold"
                    >
                      <PhoneOutlined />
                      {detailPatient.contact?.zalo_phone}
                    </a>
                  </div>

                  {/* Thành viên khác cùng SĐT Zalo */}
                  {detailSiblings.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-100">
                      <span className="text-[11px] text-slate-500">
                        Cùng gia đình:
                      </span>
                      {detailSiblings.map((sib) => (
                        <button
                          key={sib.id}
                          type="button"
                          onClick={() => openPatientView(sib.id)}
                          className="px-2.5 py-1 rounded-full bg-sky-50 border border-sky-200 text-sky-800 text-xs font-semibold cursor-pointer"
                        >
                          {sib.full_name}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Cảnh báo dị ứng / bệnh nền */}
                  {(detailPatient.allergies ||
                    detailPatient.medical_history) && (
                    <div className="rounded-xl bg-amber-50 border border-amber-200 p-2.5 text-xs space-y-1">
                      {detailPatient.allergies && (
                        <div className="text-red-700">
                          <WarningOutlined /> <strong>Dị ứng:</strong>{" "}
                          {detailPatient.allergies}
                        </div>
                      )}
                      {detailPatient.medical_history && (
                        <div className="text-amber-900">
                          <strong>Bệnh nền / Tiền sử:</strong>{" "}
                          {detailPatient.medical_history}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Thông tin phụ thu gọn */}
                  <Collapse
                    size="small"
                    ghost
                    items={[
                      {
                        key: "meta",
                        label: (
                          <span className="text-xs font-semibold text-slate-600">
                            Xem chi tiết bố mẹ / thai kỳ / ghi chú
                          </span>
                        ),
                        children: (
                          <div className="text-xs text-slate-700 space-y-1.5">
                            <div>
                              Người liên hệ:{" "}
                              <strong>
                                {detailPatient.contact?.contact_name}
                              </strong>{" "}
                              ({detailPatient.contact?.contact_relation})
                            </div>
                            {detailPatient.birth_date && (
                              <div>
                                Ngày sinh:{" "}
                                {formatDateVN(detailPatient.birth_date)}
                              </div>
                            )}
                            {detailPatient.patient_group === "child" && (
                              <>
                                {(detailMeta.mother_name ||
                                  detailMeta.mother_height_cm) && (
                                  <div>
                                    Mẹ: {detailMeta.mother_name || "—"}{" "}
                                    {detailMeta.mother_height_cm
                                      ? `(${detailMeta.mother_height_cm} cm)`
                                      : ""}
                                  </div>
                                )}
                                {(detailMeta.father_name ||
                                  detailMeta.father_height_cm) && (
                                  <div>
                                    Bố: {detailMeta.father_name || "—"}{" "}
                                    {detailMeta.father_height_cm
                                      ? `(${detailMeta.father_height_cm} cm)`
                                      : ""}
                                  </div>
                                )}
                                {detailMidParental && (
                                  <div className="text-blue-700 font-semibold">
                                    Chiều cao tiềm năng: ~
                                    {detailMidParental.targetCm} cm (
                                    {detailMidParental.minCm}–
                                    {detailMidParental.maxCm} cm)
                                  </div>
                                )}
                              </>
                            )}
                            {detailPatient.patient_group === "pregnant" && (
                              <>
                                {detailMeta.due_date && (
                                  <div>
                                    Dự sinh: {formatDateVN(detailMeta.due_date)}
                                  </div>
                                )}
                                {detailMeta.pre_pregnancy_weight_kg && (
                                  <div>
                                    Cân trước bầu:{" "}
                                    {detailMeta.pre_pregnancy_weight_kg} kg
                                  </div>
                                )}
                              </>
                            )}
                            {detailMeta.current_medications && (
                              <div>
                                Thuốc đang dùng: {detailMeta.current_medications}
                              </div>
                            )}
                            {detailPatient.notes && (
                              <div className="text-slate-500">
                                Ghi chú nội bộ: {detailPatient.notes}
                              </div>
                            )}
                          </div>
                        ),
                      },
                    ]}
                  />
                </div>

                {/* Biểu đồ tiến triển */}
                {detailVisits.length >= 2 && (
                  <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-sm">
                    <div className="text-xs font-bold text-slate-700 mb-2">
                      Biểu đồ diễn tiến ({detailVisits.length} lần khám)
                    </div>
                    <NutritionGrowthChart
                      visits={detailVisits}
                      patientGroup={detailPatient.patient_group}
                      compact
                    />
                  </div>
                )}

                {/* Danh sách lịch sử khám */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
                      Lịch sử khám ({detailVisits.length})
                    </span>
                  </div>

                  {detailVisits.length === 0 ? (
                    <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center">
                      <Empty
                        description="Chưa có lần khám nào"
                        image={Empty.PRESENTED_IMAGE_SIMPLE}
                      >
                        <Button
                          type="primary"
                          size="large"
                          icon={<MedicineBoxOutlined />}
                          style={{ backgroundColor: "#059669" }}
                          onClick={() => {
                            setVisitTargetPatient(detailPatient);
                            setVisitPrevious(null);
                            setEditingVisit(null);
                            setIsVisitDrawerOpen(true);
                          }}
                        >
                          Ghi nhận lần khám đầu tiên
                        </Button>
                      </Empty>
                    </div>
                  ) : (
                    detailVisits.map((visit, idx) => {
                      const prev = detailVisits[idx + 1] || null;
                      const wDiff =
                        visit.weight_kg !== null && prev?.weight_kg !== null
                          ? Math.round(
                              (Number(visit.weight_kg) -
                                Number(prev.weight_kg)) *
                                100,
                            ) / 100
                          : null;
                      const hDiff =
                        visit.height_cm !== null && prev?.height_cm !== null
                          ? Math.round(
                              (Number(visit.height_cm) -
                                Number(prev.height_cm)) *
                                100,
                            ) / 100
                          : null;
                      const bmiClass = getAdultBmiClassification(visit.bmi);
                      const slipUrl = buildPublicSlipUrl(
                        visit.share_token,
                        typeof window !== "undefined"
                          ? window.location.origin
                          : undefined,
                      );

                      return (
                        <div
                          key={visit.id}
                          className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-sm space-y-2.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              <Tag
                                color={idx === 0 ? "green" : "default"}
                                style={{ margin: 0 }}
                              >
                                Lần {detailVisits.length - idx}
                              </Tag>
                              <strong className="text-sm text-slate-900">
                                {formatDateVN(visit.visit_date)}
                              </strong>
                            </div>
                            <div className="flex items-center gap-1">
                              <Button
                                size="small"
                                icon={<EditOutlined />}
                                onClick={() => {
                                  setVisitTargetPatient(detailPatient);
                                  setVisitPrevious(prev);
                                  setEditingVisit(visit);
                                  setIsVisitDrawerOpen(true);
                                }}
                              />
                              <Popconfirm
                                title="Xóa lần khám này?"
                                okText="Xóa"
                                cancelText="Hủy"
                                okButtonProps={{ danger: true }}
                                onConfirm={() => handleDeleteVisit(visit.id)}
                              >
                                <Button
                                  size="small"
                                  danger
                                  icon={<DeleteOutlined />}
                                />
                              </Popconfirm>
                            </div>
                          </div>

                          {/* Chỉ số */}
                          <div className="flex flex-wrap gap-1.5">
                            {visit.weight_kg !== null && (
                              <Tag color="green" style={{ margin: 0 }}>
                                <strong>{visit.weight_kg} kg</strong>
                                {wDiff !== null
                                  ? ` (${wDiff >= 0 ? `+${wDiff}` : wDiff})`
                                  : ""}
                              </Tag>
                            )}
                            {visit.height_cm !== null && (
                              <Tag color="blue" style={{ margin: 0 }}>
                                <strong>{visit.height_cm} cm</strong>
                                {hDiff !== null
                                  ? ` (${hDiff >= 0 ? `+${hDiff}` : hDiff})`
                                  : ""}
                              </Tag>
                            )}
                            {visit.bmi !== null && (
                              <Tag color="geekblue" style={{ margin: 0 }}>
                                BMI {visit.bmi}
                                {detailPatient.patient_group !== "child" &&
                                bmiClass
                                  ? ` (${bmiClass.label})`
                                  : ""}
                              </Tag>
                            )}
                            {visit.extra_metrics?.gestational_weeks && (
                              <Tag color="magenta" style={{ margin: 0 }}>
                                {visit.extra_metrics.gestational_weeks} tuần thai
                              </Tag>
                            )}
                          </div>

                          {visit.diagnosis_summary && (
                            <div className="text-xs sm:text-sm bg-emerald-50/70 rounded-xl p-2.5 text-slate-800 whitespace-pre-line">
                              <strong className="text-emerald-800">
                                Đánh giá:{" "}
                              </strong>
                              {visit.diagnosis_summary}
                            </div>
                          )}

                          {visit.diet_plan && (
                            <div className="text-xs text-slate-600 whitespace-pre-line line-clamp-4">
                              <strong className="text-slate-800">
                                Chế độ ăn:{" "}
                              </strong>
                              {visit.diet_plan}
                            </div>
                          )}

                          {visit.next_visit_date && (
                            <div className="text-xs bg-blue-50 text-blue-800 rounded-xl px-2.5 py-1.5 flex items-center justify-between">
                              <span>
                                <CalendarOutlined /> Hẹn tái khám:{" "}
                                <strong>
                                  {formatDateVN(visit.next_visit_date)}
                                </strong>
                              </span>
                              <Tag
                                color={
                                  FOLLOWUP_STATUS_META[visit.followup_status]
                                    ?.color
                                }
                                style={{ margin: 0 }}
                              >
                                {
                                  FOLLOWUP_STATUS_META[visit.followup_status]
                                    ?.label
                                }
                              </Tag>
                            </div>
                          )}

                          {/* 2 nút gửi khách cực rõ */}
                          <div className="grid grid-cols-2 gap-2 pt-1">
                            <Button
                              type="primary"
                              style={{
                                backgroundColor: "#0068ff",
                                fontWeight: 600,
                              }}
                              icon={<MessageOutlined />}
                              onClick={() =>
                                setSharingPayload({
                                  visit,
                                  patient: detailPatient,
                                  contact: detailPatient.contact,
                                })
                              }
                            >
                              Gửi Zalo khách
                            </Button>
                            <Button
                              icon={<ExportOutlined />}
                              onClick={() =>
                                window.open(slipUrl, "_blank", "noopener")
                              }
                            >
                              Xem phiếu
                            </Button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Thanh hành động cố định dưới đáy trong màn hình chi tiết khách */}
                <div className="fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur border-t border-slate-200 px-3 pt-2.5 pb-[calc(0.65rem+env(safe-area-inset-bottom))] shadow-[0_-4px_20px_rgba(0,0,0,0.08)]">
                  <div className="max-w-xl mx-auto flex gap-2">
                    <Button
                      type="primary"
                      size="large"
                      block
                      icon={<MedicineBoxOutlined />}
                      onClick={() => {
                        setVisitTargetPatient(detailPatient);
                        setVisitPrevious(detailVisits[0] || null);
                        setEditingVisit(null);
                        setIsVisitDrawerOpen(true);
                      }}
                      style={{
                        backgroundColor: "#059669",
                        height: 46,
                        fontSize: 15,
                        fontWeight: 700,
                      }}
                    >
                      + Ghi nhận lần khám mới
                    </Button>
                    {detailVisits[0] && (
                      <Button
                        type="primary"
                        size="large"
                        icon={<MessageOutlined />}
                        onClick={() =>
                          setSharingPayload({
                            visit: detailVisits[0],
                            patient: detailPatient,
                            contact: detailPatient.contact,
                          })
                        }
                        style={{
                          backgroundColor: "#0068ff",
                          height: 46,
                          fontWeight: 600,
                        }}
                      >
                        Zalo
                      </Button>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        ) : activeTab === "patients" ? (
          /* ==================== TAB 1: DANH SÁCH HỒ SƠ ==================== */
          <div className="space-y-3">
            {/* Thanh tìm kiếm dính gọn trên cùng (không header cồng kềnh) */}
            <div className="sticky top-0 z-20 -mx-3 px-3 pt-1 pb-2.5 bg-slate-50/95 backdrop-blur space-y-2">
              <div className="flex items-center gap-2">
                <Input
                  allowClear
                  size="large"
                  prefix={<SearchOutlined className="text-slate-400" />}
                  placeholder="Tìm SĐT Zalo, tên bé, bố mẹ..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  style={{ fontSize: 16, borderRadius: 14 }}
                />
                <Button
                  size="large"
                  icon={<ReloadOutlined />}
                  loading={loadingPatients}
                  onClick={() => fetchPatients()}
                  style={{ borderRadius: 12 }}
                />
                <Button
                  size="large"
                  icon={<LockOutlined />}
                  title="Khóa màn hình"
                  onClick={handleLock}
                  style={{ borderRadius: 12 }}
                />
              </div>

              {/* Filter pills + Mini counters */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex gap-1.5 overflow-x-auto pb-0.5">
                  {GROUP_FILTERS.map((opt) => {
                    const active = groupFilter === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setGroupFilter(opt.value)}
                        className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap border transition-all cursor-pointer ${
                          active
                            ? "bg-emerald-600 text-white border-emerald-600"
                            : "bg-white text-slate-600 border-slate-200"
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between text-[11px] text-slate-500 px-1">
                <span>
                  Tổng: <strong className="text-slate-800">{stats.totalPatients}</strong>{" "}
                  • Hôm nay:{" "}
                  <strong className="text-emerald-700">{stats.todayVisits}</strong>
                </span>
                {stats.overdueFollowups > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab("followups");
                      setFollowupFilter("overdue");
                    }}
                    className="text-red-600 font-bold cursor-pointer"
                  >
                    {stats.overdueFollowups} quá hẹn →
                  </button>
                )}
              </div>
            </div>

            {/* Danh sách thẻ khách hàng */}
            {loadingPatients ? (
              <div className="py-14 text-center">
                <Spin />
              </div>
            ) : patients.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center">
                <Empty
                  description={
                    search
                      ? "Không tìm thấy khách nào khớp từ khóa"
                      : "Chưa có hồ sơ khách khám nào"
                  }
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                >
                  <Button
                    type="primary"
                    size="large"
                    icon={<PlusOutlined />}
                    style={{ backgroundColor: "#059669" }}
                    onClick={() => {
                      setEditingPatient(null);
                      setPresetContact(null);
                      setIsPatientModalOpen(true);
                    }}
                  >
                    Tiếp nhận khách mới
                  </Button>
                </Empty>
              </div>
            ) : (
              <div className="space-y-2.5">
                {patients.map((record) => {
                  const meta = PATIENT_GROUP_META[record.patient_group];
                  const latest = record.latest_visit;
                  const isOverdue =
                    latest?.next_visit_date &&
                    latest.followup_status !== "completed" &&
                    latest.next_visit_date < todayIso;

                  return (
                    <div
                      key={record.id}
                      className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-sm space-y-2.5"
                    >
                      <div
                        className="flex items-start justify-between gap-2 cursor-pointer"
                        onClick={() => openPatientView(record.id)}
                      >
                        <div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-[15px] font-bold text-slate-900">
                              {record.full_name}
                              {record.nickname ? ` (${record.nickname})` : ""}
                            </span>
                            <Tag color={meta.color} style={{ margin: 0 }}>
                              {meta.shortLabel}
                            </Tag>
                            {record.allergies && (
                              <Tag color="red" style={{ margin: 0, fontSize: 11 }}>
                                Dị ứng
                              </Tag>
                            )}
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5">
                            <span className="text-blue-700 font-semibold">
                              {record.contact?.zalo_phone}
                            </span>{" "}
                            • {record.contact?.contact_name} •{" "}
                            {formatAgeLabel(
                              record.birth_date,
                              record.patient_group,
                            )}
                          </div>
                        </div>
                        <span className="text-[11px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full whitespace-nowrap">
                          {record.total_visits} lần
                        </span>
                      </div>

                      {latest && (
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs bg-slate-50 rounded-xl px-2.5 py-1.5">
                          <span className="text-slate-700 font-medium">
                            {latest.weight_kg ? `${latest.weight_kg} kg` : "—"} •{" "}
                            {latest.height_cm ? `${latest.height_cm} cm` : "—"}
                            <span className="text-slate-400 font-normal ml-1.5">
                              ({formatDateVN(latest.visit_date)})
                            </span>
                          </span>
                          {latest.next_visit_date && (
                            <span
                              className={
                                isOverdue
                                  ? "text-red-600 font-bold"
                                  : "text-blue-700 font-semibold"
                              }
                            >
                              Hẹn {formatDateVN(latest.next_visit_date)}
                            </span>
                          )}
                        </div>
                      )}

                      <div className="grid grid-cols-2 gap-2">
                        <Button
                          type="primary"
                          icon={<MedicineBoxOutlined />}
                          onClick={() => handleQuickExamFromList(record.id)}
                          style={{
                            backgroundColor: "#059669",
                            height: 38,
                            fontWeight: 600,
                            borderRadius: 10,
                          }}
                        >
                          + Khám mới
                        </Button>
                        <Button
                          onClick={() => openPatientView(record.id)}
                          style={{ height: 38, borderRadius: 10 }}
                        >
                          Xem hồ sơ
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          /* ==================== TAB 2: LỊCH HẸN TÁI KHÁM ==================== */
          <div className="space-y-3">
            <div className="sticky top-0 z-20 -mx-3 px-3 pt-1 pb-2.5 bg-slate-50/95 backdrop-blur space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex gap-1.5 overflow-x-auto">
                  {[
                    { key: "due", label: "Cần nhắc" },
                    { key: "today", label: "Hôm nay" },
                    { key: "overdue", label: "Quá hẹn" },
                    { key: "completed", label: "Đã xong" },
                  ].map((tab) => {
                    const active = followupFilter === tab.key;
                    return (
                      <button
                        key={tab.key}
                        type="button"
                        onClick={() =>
                          setFollowupFilter(
                            tab.key as "due" | "today" | "overdue" | "completed",
                          )
                        }
                        className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap border cursor-pointer ${
                          active
                            ? "bg-blue-600 text-white border-blue-600"
                            : "bg-white text-slate-600 border-slate-200"
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>
                <Button
                  size="small"
                  icon={<ReloadOutlined />}
                  loading={loadingFollowups}
                  onClick={fetchFollowups}
                />
              </div>
            </div>

            {loadingFollowups ? (
              <div className="py-14 text-center">
                <Spin />
              </div>
            ) : filteredFollowups.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center">
                <Empty
                  description="Không có lịch hẹn nào trong mục này"
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                />
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredFollowups.map((row) => {
                  const p = row.patient;
                  const meta = PATIENT_GROUP_META[p.patient_group];
                  return (
                    <div
                      key={row.id}
                      className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-sm space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div
                          className="cursor-pointer"
                          onClick={() => openPatientView(p.id)}
                        >
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-[15px] font-bold text-slate-900">
                              {p.full_name}
                              {p.nickname ? ` (${p.nickname})` : ""}
                            </span>
                            <Tag color={meta.color} style={{ margin: 0 }}>
                              {meta.shortLabel}
                            </Tag>
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5">
                            <span className="text-blue-700 font-semibold">
                              {p.contact?.zalo_phone}
                            </span>{" "}
                            • {p.contact?.contact_name}
                          </div>
                        </div>
                        <div className="text-right">
                          <div
                            className={`text-sm font-bold ${
                              row.bucket === "overdue"
                                ? "text-red-600"
                                : "text-blue-700"
                            }`}
                          >
                            {formatDateVN(row.next_visit_date)}
                          </div>
                          {row.bucket === "overdue" && (
                            <Tag color="red" style={{ margin: 0 }}>
                              Quá hẹn
                            </Tag>
                          )}
                          {row.bucket === "today" && (
                            <Tag color="green" style={{ margin: 0 }}>
                              Hôm nay
                            </Tag>
                          )}
                        </div>
                      </div>

                      {row.next_visit_goal && (
                        <div className="text-xs bg-slate-50 rounded-xl px-2.5 py-1.5 text-slate-700">
                          Mục tiêu: {row.next_visit_goal}
                        </div>
                      )}

                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs text-slate-500">Trạng thái:</span>
                        <Select
                          size="small"
                          value={row.followup_status}
                          style={{ width: 165 }}
                          onChange={(val) =>
                            handleUpdateFollowupStatus(
                              row.id,
                              val as FollowupStatus,
                            )
                          }
                          options={(
                            Object.keys(FOLLOWUP_STATUS_META) as FollowupStatus[]
                          ).map((k) => ({
                            value: k,
                            label: FOLLOWUP_STATUS_META[k].label,
                          }))}
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <Button
                          type="primary"
                          icon={<MessageOutlined />}
                          onClick={() => handleReminderZalo(row)}
                          style={{
                            backgroundColor: "#0068ff",
                            height: 38,
                            fontWeight: 600,
                            borderRadius: 10,
                          }}
                        >
                          Nhắc Zalo
                        </Button>
                        <Button
                          icon={<MedicineBoxOutlined />}
                          onClick={() => openPatientView(p.id, true)}
                          style={{
                            height: 38,
                            fontWeight: 600,
                            borderRadius: 10,
                          }}
                        >
                          Khám lại
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Thanh điều hướng 3 nút cố định dưới đáy (hiện khi ở Danh sách hoặc Lịch hẹn) */}
      {!selectedPatientId && (
        <nav className="fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur border-t border-slate-200 px-3 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] shadow-[0_-4px_20px_rgba(0,0,0,0.06)]">
          <div className="max-w-xl mx-auto grid grid-cols-3 items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab("patients")}
              className={`flex flex-col items-center justify-center py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
                activeTab === "patients"
                  ? "text-emerald-700 bg-emerald-50"
                  : "text-slate-500"
              }`}
            >
              <TeamOutlined style={{ fontSize: 18, marginBottom: 2 }} />
              <span>Hồ sơ</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setEditingPatient(null);
                setPresetContact(null);
                setIsPatientModalOpen(true);
              }}
              className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-2xl bg-emerald-600 active:bg-emerald-700 text-white text-xs font-bold shadow-md shadow-emerald-600/25 cursor-pointer"
            >
              <PlusOutlined style={{ fontSize: 15 }} />
              <span>Khám mới</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("followups")}
              className={`relative flex flex-col items-center justify-center py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
                activeTab === "followups"
                  ? "text-blue-700 bg-blue-50"
                  : "text-slate-500"
              }`}
            >
              <CalendarOutlined style={{ fontSize: 18, marginBottom: 2 }} />
              <span>Lịch hẹn</span>
              {totalDue > 0 && (
                <span className="absolute top-0.5 right-5 min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center">
                  {totalDue > 99 ? "99+" : totalDue}
                </span>
              )}
            </button>
          </div>
        </nav>
      )}

      {/* Modal Tiếp nhận / Sửa khách hàng */}
      <PatientFormModal
        open={isPatientModalOpen}
        onClose={() => {
          setIsPatientModalOpen(false);
          setEditingPatient(null);
          setPresetContact(null);
        }}
        editingPatient={editingPatient}
        presetContact={presetContact}
        onSaved={(savedPatient, openVisitImmediately) => {
          fetchPatients();
          if (openVisitImmediately) {
            openPatientView(savedPatient.id, true);
          } else if (selectedPatientId === savedPatient.id) {
            fetchPatientDetail(savedPatient.id);
          } else {
            openPatientView(savedPatient.id, false);
          }
        }}
        onSelectExistingPatient={(existingId) => {
          openPatientView(existingId, true);
        }}
      />

      {/* Drawer Ghi nhận buổi khám */}
      <VisitFormDrawer
        open={isVisitDrawerOpen}
        onClose={() => setIsVisitDrawerOpen(false)}
        patient={visitTargetPatient}
        previousVisit={visitPrevious}
        editingVisit={editingVisit}
        onSaved={(savedVisit) => {
          if (visitTargetPatient) {
            fetchPatientDetail(visitTargetPatient.id);
            setSharingPayload({
              visit: savedVisit,
              patient: visitTargetPatient,
              contact: visitTargetPatient.contact,
            });
          }
          fetchPatients();
        }}
      />

      {/* Hộp gửi Zalo 1 chạm sau khi lưu buổi khám */}
      <ZaloShareModal
        open={Boolean(sharingPayload)}
        onClose={() => setSharingPayload(null)}
        visit={sharingPayload?.visit || null}
        patient={sharingPayload?.patient || null}
        contact={sharingPayload?.contact || null}
      />
    </div>
  );
}
