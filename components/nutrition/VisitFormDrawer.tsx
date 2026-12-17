"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Button,
  Card,
  Col,
  Collapse,
  Divider,
  Drawer,
  Form,
  Input,
  InputNumber,
  Row,
  Select,
  Space,
  Tag,
  Typography,
  message,
} from "antd";
import {
  PlusOutlined,
  DeleteOutlined,
  SaveOutlined,
  ThunderboltOutlined,
  CalendarOutlined,
  HistoryOutlined,
  WarningOutlined,
} from "@ant-design/icons";
import type {
  NutritionContact,
  NutritionPatient,
  NutritionTemplate,
  NutritionVisit,
  SupplementItem,
} from "@/types/nutrition";
import {
  PATIENT_GROUP_META,
  QUICK_CHIPS_BY_GROUP,
  calculateBmi,
  formatAgeLabel,
  formatDateVN,
  getAdultBmiClassification,
} from "@/lib/nutritionHelpers";

const { TextArea } = Input;
const { Text } = Typography;

interface VisitFormDrawerProps {
  open: boolean;
  onClose: () => void;
  patient: (NutritionPatient & { contact?: NutritionContact }) | null;
  previousVisit?: NutritionVisit | null;
  editingVisit?: NutritionVisit | null;
  onSaved: (savedVisit: NutritionVisit) => void;
}

function addDaysToIso(baseIso: string, days: number): string {
  const date = new Date(`${baseIso}T00:00:00`);
  if (Number.isNaN(date.getTime())) return "";
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
}

