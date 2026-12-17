"use client";

import { useEffect, useState } from "react";
import {
  Alert,
  Button,
  Col,
  Collapse,
  Form,
  Input,
  InputNumber,
  Modal,
  Row,
  Select,
  Space,
  Tag,
  Typography,
  message,
} from "antd";
import {
  PhoneOutlined,
  UserAddOutlined,
  ArrowRightOutlined,
} from "@ant-design/icons";
import type {
  NutritionContact,
  NutritionPatient,
  PatientGroup,
} from "@/types/nutrition";
import {
  PATIENT_GROUP_META,
  normalizeZaloPhone,
} from "@/lib/nutritionHelpers";

const { TextArea } = Input;
const { Text } = Typography;

const GROUP_CARDS: Array<{
  value: PatientGroup;
  title: string;
  desc: string;
}> = [
  { value: "child", title: "Trẻ em", desc: "Chiều cao, cân nặng, bố mẹ" },
  { value: "pregnant", title: "Mẹ bầu", desc: "Tuần thai, tăng cân thai kỳ" },
  { value: "elderly", title: "Người lớn tuổi", desc: "Bệnh nền, thuốc, nhai nuốt" },
  { value: "adult", title: "Người lớn", desc: "Tăng/giảm cân, dinh dưỡng" },
];

interface PatientFormModalProps {
  open: boolean;
  onClose: () => void;
  editingPatient?: (NutritionPatient & { contact?: NutritionContact }) | null;
  presetContact?: NutritionContact | null;
  onSaved: (
    patient: NutritionPatient & { contact: NutritionContact },
    openVisitImmediately?: boolean,
  ) => void;
  onSelectExistingPatient?: (patientId: string) => void;
}

