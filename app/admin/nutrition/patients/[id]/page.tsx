"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import {
  Alert,
  Button,
  Card,
  Col,
  Descriptions,
  Empty,
  Popconfirm,
  Row,
  Space,
  Spin,
  Tag,
  Timeline,
  Typography,
  message,
} from "antd";
import {
  ArrowLeftOutlined,
  PlusOutlined,
  EditOutlined,
  DeleteOutlined,
  MessageOutlined,
  ExportOutlined,
  UserAddOutlined,
  WarningOutlined,
  CalendarOutlined,
  MedicineBoxOutlined,
  PhoneOutlined,
} from "@ant-design/icons";
import type {
  NutritionContact,
  NutritionPatient,
  NutritionVisit,
} from "@/types/nutrition";
import {
  FOLLOWUP_STATUS_META,
  PATIENT_GROUP_META,
  buildPublicSlipUrl,
  calculateMidParentalHeight,
  formatAgeLabel,
  formatDateVN,
  getAdultBmiClassification,
} from "@/lib/nutritionHelpers";
import { NutritionGrowthChart } from "@/components/nutrition/NutritionGrowthChart";
import { PatientFormModal } from "@/components/nutrition/PatientFormModal";
import { VisitFormDrawer } from "@/components/nutrition/VisitFormDrawer";
import { ZaloShareModal } from "@/components/nutrition/ZaloShareModal";

const { Title, Text } = Typography;

type SiblingPatient = Pick<
  NutritionPatient,
  "id" | "full_name" | "nickname" | "patient_group" | "gender" | "birth_date"
>;