export function VisitFormDrawer({
  open,
  onClose,
  patient,
  previousVisit,
  editingVisit,
  onSaved,
}: VisitFormDrawerProps) {
  const [form] = Form.useForm();
  const [messageApi, contextHolder] = message.useMessage();
  const [submitting, setSubmitting] = useState(false);
  const [templates, setTemplates] = useState<NutritionTemplate[]>([]);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [supplements, setSupplements] = useState<SupplementItem[]>([]);

  const watchedWeight = Form.useWatch("weight_kg", form) as number | undefined;
  const watchedHeight = Form.useWatch("height_cm", form) as number | undefined;
  const watchedVisitDate = Form.useWatch("visit_date", form) as
    | string
    | undefined;

  const liveBmi = useMemo(
    () => calculateBmi(watchedWeight, watchedHeight),
    [watchedWeight, watchedHeight],
  );
  const bmiClass = useMemo(() => getAdultBmiClassification(liveBmi), [liveBmi]);

  const weightDelta = useMemo(() => {
    if (
      !watchedWeight ||
      !previousVisit?.weight_kg ||
      (editingVisit && editingVisit.id === previousVisit.id)
    ) {
      return null;
    }
    return Math.round((watchedWeight - Number(previousVisit.weight_kg)) * 100) / 100;
  }, [watchedWeight, previousVisit, editingVisit]);

  const heightDelta = useMemo(() => {
    if (
      !watchedHeight ||
      !previousVisit?.height_cm ||
      (editingVisit && editingVisit.id === previousVisit.id)
    ) {
      return null;
    }
    return Math.round((watchedHeight - Number(previousVisit.height_cm)) * 100) / 100;
  }, [watchedHeight, previousVisit, editingVisit]);

  const pregnancyWeightGain = useMemo(() => {
    if (
      patient?.patient_group !== "pregnant" ||
      !watchedWeight ||
      !patient.profile_metadata?.pre_pregnancy_weight_kg
    ) {
      return null;
    }
    return (
      Math.round(
        (watchedWeight - Number(patient.profile_metadata.pre_pregnancy_weight_kg)) *
          100,
      ) / 100
    );
  }, [patient, watchedWeight]);

  useEffect(() => {
    if (!open || !patient) return;

    const loadTemplates = async () => {
      try {
        const res = await fetch(
          `/api/admin/nutrition/templates?group=${encodeURIComponent(patient.patient_group)}`,
        );
        if (!res.ok) return;
        const data = await res.json();
        setTemplates(data.templates || []);
      } catch {
        setTemplates([]);
      }
    };
    loadTemplates();

    if (editingVisit) {
      const extra = editingVisit.extra_metrics || {};
      form.setFieldsValue({
        visit_date: editingVisit.visit_date.slice(0, 10),
        weight_kg: editingVisit.weight_kg ?? undefined,
        height_cm: editingVisit.height_cm ?? undefined,
        head_circumference_cm: extra.head_circumference_cm ?? undefined,
        gestational_weeks: extra.gestational_weeks ?? undefined,
        waist_cm: extra.waist_cm ?? undefined,
        blood_pressure: extra.blood_pressure || "",
        blood_glucose: extra.blood_glucose || "",
        chief_complaint: editingVisit.chief_complaint || "",
        diet_history: editingVisit.diet_history || "",
        clinical_findings: editingVisit.clinical_findings || "",
        diagnosis_summary: editingVisit.diagnosis_summary || "",
        diet_plan: editingVisit.diet_plan || "",
        home_care_notes: editingVisit.home_care_notes || "",
        next_visit_date: editingVisit.next_visit_date || "",
        next_visit_goal: editingVisit.next_visit_goal || "",
      });
      setSelectedTags(Array.isArray(extra.quick_tags) ? extra.quick_tags : []);
      setSupplements(
        Array.isArray(editingVisit.supplement_plan)
          ? editingVisit.supplement_plan
          : [],
      );
    } else {
      const todayIso = new Date().toISOString().slice(0, 10);
      form.resetFields();
      form.setFieldsValue({
        visit_date: todayIso,
        height_cm:
          patient.patient_group !== "child" && previousVisit?.height_cm
            ? Number(previousVisit.height_cm)
            : undefined,
      });
      setSelectedTags([]);
      setSupplements([]);
    }
  }, [open, patient, editingVisit, previousVisit, form]);

  const toggleQuickTag = (tag: string) => {
    setSelectedTags((prev) => {
      const exists = prev.includes(tag);
      const next = exists ? prev.filter((t) => t !== tag) : [...prev, tag];
      const currentComplaint = String(form.getFieldValue("chief_complaint") || "");
      if (!exists && !currentComplaint.includes(tag)) {
        const updated = currentComplaint.trim()
          ? `${currentComplaint.trim()}, ${tag}`
          : tag;
        form.setFieldValue("chief_complaint", updated);
      }
      return next;
    });
  };

  const applyTemplate = (templateId: string) => {
    const tpl = templates.find((t) => t.id === templateId);
    if (!tpl) return;

    if (tpl.diagnosis_template) {
      form.setFieldValue("diagnosis_summary", tpl.diagnosis_template);
    }
    if (tpl.diet_plan_template) {
      form.setFieldValue("diet_plan", tpl.diet_plan_template);
    }
    if (tpl.home_care_template) {
      form.setFieldValue("home_care_notes", tpl.home_care_template);
    }
    if (
      Array.isArray(tpl.supplement_template) &&
      tpl.supplement_template.length > 0
    ) {
      setSupplements(tpl.supplement_template);
    }
    messageApi.success(`Đã điền mẫu: "${tpl.title}"`);
  };

  const setQuickNextVisit = (days: number) => {
    const base = watchedVisitDate || new Date().toISOString().slice(0, 10);
    form.setFieldValue("next_visit_date", addDaysToIso(base, days));
  };

  const addSupplementRow = () => {
    setSupplements((prev) => [
      ...prev,
      { name: "", dosage: "", timing: "", duration: "", notes: "" },
    ]);
  };

  const updateSupplementRow = (
    index: number,
    field: keyof SupplementItem,
    value: string,
  ) => {
    setSupplements((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, [field]: value } : item)),
    );
  };

  const removeSupplementRow = (index: number) => {
    setSupplements((prev) => prev.filter((_, idx) => idx !== index));
  };

  const jumpToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const handleSubmit = async () => {
    if (!patient) return;
    try {
      const values = await form.validateFields();
      setSubmitting(true);

      const payload = {
        patient_id: patient.id,
        visit_date: values.visit_date
          ? new Date(`${values.visit_date}T09:00:00+07:00`).toISOString()
          : new Date().toISOString(),
        weight_kg: values.weight_kg ?? null,
        height_cm: values.height_cm ?? null,
        extra_metrics: {
          head_circumference_cm: values.head_circumference_cm ?? null,
          gestational_weeks: values.gestational_weeks ?? null,
          waist_cm: values.waist_cm ?? null,
          blood_pressure: values.blood_pressure || undefined,
          blood_glucose: values.blood_glucose || undefined,
          quick_tags: selectedTags,
        },
        chief_complaint: values.chief_complaint || null,
        diet_history: values.diet_history || null,
        clinical_findings: values.clinical_findings || null,
        diagnosis_summary: values.diagnosis_summary || null,
        diet_plan: values.diet_plan || null,
        supplement_plan: supplements.filter((s) => s.name.trim()),
        home_care_notes: values.home_care_notes || null,
        next_visit_date: values.next_visit_date || null,
        next_visit_goal: values.next_visit_goal || null,
      };

      const url = editingVisit
        ? `/api/admin/nutrition/visits/${editingVisit.id}`
        : "/api/admin/nutrition/visits";
      const method = editingVisit ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Không thể lưu buổi khám");

      messageApi.success(
        editingVisit
          ? "Đã cập nhật phiếu khám!"
          : "Đã lưu buổi khám & tạo phiếu gửi Zalo!",
      );
      onSaved(data.visit);
      onClose();
    } catch (error) {
      if (error && typeof error === "object" && "errorFields" in error) return;
      messageApi.error(
        error instanceof Error ? error.message : "Đã xảy ra lỗi khi lưu",
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (!patient) return null;

  const groupMeta = PATIENT_GROUP_META[patient.patient_group];
  const quickChips = QUICK_CHIPS_BY_GROUP[patient.patient_group] || [];

  const renderPreviousSummaryContent = () => {
    if (!previousVisit) {
      return (
        <Text type="secondary" style={{ fontSize: 13 }}>
          Đây là lần khám dinh dưỡng đầu tiên của khách hàng này.
        </Text>
      );
    }
    return (
      <div className="space-y-2.5 text-xs text-gray-700">
        <div className="flex items-center justify-between">
          <Text type="secondary">Ngày khám gần nhất:</Text>
          <Text strong>{formatDateVN(previousVisit.visit_date)}</Text>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-lg bg-emerald-50 p-2 text-center">
            <div className="text-[11px] text-gray-500">Cân nặng</div>
            <div className="text-sm font-bold text-emerald-700">
              {previousVisit.weight_kg ? `${previousVisit.weight_kg} kg` : "—"}
            </div>
          </div>
          <div className="rounded-lg bg-blue-50 p-2 text-center">
            <div className="text-[11px] text-gray-500">Chiều cao</div>
            <div className="text-sm font-bold text-blue-700">
              {previousVisit.height_cm ? `${previousVisit.height_cm} cm` : "—"}
            </div>
          </div>
        </div>
        {previousVisit.next_visit_goal && (
          <div className="rounded-lg bg-amber-50 border border-amber-200 p-2">
            <div className="font-semibold text-amber-800 mb-0.5">
              Mục tiêu hẹn kiểm tra hôm nay:
            </div>
            <div className="text-amber-900">{previousVisit.next_visit_goal}</div>
          </div>
        )}
        {previousVisit.diagnosis_summary && (
          <div>
            <div className="font-semibold text-gray-800 mb-0.5">
              Đánh giá lần trước:
            </div>
            <div className="whitespace-pre-line text-gray-600">
              {previousVisit.diagnosis_summary}
            </div>
          </div>
        )}
        {previousVisit.diet_plan && (
          <div>
            <Divider style={{ margin: "6px 0" }} />
            <div className="font-semibold text-gray-800 mb-0.5">
              Chế độ ăn đã dặn:
            </div>
            <div className="whitespace-pre-line text-gray-600 max-h-36 overflow-y-auto">
              {previousVisit.diet_plan}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      {contextHolder}
      <Drawer
        open={open}
        onClose={onClose}
        size="min(1080px, 100vw)"
        destroyOnHidden
        styles={{
          header: { padding: "12px 16px" },
          body: { padding: "12px 14px 24px" },
          footer: { padding: "10px 14px", background: "#ffffff" },
        }}
        title={
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-base font-bold">
              {patient.full_name}
              {patient.nickname ? ` (${patient.nickname})` : ""}
            </span>
            <Tag color={groupMeta.color} style={{ margin: 0 }}>
              {groupMeta.shortLabel}
            </Tag>
            <Tag style={{ margin: 0 }}>
              {formatAgeLabel(patient.birth_date, patient.patient_group)}
            </Tag>
          </div>
        }
        footer={
          <div className="flex items-center gap-2">
            <Button size="large" onClick={onClose}>
              Đóng
            </Button>
            <Button
              type="primary"
              size="large"
              block
              icon={<SaveOutlined />}
              loading={submitting}
              onClick={handleSubmit}
              style={{
                height: 46,
                fontSize: 15,
                fontWeight: 600,
                backgroundColor: "#059669",
              }}
            >
              {editingVisit
                ? "Lưu cập nhật phiếu khám"
                : "Lưu & Gửi Zalo cho khách"}
            </Button>
          </div>
        }
      >
        {/* Thanh chuyển nhanh giữa 4 mục trên điện thoại */}
        <div className="sticky top-0 z-10 -mx-3.5 px-3.5 py-2 mb-3 bg-white/95 backdrop-blur border-b border-gray-100 flex gap-1.5 overflow-x-auto lg:hidden">
          {[
            { id: "visit-sec-1", label: "1. Chỉ số" },
            { id: "visit-sec-2", label: "2. Lâm sàng" },
            { id: "visit-sec-3", label: "3. Tư vấn" },
            { id: "visit-sec-4", label: "4. Tái khám" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => jumpToSection(tab.id)}
              className="px-3 py-1.5 rounded-full bg-gray-100 hover:bg-emerald-50 active:bg-emerald-100 text-xs font-semibold text-gray-700 whitespace-nowrap cursor-pointer"
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Trên điện thoại: hiện cảnh báo dị ứng & tóm tắt lần trước ngay trên đầu */}
        <div className="space-y-3 mb-3 lg:hidden">
          {(patient.allergies || patient.medical_history) && (
            <Alert
              type="warning"
              showIcon
              icon={<WarningOutlined />}
              message="Lưu ý dị ứng / bệnh nền"
              description={
                <div className="text-xs space-y-1">
                  {patient.allergies && (
                    <div>
                      <strong className="text-red-700">Dị ứng:</strong>{" "}
                      {patient.allergies}
                    </div>
                  )}
                  {patient.medical_history && (
                    <div>
                      <strong>Bệnh nền:</strong> {patient.medical_history}
                    </div>
                  )}
                </div>
              }
            />
          )}

          {previousVisit && (
            <Collapse
              size="small"
              items={[
                {
                  key: "prev",
                  label: (
                    <Space size={6}>
                      <HistoryOutlined style={{ color: "#2563eb" }} />
                      <span className="text-xs font-semibold">
                        Lần trước ({formatDateVN(previousVisit.visit_date)}):{" "}
                        {previousVisit.weight_kg ? `${previousVisit.weight_kg}kg` : "—"}{" "}
                        •{" "}
                        {previousVisit.height_cm ? `${previousVisit.height_cm}cm` : "—"}
                      </span>
                    </Space>
                  ),
                  children: renderPreviousSummaryContent(),
                },
              ]}
            />
          )}
        </div>

        <Row gutter={[18, 18]}>
          {/* Cột chính: Nhập liệu buổi khám */}
          <Col xs={24} lg={16}>
            <Form form={form} layout="vertical">
              {/* Chọn nhanh từ Thư viện mẫu */}
              {templates.length > 0 && (
                <div className="mb-3.5 rounded-2xl bg-emerald-50/80 border border-emerald-200 p-3 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-800">
                    <ThunderboltOutlined />
                    Điền nhanh từ mẫu tư vấn (tiết kiệm gõ phím):
                  </div>
                  <Select
                    size="large"
                    placeholder="Chạm để chọn mẫu chế độ ăn / vi chất..."
                    style={{ width: "100%" }}
                    allowClear
                    onSelect={(val) => applyTemplate(String(val))}
                    options={templates.map((t) => ({
                      value: t.id,
                      label: t.title,
                    }))}
                  />
                </div>
              )}

              {/* 1. Chỉ số nhân trắc */}
              <Card
                id="visit-sec-1"
                size="small"
                title="1. Chỉ số đo lần này"
                className="mb-3.5"
              >
                <Row gutter={10}>
                  <Col xs={12} sm={8}>
                    <Form.Item
                      name="weight_kg"
                      label={
                        <span className="text-xs sm:text-sm font-medium">
                          Cân nặng (kg)
                        </span>
                      }
                      style={{ marginBottom: 10 }}
                    >
                      <InputNumber
                        size="large"
                        inputMode="decimal"
                        min={1}
                        max={250}
                        step={0.1}
                        style={{ width: "100%", fontSize: 16 }}
                        placeholder="VD: 12.5"
                      />
                    </Form.Item>
                  </Col>
                  <Col xs={12} sm={8}>
                    <Form.Item
                      name="height_cm"
                      label={
                        <span className="text-xs sm:text-sm font-medium">
                          Chiều cao (cm)
                        </span>
                      }
                      style={{ marginBottom: 10 }}
                    >
                      <InputNumber
                        size="large"
                        inputMode="decimal"
                        min={30}
                        max={230}
                        step={0.5}
                        style={{ width: "100%", fontSize: 16 }}
                        placeholder="VD: 88.5"
                      />
                    </Form.Item>
                  </Col>
                  <Col xs={24} sm={8}>
                    <Form.Item
                      name="visit_date"
                      label="Ngày khám"
                      rules={[{ required: true, message: "Chọn ngày khám" }]}
                      style={{ marginBottom: 10 }}
                    >
                      <Input size="large" type="date" style={{ fontSize: 15 }} />
                    </Form.Item>
                  </Col>
                </Row>

                {/* Huy hiệu chênh lệch & BMI tính tức thì */}
                {(weightDelta !== null ||
                  heightDelta !== null ||
                  liveBmi !== null ||
                  pregnancyWeightGain !== null) && (
                  <div className="flex flex-wrap gap-1.5 mb-3">
                    {weightDelta !== null && (
                      <Tag color={weightDelta >= 0 ? "green" : "orange"}>
                        Cân nặng: {weightDelta >= 0 ? `+${weightDelta}` : weightDelta} kg
                      </Tag>
                    )}
                    {heightDelta !== null && (
                      <Tag color="blue">
                        Chiều cao: {heightDelta >= 0 ? `+${heightDelta}` : heightDelta} cm
                      </Tag>
                    )}
                    {liveBmi !== null && (
                      <Tag color="geekblue">
                        BMI: <strong>{liveBmi}</strong>
                        {patient.patient_group !== "child" && bmiClass
                          ? ` (${bmiClass.label})`
                          : ""}
                      </Tag>
                    )}
                    {pregnancyWeightGain !== null && (
                      <Tag color="magenta">
                        Tăng cân thai kỳ:{" "}
                        <strong>
                          {pregnancyWeightGain >= 0
                            ? `+${pregnancyWeightGain}`
                            : pregnancyWeightGain}{" "}
                          kg
                        </strong>
                      </Tag>
                    )}
                  </div>
                )}

                {/* Chỉ số phụ theo nhóm đối tượng */}
                <Row gutter={10}>
                  {patient.patient_group === "child" && (
                    <Col xs={12} sm={8}>
                      <Form.Item
                        name="head_circumference_cm"
                        label="Vòng đầu (cm)"
                        style={{ marginBottom: 4 }}
                      >
                        <InputNumber
                          size="large"
                          inputMode="decimal"
                          min={25}
                          max={65}
                          step={0.1}
                          style={{ width: "100%", fontSize: 16 }}
                          placeholder="46.5"
                        />
                      </Form.Item>
                    </Col>
                  )}

                  {patient.patient_group === "pregnant" && (
                    <Col xs={12} sm={8}>
                      <Form.Item
                        name="gestational_weeks"
                        label="Tuần thai hiện tại"
                        style={{ marginBottom: 4 }}
                      >
                        <InputNumber
                          size="large"
                          inputMode="numeric"
                          min={1}
                          max={43}
                          style={{ width: "100%", fontSize: 16 }}
                          placeholder="VD: 24"
                        />
                      </Form.Item>
                    </Col>
                  )}

                  {(patient.patient_group === "elderly" ||
                    patient.patient_group === "adult") && (
                    <>
                      <Col xs={8}>
                        <Form.Item name="waist_cm" label="Vòng eo" style={{ marginBottom: 4 }}>
                          <InputNumber size="large" inputMode="decimal" min={40} max={180} style={{ width: "100%", fontSize: 15 }} />
                        </Form.Item>
                      </Col>
                      <Col xs={8}>
                        <Form.Item name="blood_pressure" label="Huyết áp" style={{ marginBottom: 4 }}>
                          <Input size="large" placeholder="120/80" style={{ fontSize: 15 }} />
                        </Form.Item>
                      </Col>
                      <Col xs={8}>
                        <Form.Item name="blood_glucose" label="Đường huyết" style={{ marginBottom: 4 }}>
                          <Input size="large" placeholder="5.6" style={{ fontSize: 15 }} />
                        </Form.Item>
                      </Col>
                    </>
                  )}
                </Row>
              </Card>

              {/* 2. Khai thác & Khám lâm sàng */}
              <Card
                id="visit-sec-2"
                size="small"
                title="2. Lý do khám & Khám lâm sàng"
                className="mb-3.5"
              >
                <div className="mb-3">
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    Chạm chọn nhanh vấn đề (đỡ phải gõ tay):
                  </Text>
                  <div className="flex flex-wrap gap-2 mt-2">
                    {quickChips.map((chip) => {
                      const active = selectedTags.includes(chip);
                      return (
                        <button
                          key={chip}
                          type="button"
                          onClick={() => toggleQuickTag(chip)}
                          className={`px-3 py-1.5 rounded-full text-xs sm:text-sm font-medium border transition-all cursor-pointer ${
                            active
                              ? "bg-emerald-600 text-white border-emerald-600 shadow-sm"
                              : "bg-gray-50 text-gray-700 border-gray-200 active:bg-gray-100"
                          }`}
                        >
                          {chip}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <Form.Item name="chief_complaint" label="Lý do đến khám">
                  <Input
                    size="large"
                    placeholder="VD: Biếng ăn 2 tuần, chậm tăng cân..."
                    style={{ fontSize: 16 }}
                  />
                </Form.Item>

                <Row gutter={12}>
                  <Col xs={24} sm={12}>
                    <Form.Item
                      name="diet_history"
                      label="Thói quen ăn, ngủ, tiêu hóa hiện tại"
                    >
                      <TextArea
                        rows={3}
                        style={{ fontSize: 15 }}
                        placeholder="Số bữa, lượng sữa, giấc ngủ, đại tiện..."
                      />
                    </Form.Item>
                  </Col>
                  <Col xs={24} sm={12}>
                    <Form.Item
                      name="clinical_findings"
                      label="Ghi nhận khám lâm sàng"
                    >
                      <TextArea
                        rows={3}
                        style={{ fontSize: 15 }}
                        placeholder="Da niêm mạc, bụng, dấu hiệu thiếu vi chất..."
                      />
                    </Form.Item>
                  </Col>
                </Row>
              </Card>

              {/* 3. Đánh giá & Tư vấn của Bác sĩ */}
              <Card
                id="visit-sec-3"
                size="small"
                title="3. Đánh giá & Tư vấn chế độ ăn"
                className="mb-3.5"
              >
                <Form.Item
                  name="diagnosis_summary"
                  label="Đánh giá / Kết luận của bác sĩ"
                >
                  <TextArea
                    rows={2}
                    style={{ fontSize: 15 }}
                    placeholder="Tóm tắt tình trạng dinh dưỡng hiện tại..."
                  />
                </Form.Item>

                <Form.Item
                  name="diet_plan"
                  label="Tư vấn chế độ ăn & thực đơn"
                >
                  <TextArea
                    rows={5}
                    style={{ fontSize: 15 }}
                    placeholder="Hướng dẫn chi tiết số bữa, lượng thực phẩm, cách chế biến..."
                  />
                </Form.Item>

                {/* Bảng vi chất dạng thẻ gọn gàng cho điện thoại */}
                <div className="mb-4">
                  <div className="flex items-center justify-between mb-2">
                    <Text strong style={{ fontSize: 13 }}>
                      Bổ sung vi chất / dinh dưỡng (nếu có)
                    </Text>
                    <Button
                      type="dashed"
                      icon={<PlusOutlined />}
                      onClick={addSupplementRow}
                    >
                      Thêm dòng
                    </Button>
                  </div>

                  {supplements.length === 0 ? (
                    <div className="text-xs text-gray-400 italic">
                      Chưa thêm vi chất nào. Chạm &quot;Thêm dòng&quot; nếu có chỉ định.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {supplements.map((item, idx) => (
                        <div
                          key={idx}
                          className="rounded-xl border border-gray-200 bg-gray-50/80 p-3 space-y-2"
                        >
                          <div className="flex items-center gap-2">
                            <Input
                              size="large"
                              placeholder={`Tên vi chất / sản phẩm #${idx + 1} *`}
                              value={item.name}
                              onChange={(e) =>
                                updateSupplementRow(idx, "name", e.target.value)
                              }
                              style={{ fontSize: 15 }}
                            />
                            <Button
                              danger
                              type="text"
                              icon={<DeleteOutlined />}
                              onClick={() => removeSupplementRow(idx)}
                            />
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <Input
                              placeholder="Liều dùng (VD: 2 giọt)"
                              value={item.dosage}
                              onChange={(e) =>
                                updateSupplementRow(idx, "dosage", e.target.value)
                              }
                              style={{ fontSize: 14 }}
                            />
                            <Input
                              placeholder="Thời điểm (Sau ăn sáng)"
                              value={item.timing}
                              onChange={(e) =>
                                updateSupplementRow(idx, "timing", e.target.value)
                              }
                              style={{ fontSize: 14 }}
                            />
                          </div>
                          <Input
                            placeholder="Thời gian dùng / Ghi chú thêm"
                            value={item.notes || ""}
                            onChange={(e) =>
                              updateSupplementRow(idx, "notes", e.target.value)
                            }
                            style={{ fontSize: 14 }}
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <Form.Item
                  name="home_care_notes"
                  label="Lời dặn theo dõi tại nhà"
                  style={{ marginBottom: 0 }}
                >
                  <TextArea
                    rows={3}
                    style={{ fontSize: 15 }}
                    placeholder="Giấc ngủ, vận động, dấu hiệu cần nhắn bác sĩ..."
                  />
                </Form.Item>
              </Card>

              {/* 4. Hẹn lịch tái khám */}
              <Card
                id="visit-sec-4"
                size="small"
                title={
                  <Space>
                    <CalendarOutlined style={{ color: "#2563eb" }} />
                    <span>4. Hẹn lịch tái khám</span>
                  </Space>
                }
              >
                <div className="grid grid-cols-4 gap-2 mb-3">
                  {[
                    { label: "+2 tuần", days: 14 },
                    { label: "+1 tháng", days: 30 },
                    { label: "+2 tháng", days: 60 },
                    { label: "+3 tháng", days: 90 },
                  ].map((opt) => (
                    <Button
                      key={opt.days}
                      onClick={() => setQuickNextVisit(opt.days)}
                      style={{ fontWeight: 600 }}
                    >
                      {opt.label}
                    </Button>
                  ))}
                </div>
                <Row gutter={10}>
                  <Col xs={24} sm={9}>
                    <Form.Item
                      name="next_visit_date"
                      label="Ngày hẹn tái khám"
                      style={{ marginBottom: 10 }}
                    >
                      <Input size="large" type="date" style={{ fontSize: 15 }} />
                    </Form.Item>
                  </Col>
                  <Col xs={24} sm={15}>
                    <Form.Item
                      name="next_visit_goal"
                      label="Mục tiêu cần kiểm tra lại"
                      style={{ marginBottom: 0 }}
                    >
                      <Input
                        size="large"
                        placeholder="VD: Kiểm tra lại tăng cân, chiều cao..."
                        style={{ fontSize: 15 }}
                      />
                    </Form.Item>
                  </Col>
                </Row>
              </Card>
            </Form>
          </Col>

          {/* Cột phải (Desktop): Đối chiếu nhanh lần khám trước */}
          <Col xs={0} lg={8}>
            <div className="space-y-4 sticky top-0">
              {(patient.allergies || patient.medical_history) && (
                <Alert
                  type="warning"
                  showIcon
                  icon={<WarningOutlined />}
                  message="Lưu ý quan trọng của khách"
                  description={
                    <div className="space-y-1.5 text-xs">
                      {patient.allergies && (
                        <div>
                          <strong className="text-red-700">Dị ứng:</strong>{" "}
                          {patient.allergies}
                        </div>
                      )}
                      {patient.medical_history && (
                        <div>
                          <strong>Tiền sử / Bệnh nền:</strong>{" "}
                          {patient.medical_history}
                        </div>
                      )}
                    </div>
                  }
                />
              )}

              <Card
                size="small"
                title={
                  <Space>
                    <HistoryOutlined />
                    <span>Lần khám gần nhất</span>
                  </Space>
                }
              >
                {renderPreviousSummaryContent()}
              </Card>

              <Card size="small" title="Thông tin gia đình / Liên hệ">
                <div className="space-y-1.5 text-xs text-gray-700">
                  <div>
                    <span className="text-gray-500">Zalo:</span>{" "}
                    <strong>{patient.contact?.zalo_phone || "—"}</strong> (
                    {patient.contact?.contact_name})
                  </div>
                  {patient.patient_group === "child" && (
                    <>
                      {patient.profile_metadata?.mother_name && (
                        <div>
                          <span className="text-gray-500">Mẹ:</span>{" "}
                          {patient.profile_metadata.mother_name}
                          {patient.profile_metadata.mother_height_cm
                            ? ` (${patient.profile_metadata.mother_height_cm} cm)`
                            : ""}
                        </div>
                      )}
                      {patient.profile_metadata?.father_name && (
                        <div>
                          <span className="text-gray-500">Bố:</span>{" "}
                          {patient.profile_metadata.father_name}
                          {patient.profile_metadata.father_height_cm
                            ? ` (${patient.profile_metadata.father_height_cm} cm)`
                            : ""}
                        </div>
                      )}
                    </>
                  )}
                  {patient.profile_metadata?.current_medications && (
                    <div>
                      <span className="text-gray-500">Thuốc đang dùng:</span>{" "}
                      {patient.profile_metadata.current_medications}
                    </div>
                  )}
                </div>
              </Card>
            </div>
          </Col>
        </Row>
      </Drawer>
    </>
  );
}