export function PatientFormModal({
  open,
  onClose,
  editingPatient,
  presetContact,
  onSaved,
  onSelectExistingPatient,
}: PatientFormModalProps) {
  const [form] = Form.useForm();
  const [messageApi, contextHolder] = message.useMessage();
  const [submitting, setSubmitting] = useState(false);
  const [lookupResult, setLookupResult] = useState<{
    contact: NutritionContact;
    patients: NutritionPatient[];
  } | null>(null);
  const [isLookingUp, setIsLookingUp] = useState(false);

  const patientGroup = (Form.useWatch("patient_group", form) ||
    "child") as PatientGroup;
  const watchedPhone = Form.useWatch("zalo_phone", form) as string | undefined;

  useEffect(() => {
    if (!open) {
      setLookupResult(null);
      return;
    }

    if (editingPatient) {
      const meta = editingPatient.profile_metadata || {};
      form.setFieldsValue({
        zalo_phone: editingPatient.contact?.zalo_phone || "",
        contact_name: editingPatient.contact?.contact_name || "",
        contact_relation: editingPatient.contact?.contact_relation || "",
        secondary_phone: editingPatient.contact?.secondary_phone || "",
        address: editingPatient.contact?.address || "",
        full_name: editingPatient.full_name,
        nickname: editingPatient.nickname || "",
        gender: editingPatient.gender,
        birth_date: editingPatient.birth_date || "",
        patient_group: editingPatient.patient_group,
        allergies: editingPatient.allergies || "",
        medical_history: editingPatient.medical_history || "",
        notes: editingPatient.notes || "",
        father_name: meta.father_name || "",
        mother_name: meta.mother_name || "",
        father_height_cm: meta.father_height_cm ?? undefined,
        mother_height_cm: meta.mother_height_cm ?? undefined,
        caregiver: meta.caregiver || "",
        birth_weight_kg: meta.birth_weight_kg ?? undefined,
        birth_height_cm: meta.birth_height_cm ?? undefined,
        gestational_weeks_at_birth: meta.gestational_weeks_at_birth ?? undefined,
        due_date: meta.due_date || "",
        pre_pregnancy_weight_kg: meta.pre_pregnancy_weight_kg ?? undefined,
        pregnancy_notes: meta.pregnancy_notes || "",
        current_medications: meta.current_medications || "",
        chewing_swallowing_notes: meta.chewing_swallowing_notes || "",
        target_weight_kg: meta.target_weight_kg ?? undefined,
      });
    } else {
      form.resetFields();
      form.setFieldsValue({
        patient_group: "child",
        gender: "female",
        zalo_phone: presetContact?.zalo_phone || "",
        contact_name: presetContact?.contact_name || "",
        contact_relation: presetContact?.contact_relation || "Bố / Mẹ",
        secondary_phone: presetContact?.secondary_phone || "",
        address: presetContact?.address || "",
      });
    }
  }, [open, editingPatient, presetContact, form]);

  // Tự động tra cứu SĐT Zalo ngay khi nhập đủ 9-10 số
  useEffect(() => {
    if (!open || editingPatient || presetContact) return;
    const normalized = normalizeZaloPhone(watchedPhone || "");
    if (normalized.length < 9) {
      setLookupResult(null);
      return;
    }

    const timer = setTimeout(async () => {
      try {
        setIsLookingUp(true);
        const res = await fetch(
          `/api/admin/nutrition/patients?zalo_phone=${encodeURIComponent(normalized)}`,
        );
        if (!res.ok) return;
        const data = await res.json();
        if (data.contact) {
          setLookupResult({
            contact: data.contact,
            patients: data.patients || [],
          });
          if (!form.getFieldValue("contact_name")) {
            form.setFieldValue("contact_name", data.contact.contact_name);
          }
          if (!form.getFieldValue("address") && data.contact.address) {
            form.setFieldValue("address", data.contact.address);
          }
        } else {
          setLookupResult(null);
        }
      } catch {
        setLookupResult(null);
      } finally {
        setIsLookingUp(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [watchedPhone, open, editingPatient, presetContact, form]);

  const handleSubmit = async (openVisitImmediately: boolean) => {
    try {
      const values = await form.validateFields();
      setSubmitting(true);

      const profile_metadata = {
        father_name: values.father_name || undefined,
        mother_name: values.mother_name || undefined,
        father_height_cm: values.father_height_cm ?? null,
        mother_height_cm: values.mother_height_cm ?? null,
        caregiver: values.caregiver || undefined,
        birth_weight_kg: values.birth_weight_kg ?? null,
        birth_height_cm: values.birth_height_cm ?? null,
        gestational_weeks_at_birth: values.gestational_weeks_at_birth ?? null,
        due_date: values.due_date || undefined,
        pre_pregnancy_weight_kg: values.pre_pregnancy_weight_kg ?? null,
        pregnancy_notes: values.pregnancy_notes || undefined,
        current_medications: values.current_medications || undefined,
        chewing_swallowing_notes: values.chewing_swallowing_notes || undefined,
        target_weight_kg: values.target_weight_kg ?? null,
      };

      if (editingPatient) {
        const res = await fetch(
          `/api/admin/nutrition/patients/${editingPatient.id}`,
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              full_name: values.full_name,
              nickname: values.nickname,
              gender: values.gender,
              birth_date: values.birth_date || null,
              patient_group: values.patient_group,
              allergies: values.allergies,
              medical_history: values.medical_history,
              notes: values.notes,
              profile_metadata,
              contact: {
                zalo_phone: values.zalo_phone,
                contact_name: values.contact_name,
                contact_relation: values.contact_relation,
                secondary_phone: values.secondary_phone,
                address: values.address,
              },
            }),
          },
        );

        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Cập nhật thất bại");
        messageApi.success("Đã cập nhật hồ sơ");
        onSaved(data.patient, false);
        onClose();
      } else {
        const res = await fetch("/api/admin/nutrition/patients", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contact_id: presetContact?.id || lookupResult?.contact?.id || null,
            zalo_phone: values.zalo_phone,
            contact_name: values.contact_name,
            contact_relation: values.contact_relation,
            secondary_phone: values.secondary_phone,
            address: values.address,
            full_name: values.full_name,
            nickname: values.nickname,
            gender: values.gender,
            birth_date: values.birth_date || null,
            patient_group: values.patient_group,
            allergies: values.allergies,
            medical_history: values.medical_history,
            notes: values.notes,
            profile_metadata,
          }),
        });

        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Không thể tạo hồ sơ");
        messageApi.success("Đã tạo hồ sơ khách hàng!");
        onSaved(data.patient, openVisitImmediately);
        onClose();
      }
    } catch (error) {
      if (error && typeof error === "object" && "errorFields" in error) return;
      messageApi.error(
        error instanceof Error ? error.message : "Đã xảy ra lỗi khi lưu hồ sơ",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      {contextHolder}
      <Modal
        open={open}
        onCancel={onClose}
        width="min(720px, 96vw)"
        centered
        destroyOnHidden
        styles={{
          body: {
            maxHeight: "74vh",
            overflowY: "auto",
            paddingTop: 8,
            paddingBottom: 12,
          },
        }}
        title={
          <Space>
            <UserAddOutlined style={{ color: "#059669" }} />
            <span>
              {editingPatient
                ? `Sửa hồ sơ: ${editingPatient.full_name}`
                : "Tiếp nhận khách khám"}
            </span>
          </Space>
        }
        footer={
          <div className="flex flex-col sm:flex-row sm:justify-end gap-2">
            {editingPatient ? (
              <>
                <Button
                  type="primary"
                  size="large"
                  loading={submitting}
                  onClick={() => handleSubmit(false)}
                  className="w-full sm:w-auto"
                >
                  Lưu thay đổi
                </Button>
                <Button size="large" onClick={onClose} className="w-full sm:w-auto">
                  Hủy
                </Button>
              </>
            ) : (
              <>
                <Button
                  type="primary"
                  size="large"
                  loading={submitting}
                  icon={<ArrowRightOutlined />}
                  onClick={() => handleSubmit(true)}
                  className="w-full sm:w-auto"
                  style={{ height: 46, fontWeight: 600 }}
                >
                  Lưu & Ghi nhận khám ngay
                </Button>
                <div className="flex gap-2">
                  <Button
                    size="large"
                    loading={submitting}
                    onClick={() => handleSubmit(false)}
                    className="flex-1 sm:flex-none"
                  >
                    Chỉ lưu hồ sơ
                  </Button>
                  <Button size="large" onClick={onClose}>
                    Đóng
                  </Button>
                </div>
              </>
            )}
          </div>
        }
      >
        <Form form={form} layout="vertical">
          {/* 1. SĐT Zalo (Ưu tiên hàng đầu trên điện thoại) */}
          <div className="rounded-2xl bg-sky-50/80 border border-sky-200 p-3.5 mb-4">
            <Row gutter={10}>
              <Col xs={24} sm={12}>
                <Form.Item
                  name="zalo_phone"
                  label="Số điện thoại Zalo *"
                  rules={[
                    { required: true, message: "Nhập SĐT Zalo" },
                    {
                      validator: (_, val) =>
                        normalizeZaloPhone(val || "").length >= 8
                          ? Promise.resolve()
                          : Promise.reject(new Error("SĐT tối thiểu 8 chữ số")),
                    },
                  ]}
                  style={{ marginBottom: 10 }}
                >
                  <Input
                    size="large"
                    inputMode="tel"
                    prefix={<PhoneOutlined />}
                    placeholder="VD: 0912345678"
                    disabled={Boolean(presetContact)}
                    style={{ fontSize: 16 }}
                  />
                </Form.Item>
              </Col>
              <Col xs={14} sm={7}>
                <Form.Item
                  name="contact_name"
                  label="Tên người liên hệ"
                  style={{ marginBottom: 10 }}
                >
                  <Input
                    size="large"
                    placeholder="VD: Chị Lan"
                    style={{ fontSize: 16 }}
                  />
                </Form.Item>
              </Col>
              <Col xs={10} sm={5}>
                <Form.Item
                  name="contact_relation"
                  label="Quan hệ"
                  style={{ marginBottom: 10 }}
                >
                  <Select
                    size="large"
                    options={[
                      { value: "Mẹ", label: "Mẹ" },
                      { value: "Bố", label: "Bố" },
                      { value: "Bố / Mẹ", label: "Bố / Mẹ" },
                      { value: "Bản thân", label: "Bản thân" },
                      { value: "Con / Cháu", label: "Con / Cháu" },
                      { value: "Người nhà", label: "Người nhà" },
                    ]}
                  />
                </Form.Item>
              </Col>
            </Row>

            {isLookingUp && (
              <Text type="secondary" style={{ fontSize: 12 }}>
                Đang tìm hồ sơ cũ theo SĐT Zalo...
              </Text>
            )}

            {lookupResult && !editingPatient && (
              <Alert
                type="info"
                showIcon
                className="mt-1"
                message={
                  <span>
                    Khách cũ: <strong>{lookupResult.contact.contact_name}</strong>{" "}
                    ({lookupResult.patients.length} hồ sơ)
                  </span>
                }
                description={
                  <div className="mt-2 space-y-2">
                    <div className="text-xs text-gray-600">
                      Chạm vào tên để khám luôn, hoặc nhập bên dưới để thêm thành
                      viên mới:
                    </div>
                    <div className="flex flex-col gap-1.5">
                      {lookupResult.patients.map((p) => (
                        <Button
                          key={p.id}
                          type="primary"
                          ghost
                          block
                          onClick={() => {
                            onClose();
                            onSelectExistingPatient?.(p.id);
                          }}
                          style={{
                            textAlign: "left",
                            height: "auto",
                            padding: "8px 12px",
                          }}
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-semibold">
                              {p.full_name}
                              {p.nickname ? ` (${p.nickname})` : ""}
                            </span>
                            <Tag color={PATIENT_GROUP_META[p.patient_group].color}>
                              {PATIENT_GROUP_META[p.patient_group].shortLabel}
                            </Tag>
                          </div>
                        </Button>
                      ))}
                    </div>
                  </div>
                }
              />
            )}
          </div>

          {/* 2. Chọn nhóm đối tượng dạng 4 thẻ chạm lớn */}
          <Form.Item name="patient_group" hidden>
            <Input />
          </Form.Item>
          <div className="mb-3.5">
            <div className="text-sm font-medium text-gray-800 mb-2">
              Nhóm đối tượng *
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {GROUP_CARDS.map((card) => {
                const selected = patientGroup === card.value;
                return (
                  <button
                    key={card.value}
                    type="button"
                    onClick={() => form.setFieldValue("patient_group", card.value)}
                    className={`text-left rounded-xl p-2.5 border-2 transition-all cursor-pointer ${
                      selected
                        ? "border-emerald-600 bg-emerald-50/80 shadow-sm"
                        : "border-gray-200 bg-white hover:border-gray-300"
                    }`}
                  >
                    <div
                      className={`text-sm font-bold ${
                        selected ? "text-emerald-800" : "text-gray-800"
                      }`}
                    >
                      {card.title}
                    </div>
                    <div className="text-[11px] text-gray-500 mt-0.5 leading-tight">
                      {card.desc}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Thông tin cơ bản người khám */}
          <Row gutter={10}>
            <Col xs={15} sm={10}>
              <Form.Item
                name="full_name"
                label={patientGroup === "child" ? "Họ tên bé *" : "Họ tên *"}
                rules={[{ required: true, message: "Nhập họ tên" }]}
                style={{ marginBottom: 12 }}
              >
                <Input
                  size="large"
                  placeholder={
                    patientGroup === "child" ? "Nguyễn Minh An" : "Nguyễn Thị Hoa"
                  }
                  style={{ fontSize: 16 }}
                />
              </Form.Item>
            </Col>
            <Col xs={9} sm={5}>
              <Form.Item
                name="nickname"
                label="Tên gọi ở nhà"
                style={{ marginBottom: 12 }}
              >
                <Input
                  size="large"
                  placeholder="Bông, Bi..."
                  style={{ fontSize: 16 }}
                />
              </Form.Item>
            </Col>
            <Col xs={10} sm={4}>
              <Form.Item
                name="gender"
                label="Giới tính"
                style={{ marginBottom: 12 }}
              >
                <Select
                  size="large"
                  options={[
                    { value: "female", label: "Nữ" },
                    { value: "male", label: "Nam" },
                  ]}
                />
              </Form.Item>
            </Col>
            <Col xs={14} sm={5}>
              <Form.Item
                name="birth_date"
                label="Ngày sinh"
                style={{ marginBottom: 12 }}
              >
                <Input size="large" type="date" style={{ fontSize: 15 }} />
              </Form.Item>
            </Col>
          </Row>

          {/* 4. Thông tin chi tiết (thu gọn gọn gàng trên mobile, mở sẵn khi sửa) */}
          <Collapse
            defaultActiveKey={editingPatient ? ["details", "history"] : ["details"]}
            size="small"
            items={[
              {
                key: "details",
                label: (
                  <Text strong style={{ fontSize: 13 }}>
                    {patientGroup === "child"
                      ? "Thông tin bố mẹ & lúc sinh (tùy chọn)"
                      : patientGroup === "pregnant"
                        ? "Thông tin thai kỳ (tùy chọn)"
                        : "Thuốc đang dùng & mục tiêu (tùy chọn)"}
                  </Text>
                ),
                children: (
                  <>
                    {patientGroup === "child" && (
                      <Row gutter={10}>
                        <Col xs={12} sm={6}>
                          <Form.Item name="mother_name" label="Tên mẹ" style={{ marginBottom: 10 }}>
                            <Input style={{ fontSize: 15 }} placeholder="Tên mẹ" />
                          </Form.Item>
                        </Col>
                        <Col xs={12} sm={6}>
                          <Form.Item name="mother_height_cm" label="Cao mẹ (cm)" style={{ marginBottom: 10 }}>
                            <InputNumber inputMode="decimal" min={100} max={220} style={{ width: "100%", fontSize: 15 }} placeholder="158" />
                          </Form.Item>
                        </Col>
                        <Col xs={12} sm={6}>
                          <Form.Item name="father_name" label="Tên bố" style={{ marginBottom: 10 }}>
                            <Input style={{ fontSize: 15 }} placeholder="Tên bố" />
                          </Form.Item>
                        </Col>
                        <Col xs={12} sm={6}>
                          <Form.Item name="father_height_cm" label="Cao bố (cm)" style={{ marginBottom: 10 }}>
                            <InputNumber inputMode="decimal" min={100} max={230} style={{ width: "100%", fontSize: 15 }} placeholder="172" />
                          </Form.Item>
                        </Col>
                        <Col xs={8} sm={6}>
                          <Form.Item name="birth_weight_kg" label="Nặng sinh (kg)" style={{ marginBottom: 4 }}>
                            <InputNumber inputMode="decimal" min={0.5} max={7} step={0.1} style={{ width: "100%", fontSize: 15 }} placeholder="3.2" />
                          </Form.Item>
                        </Col>
                        <Col xs={8} sm={6}>
                          <Form.Item name="birth_height_cm" label="Dài sinh (cm)" style={{ marginBottom: 4 }}>
                            <InputNumber inputMode="decimal" min={30} max={65} step={0.5} style={{ width: "100%", fontSize: 15 }} placeholder="50" />
                          </Form.Item>
                        </Col>
                        <Col xs={8} sm={6}>
                          <Form.Item name="gestational_weeks_at_birth" label="Tuần sinh" style={{ marginBottom: 4 }}>
                            <InputNumber inputMode="numeric" min={24} max={43} style={{ width: "100%", fontSize: 15 }} placeholder="39" />
                          </Form.Item>
                        </Col>
                        <Col xs={24} sm={6}>
                          <Form.Item name="caregiver" label="Người chăm chính" style={{ marginBottom: 4 }}>
                            <Input style={{ fontSize: 15 }} placeholder="Mẹ, bà..." />
                          </Form.Item>
                        </Col>
                      </Row>
                    )}

                    {patientGroup === "pregnant" && (
                      <Row gutter={10}>
                        <Col xs={12} sm={8}>
                          <Form.Item name="due_date" label="Ngày dự sinh" style={{ marginBottom: 6 }}>
                            <Input type="date" style={{ fontSize: 15 }} />
                          </Form.Item>
                        </Col>
                        <Col xs={12} sm={8}>
                          <Form.Item name="pre_pregnancy_weight_kg" label="Nặng trước bầu (kg)" style={{ marginBottom: 6 }}>
                            <InputNumber inputMode="decimal" min={30} max={150} step={0.1} style={{ width: "100%", fontSize: 15 }} placeholder="50" />
                          </Form.Item>
                        </Col>
                        <Col xs={24} sm={8}>
                          <Form.Item name="pregnancy_notes" label="Lưu ý thai kỳ" style={{ marginBottom: 6 }}>
                            <Input style={{ fontSize: 15 }} placeholder="Con so, thiếu sắt..." />
                          </Form.Item>
                        </Col>
                      </Row>
                    )}

                    {(patientGroup === "elderly" || patientGroup === "adult") && (
                      <Row gutter={10}>
                        <Col xs={24} sm={12}>
                          <Form.Item name="current_medications" label="Thuốc đang dùng hằng ngày" style={{ marginBottom: 8 }}>
                            <Input style={{ fontSize: 15 }} placeholder="Huyết áp, tiểu đường..." />
                          </Form.Item>
                        </Col>
                        <Col xs={12} sm={6}>
                          <Form.Item name="target_weight_kg" label="Cân mục tiêu (kg)" style={{ marginBottom: 8 }}>
                            <InputNumber inputMode="decimal" min={25} max={200} step={0.5} style={{ width: "100%", fontSize: 15 }} />
                          </Form.Item>
                        </Col>
                        <Col xs={12} sm={6}>
                          <Form.Item name="chewing_swallowing_notes" label="Nhai / Nuốt" style={{ marginBottom: 8 }}>
                            <Input style={{ fontSize: 15 }} placeholder="Bình thường / Ăn mềm" />
                          </Form.Item>
                        </Col>
                      </Row>
                    )}
                  </>
                ),
              },
              {
                key: "history",
                label: (
                  <Space size={6}>
                    <Text strong style={{ fontSize: 13 }}>
                      Dị ứng, bệnh nền & địa chỉ
                    </Text>
                    <Tag color="red" style={{ margin: 0, fontSize: 11 }}>
                      Quan trọng
                    </Tag>
                  </Space>
                ),
                children: (
                  <Row gutter={10}>
                    <Col xs={24} sm={12}>
                      <Form.Item name="allergies" label="Dị ứng thực phẩm / sữa / thuốc" style={{ marginBottom: 10 }}>
                        <TextArea rows={2} style={{ fontSize: 15 }} placeholder="VD: Dị ứng đạm sữa bò, hải sản..." />
                      </Form.Item>
                    </Col>
                    <Col xs={24} sm={12}>
                      <Form.Item name="medical_history" label="Tiền sử bệnh lý / Bệnh nền" style={{ marginBottom: 10 }}>
                        <TextArea rows={2} style={{ fontSize: 15 }} placeholder="Tiểu đường, huyết áp, hen suyễn..." />
                      </Form.Item>
                    </Col>
                    <Col xs={24} sm={12}>
                      <Form.Item name="address" label="Địa chỉ" style={{ marginBottom: 4 }}>
                        <Input style={{ fontSize: 15 }} placeholder="Quận/Huyện, Tỉnh/TP" />
                      </Form.Item>
                    </Col>
                    <Col xs={24} sm={12}>
                      <Form.Item name="notes" label="Ghi chú nội bộ (khách không thấy)" style={{ marginBottom: 4 }}>
                        <Input style={{ fontSize: 15 }} placeholder="Ghi chú riêng cho bác sĩ" />
                      </Form.Item>
                    </Col>
                  </Row>
                ),
              },
            ]}
          />
        </Form>
      </Modal>
    </>
  );
}