function PatientDetailContent() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const patientId = params?.id;

  const [messageApi, contextHolder] = message.useMessage();
  const [patient, setPatient] = useState<
    (NutritionPatient & { contact: NutritionContact }) | null
  >(null);
  const [visits, setVisits] = useState<NutritionVisit[]>([]);
  const [siblings, setSiblings] = useState<SiblingPatient[]>([]);
  const [loading, setLoading] = useState(true);

  // Modals / Drawers
  const [isEditPatientOpen, setIsEditPatientOpen] = useState(false);
  const [isAddSiblingOpen, setIsAddSiblingOpen] = useState(false);
  const [isVisitDrawerOpen, setIsVisitDrawerOpen] = useState(false);
  const [editingVisit, setEditingVisit] = useState<NutritionVisit | null>(null);
  const [sharingVisit, setSharingVisit] = useState<NutritionVisit | null>(null);

  const fetchDetail = useCallback(async () => {
    if (!patientId) return;
    try {
      setLoading(true);
      const res = await fetch(`/api/admin/nutrition/patients/${patientId}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Không thể tải hồ sơ");

      setPatient(data.patient);
      setVisits(data.visits || []);
      setSiblings(data.siblings || []);
    } catch (error) {
      messageApi.error(
        error instanceof Error ? error.message : "Lỗi tải hồ sơ khách hàng",
      );
    } finally {
      setLoading(false);
    }
  }, [patientId, messageApi]);

  useEffect(() => {
    fetchDetail();
  }, [fetchDetail]);

  // Nếu mở kèm ?newVisit=1 thì mở luôn Drawer ghi nhận buổi khám
  useEffect(() => {
    if (!loading && patient && searchParams.get("newVisit") === "1") {
      setEditingVisit(null);
      setIsVisitDrawerOpen(true);
      router.replace(`/admin/nutrition/patients/${patient.id}`);
    }
  }, [loading, patient, searchParams, router]);

  const latestVisit = visits[0] || null;

  const midParentalHeight = useMemo(() => {
    if (!patient || patient.patient_group !== "child") return null;
    const meta = patient.profile_metadata || {};
    return calculateMidParentalHeight(
      meta.father_height_cm,
      meta.mother_height_cm,
      patient.gender,
    );
  }, [patient]);

  const handleDeleteVisit = async (visitId: string) => {
    try {
      const res = await fetch(`/api/admin/nutrition/visits/${visitId}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Xóa thất bại");
      }
      messageApi.success("Đã xóa phiếu khám");
      fetchDetail();
    } catch (error) {
      messageApi.error(
        error instanceof Error ? error.message : "Không thể xóa phiếu khám",
      );
    }
  };

  const handleDeletePatient = async () => {
    if (!patient) return;
    try {
      const res = await fetch(`/api/admin/nutrition/patients/${patient.id}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Không thể xóa hồ sơ");
      messageApi.success("Đã xóa hồ sơ khách hàng");
      router.push("/admin/nutrition");
    } catch (error) {
      messageApi.error(
        error instanceof Error ? error.message : "Lỗi xóa hồ sơ",
      );
    }
  };

  if (loading) {
    return (
      <div className="py-20 text-center">
        <Spin size="large" />
      </div>
    );
  }

  if (!patient) {
    return (
      <Card>
        <Empty description="Không tìm thấy hồ sơ khách hàng">
          <Button onClick={() => router.push("/admin/nutrition")}>
            Quay lại danh sách
          </Button>
        </Empty>
      </Card>
    );
  }

  const groupMeta = PATIENT_GROUP_META[patient.patient_group];
  const meta = patient.profile_metadata || {};

  return (
    <div className="space-y-4 pb-24 md:pb-0">
      {contextHolder}

      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Space wrap>
          <Button
            icon={<ArrowLeftOutlined />}
            onClick={() => router.push("/admin/nutrition")}
          >
            Danh sách
          </Button>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <Title level={3} style={{ margin: 0 }}>
                {patient.full_name}
                {patient.nickname ? ` (${patient.nickname})` : ""}
              </Title>
              <Tag color={groupMeta.color}>{groupMeta.label}</Tag>
            </div>
            <Text type="secondary" style={{ fontSize: 13 }}>
              {patient.gender === "male" ? "Nam" : "Nữ"} •{" "}
              {formatAgeLabel(patient.birth_date, patient.patient_group)} •{" "}
              <PhoneOutlined /> Zalo: <strong>{patient.contact?.zalo_phone}</strong>{" "}
              ({patient.contact?.contact_name})
            </Text>
          </div>
        </Space>

        <Space wrap>
          <Button
            icon={<EditOutlined />}
            onClick={() => setIsEditPatientOpen(true)}
          >
            Sửa hồ sơ
          </Button>
          <Button
            icon={<UserAddOutlined />}
            onClick={() => setIsAddSiblingOpen(true)}
          >
            + Thành viên cùng SĐT Zalo
          </Button>
          <Button
            type="primary"
            size="large"
            icon={<MedicineBoxOutlined />}
            onClick={() => {
              setEditingVisit(null);
              setIsVisitDrawerOpen(true);
            }}
          >
            Ghi nhận buổi khám mới
          </Button>
        </Space>
      </div>

      {/* Các thành viên khác cùng SĐT Zalo */}
      {siblings.length > 0 && (
        <div className="rounded-xl bg-sky-50 border border-sky-200 px-4 py-2.5 flex flex-wrap items-center gap-2">
          <Text strong style={{ fontSize: 13, color: "#0369a1" }}>
            Thành viên khác cùng gia đình ({patient.contact?.zalo_phone}):
          </Text>
          {siblings.map((sib) => (
            <Button
              key={sib.id}
              size="small"
              onClick={() =>
                router.push(`/admin/nutrition/patients/${sib.id}`)
              }
            >
              {sib.full_name}
              {sib.nickname ? ` (${sib.nickname})` : ""} •{" "}
              {PATIENT_GROUP_META[sib.patient_group].shortLabel}
            </Button>
          ))}
        </div>
      )}

      {/* Cảnh báo dị ứng / bệnh nền */}
      {(patient.allergies || patient.medical_history) && (
        <Alert
          type="warning"
          showIcon
          icon={<WarningOutlined />}
          message="Thông tin tiền sử quan trọng cần lưu ý khi tư vấn"
          description={
            <div className="space-y-1 text-sm">
              {patient.allergies && (
                <div>
                  <strong className="text-red-700">Dị ứng:</strong>{" "}
                  {patient.allergies}
                </div>
              )}
              {patient.medical_history && (
                <div>
                  <strong>Bệnh nền / Tiền sử:</strong> {patient.medical_history}
                </div>
              )}
            </div>
          }
        />
      )}

      <Row gutter={[16, 16]}>
        {/* Cột trái: Thông tin cố định & Biểu đồ */}
        <Col xs={24} lg={10}>
          <div className="space-y-4">
            <Card size="small" title="Thông tin hồ sơ cố định">
              <Descriptions column={1} size="small" bordered>
                <Descriptions.Item label="SĐT Zalo">
                  <strong>{patient.contact?.zalo_phone}</strong> (
                  {patient.contact?.contact_name}
                  {patient.contact?.contact_relation
                    ? ` - ${patient.contact.contact_relation}`
                    : ""}
                  )
                </Descriptions.Item>
                <Descriptions.Item label="Ngày sinh">
                  {formatDateVN(patient.birth_date)} (
                  {formatAgeLabel(patient.birth_date, patient.patient_group)})
                </Descriptions.Item>

                {patient.patient_group === "child" && (
                  <>
                    <Descriptions.Item label="Thông tin mẹ">
                      {meta.mother_name || "—"}
                      {meta.mother_height_cm
                        ? ` • Cao ${meta.mother_height_cm} cm`
                        : ""}
                    </Descriptions.Item>
                    <Descriptions.Item label="Thông tin bố">
                      {meta.father_name || "—"}
                      {meta.father_height_cm
                        ? ` • Cao ${meta.father_height_cm} cm`
                        : ""}
                    </Descriptions.Item>
                    {midParentalHeight && (
                      <Descriptions.Item label="Chiều cao tiềm năng di truyền">
                        <Tag color="blue">
                          ~{midParentalHeight.targetCm} cm (khoảng{" "}
                          {midParentalHeight.minCm} - {midParentalHeight.maxCm}{" "}
                          cm)
                        </Tag>
                      </Descriptions.Item>
                    )}
                    {(meta.birth_weight_kg ||
                      meta.birth_height_cm ||
                      meta.gestational_weeks_at_birth) && (
                      <Descriptions.Item label="Lúc sinh">
                        {[
                          meta.birth_weight_kg
                            ? `Nặng ${meta.birth_weight_kg} kg`
                            : "",
                          meta.birth_height_cm
                            ? `Dài ${meta.birth_height_cm} cm`
                            : "",
                          meta.gestational_weeks_at_birth
                            ? `${meta.gestational_weeks_at_birth} tuần`
                            : "",
                        ]
                          .filter(Boolean)
                          .join(" • ")}
                      </Descriptions.Item>
                    )}
                    {meta.caregiver && (
                      <Descriptions.Item label="Người chăm chính">
                        {meta.caregiver}
                      </Descriptions.Item>
                    )}
                  </>
                )}

                {patient.patient_group === "pregnant" && (
                  <>
                    <Descriptions.Item label="Ngày dự kiến sinh">
                      {formatDateVN(meta.due_date)}
                    </Descriptions.Item>
                    <Descriptions.Item label="Cân nặng trước bầu">
                      {meta.pre_pregnancy_weight_kg
                        ? `${meta.pre_pregnancy_weight_kg} kg`
                        : "—"}
                    </Descriptions.Item>
                    {meta.pregnancy_notes && (
                      <Descriptions.Item label="Ghi chú thai kỳ">
                        {meta.pregnancy_notes}
                      </Descriptions.Item>
                    )}
                  </>
                )}

                {(patient.patient_group === "elderly" ||
                  patient.patient_group === "adult") && (
                  <>
                    {meta.current_medications && (
                      <Descriptions.Item label="Thuốc đang dùng">
                        {meta.current_medications}
                      </Descriptions.Item>
                    )}
                    {meta.chewing_swallowing_notes && (
                      <Descriptions.Item label="Nhai / Nuốt">
                        {meta.chewing_swallowing_notes}
                      </Descriptions.Item>
                    )}
                    {meta.target_weight_kg && (
                      <Descriptions.Item label="Cân nặng mục tiêu">
                        {meta.target_weight_kg} kg
                      </Descriptions.Item>
                    )}
                  </>
                )}

                {patient.contact?.address && (
                  <Descriptions.Item label="Địa chỉ">
                    {patient.contact.address}
                  </Descriptions.Item>
                )}
                {patient.notes && (
                  <Descriptions.Item label="Ghi chú nội bộ">
                    {patient.notes}
                  </Descriptions.Item>
                )}
              </Descriptions>

              <div className="mt-3 text-right">
                <Popconfirm
                  title="Xóa hồ sơ khách hàng này?"
                  description="Toàn bộ lịch sử các lần khám của khách hàng này cũng sẽ bị xóa."
                  okText="Xóa"
                  cancelText="Hủy"
                  okButtonProps={{ danger: true }}
                  onConfirm={handleDeletePatient}
                >
                  <Button size="small" danger type="text" icon={<DeleteOutlined />}>
                    Xóa hồ sơ
                  </Button>
                </Popconfirm>
              </div>
            </Card>

            <Card size="small" title="Biểu đồ diễn tiến chỉ số">
              <NutritionGrowthChart
                visits={visits}
                patientGroup={patient.patient_group}
              />
            </Card>
          </div>
        </Col>

        {/* Cột phải: Lịch sử các lần khám */}
        <Col xs={24} lg={14}>
          <Card
            size="small"
            title={`Lịch sử khám & tư vấn (${visits.length} lần)`}
            extra={
              <Button
                type="primary"
                size="small"
                icon={<PlusOutlined />}
                onClick={() => {
                  setEditingVisit(null);
                  setIsVisitDrawerOpen(true);
                }}
              >
                Thêm lần khám
              </Button>
            }
          >
            {visits.length === 0 ? (
              <Empty description="Khách hàng chưa có buổi khám nào">
                <Button
                  type="primary"
                  icon={<MedicineBoxOutlined />}
                  onClick={() => {
                    setEditingVisit(null);
                    setIsVisitDrawerOpen(true);
                  }}
                >
                  Ghi nhận buổi khám đầu tiên
                </Button>
              </Empty>
            ) : (
              <Timeline
                className="pt-2"
                items={visits.map((visit, index) => {
                  const prev = visits[index + 1] || null;
                  const wDiff =
                    visit.weight_kg !== null && prev?.weight_kg !== null
                      ? Math.round(
                          (Number(visit.weight_kg) - Number(prev.weight_kg)) *
                            100,
                        ) / 100
                      : null;
                  const hDiff =
                    visit.height_cm !== null && prev?.height_cm !== null
                      ? Math.round(
                          (Number(visit.height_cm) - Number(prev.height_cm)) *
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

                  return {
                    color: index === 0 ? "green" : "blue",
                    children: (
                      <Card
                        size="small"
                        className="mb-2 border-gray-200"
                        title={
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <Space size="small" wrap>
                              <Tag color={index === 0 ? "green" : "default"}>
                                Lần {visits.length - index}
                              </Tag>
                              <strong>{formatDateVN(visit.visit_date)}</strong>
                              {visit.age_months !== null &&
                                patient.patient_group === "child" && (
                                  <Text type="secondary" style={{ fontSize: 12 }}>
                                    ({visit.age_months} tháng)
                                  </Text>
                                )}
                            </Space>
                            <Space size="small" wrap>
                              <Button
                                size="small"
                                type="primary"
                                style={{ backgroundColor: "#0068ff" }}
                                icon={<MessageOutlined />}
                                onClick={() => setSharingVisit(visit)}
                              >
                                Gửi Zalo
                              </Button>
                              <Button
                                size="small"
                                icon={<ExportOutlined />}
                                onClick={() =>
                                  window.open(slipUrl, "_blank", "noopener")
                                }
                              >
                                Xem phiếu
                              </Button>
                              <Button
                                size="small"
                                icon={<EditOutlined />}
                                onClick={() => {
                                  setEditingVisit(visit);
                                  setIsVisitDrawerOpen(true);
                                }}
                              />
                              <Popconfirm
                                title="Xóa phiếu khám này?"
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
                            </Space>
                          </div>
                        }
                      >
                        {/* Chỉ số */}
                        <div className="flex flex-wrap gap-2 mb-3">
                          {visit.weight_kg !== null && (
                            <Tag color="green">
                              Cân nặng: <strong>{visit.weight_kg} kg</strong>
                              {wDiff !== null
                                ? ` (${wDiff >= 0 ? `+${wDiff}` : wDiff})`
                                : ""}
                            </Tag>
                          )}
                          {visit.height_cm !== null && (
                            <Tag color="blue">
                              Chiều cao: <strong>{visit.height_cm} cm</strong>
                              {hDiff !== null
                                ? ` (${hDiff >= 0 ? `+${hDiff}` : hDiff})`
                                : ""}
                            </Tag>
                          )}
                          {visit.bmi !== null && (
                            <Tag color="geekblue">
                              BMI: <strong>{visit.bmi}</strong>
                              {patient.patient_group !== "child" && bmiClass
                                ? ` (${bmiClass.label})`
                                : ""}
                            </Tag>
                          )}
                          {visit.extra_metrics?.gestational_weeks && (
                            <Tag color="magenta">
                              Tuần thai:{" "}
                              <strong>
                                {visit.extra_metrics.gestational_weeks} tuần
                              </strong>
                            </Tag>
                          )}
                          {visit.extra_metrics?.head_circumference_cm && (
                            <Tag>
                              Vòng đầu:{" "}
                              {visit.extra_metrics.head_circumference_cm} cm
                            </Tag>
                          )}
                          {visit.extra_metrics?.blood_pressure && (
                            <Tag>HA: {visit.extra_metrics.blood_pressure}</Tag>
                          )}
                          {visit.extra_metrics?.blood_glucose && (
                            <Tag>ĐH: {visit.extra_metrics.blood_glucose}</Tag>
                          )}
                        </div>

                        <div className="space-y-2 text-sm text-gray-700">
                          {visit.chief_complaint && (
                            <div>
                              <Text strong>Lý do khám: </Text>
                              <span>{visit.chief_complaint}</span>
                            </div>
                          )}
                          {visit.clinical_findings && (
                            <div>
                              <Text strong>Khám lâm sàng: </Text>
                              <span className="whitespace-pre-line">
                                {visit.clinical_findings}
                              </span>
                            </div>
                          )}
                          {visit.diagnosis_summary && (
                            <div className="rounded-lg bg-emerald-50/70 p-2.5">
                              <Text strong style={{ color: "#065f46" }}>
                                Đánh giá:{" "}
                              </Text>
                              <span className="whitespace-pre-line">
                                {visit.diagnosis_summary}
                              </span>
                            </div>
                          )}
                          {visit.diet_plan && (
                            <div>
                              <Text strong>Tư vấn chế độ ăn:</Text>
                              <div className="whitespace-pre-line text-gray-600 mt-0.5 pl-2 border-l-2 border-emerald-300">
                                {visit.diet_plan}
                              </div>
                            </div>
                          )}
                          {Array.isArray(visit.supplement_plan) &&
                            visit.supplement_plan.length > 0 && (
                              <div>
                                <Text strong>Bổ sung vi chất / dinh dưỡng:</Text>
                                <ul className="list-disc pl-5 mt-1 space-y-0.5 text-gray-600">
                                  {visit.supplement_plan.map((sup, i) => (
                                    <li key={i}>
                                      <strong>{sup.name}</strong>
                                      {sup.dosage ? ` — ${sup.dosage}` : ""}
                                      {sup.timing ? ` (${sup.timing})` : ""}
                                      {sup.notes ? ` • ${sup.notes}` : ""}
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            )}
                          {visit.home_care_notes && (
                            <div>
                              <Text strong>Lời dặn tại nhà:</Text>
                              <div className="whitespace-pre-line text-gray-600 mt-0.5">
                                {visit.home_care_notes}
                              </div>
                            </div>
                          )}
                          {visit.next_visit_date && (
                            <div className="rounded-lg bg-blue-50 border border-blue-100 p-2.5 flex flex-wrap items-center justify-between gap-2">
                              <Space size="small">
                                <CalendarOutlined style={{ color: "#2563eb" }} />
                                <span className="font-medium text-blue-900">
                                  Hẹn tái khám:{" "}
                                  {formatDateVN(visit.next_visit_date)}
                                </span>
                                {visit.next_visit_goal && (
                                  <span className="text-blue-700 text-xs">
                                    — {visit.next_visit_goal}
                                  </span>
                                )}
                              </Space>
                              <Tag
                                color={
                                  FOLLOWUP_STATUS_META[visit.followup_status]
                                    ?.color
                                }
                              >
                                {
                                  FOLLOWUP_STATUS_META[visit.followup_status]
                                    ?.label
                                }
                              </Tag>
                            </div>
                          )}
                        </div>
                      </Card>
                    ),
                  };
                })}
              />
            )}
          </Card>
        </Col>
      </Row>

      {/* Modal sửa hồ sơ */}
      <PatientFormModal
        open={isEditPatientOpen}
        onClose={() => setIsEditPatientOpen(false)}
        editingPatient={patient}
        onSaved={() => fetchDetail()}
      />

      {/* Modal thêm thành viên cùng SĐT Zalo */}
      <PatientFormModal
        open={isAddSiblingOpen}
        onClose={() => setIsAddSiblingOpen(false)}
        presetContact={patient.contact}
        onSaved={(newMember, openVisit) => {
          router.push(
            `/admin/nutrition/patients/${newMember.id}${openVisit ? "?newVisit=1" : ""}`,
          );
        }}
      />

      {/* Drawer ghi nhận / chỉnh sửa buổi khám */}
      <VisitFormDrawer
        open={isVisitDrawerOpen}
        onClose={() => setIsVisitDrawerOpen(false)}
        patient={patient}
        previousVisit={
          editingVisit
            ? visits[visits.findIndex((v) => v.id === editingVisit.id) + 1] ||
              null
            : latestVisit
        }
        editingVisit={editingVisit}
        onSaved={(savedVisit) => {
          fetchDetail();
          setSharingVisit(savedVisit);
        }}
      />

      {/* Modal chia sẻ Zalo 1 chạm */}
      <ZaloShareModal
        open={Boolean(sharingVisit)}
        onClose={() => setSharingVisit(null)}
        visit={sharingVisit}
        patient={patient}
        contact={patient.contact}
      />

      {/* Thanh hành động cố định dưới đáy trên điện thoại */}
      <div className="fixed bottom-0 inset-x-0 z-40 md:hidden bg-white/95 backdrop-blur border-t border-gray-200 px-3 pt-2.5 pb-[calc(0.65rem+env(safe-area-inset-bottom))] shadow-[0_-4px_20px_rgba(0,0,0,0.08)]">
        <div className="max-w-md mx-auto flex gap-2">
          <Button
            type="primary"
            size="large"
            block
            icon={<MedicineBoxOutlined />}
            onClick={() => {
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
            + Ghi nhận buổi khám mới
          </Button>
          {latestVisit && (
            <Button
              type="primary"
              size="large"
              icon={<MessageOutlined />}
              onClick={() => setSharingVisit(latestVisit)}
              style={{
                backgroundColor: "#0068ff",
                height: 46,
                fontWeight: 600,
              }}
            >
              Gửi Zalo
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

export default function PatientDetailPage() {
  return (
    <Suspense
      fallback={
        <div className="py-20 text-center">
          <Spin size="large" />
        </div>
      }
    >
      <PatientDetailContent />
    </Suspense>
  );
}
