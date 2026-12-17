"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Alert,
  Button,
  Card,
  Col,
  Empty,
  Input,
  Radio,
  Row,
  Space,
  Spin,
  Statistic,
  Table,
  Tag,
  Tooltip,
  Typography,
  message,
} from "antd";
import type { ColumnsType } from "antd/es/table";
import {
  PlusOutlined,
  SearchOutlined,
  CalendarOutlined,
  UserOutlined,
  EyeOutlined,
  MedicineBoxOutlined,
  ReloadOutlined,
  FileTextOutlined,
  ClockCircleOutlined,
  ExclamationCircleOutlined,
  PhoneOutlined,
} from "@ant-design/icons";
import type {
  NutritionPatientListItem,
  PatientGroup,
} from "@/types/nutrition";
import {
  FOLLOWUP_STATUS_META,
  PATIENT_GROUP_META,
  formatAgeLabel,
  formatDateVN,
} from "@/lib/nutritionHelpers";
import { PatientFormModal } from "@/components/nutrition/PatientFormModal";
import { NutritionMobileBottomBar } from "@/components/nutrition/NutritionMobileBottomBar";

const { Title, Text } = Typography;

interface NutritionStats {
  totalPatients: number;
  todayVisits: number;
  weekVisits: number;
  upcomingFollowups: number;
  overdueFollowups: number;
}

const GROUP_FILTER_OPTIONS: Array<{ value: PatientGroup | "all"; label: string }> =
  [
    { value: "all", label: "Tất cả" },
    { value: "child", label: "Trẻ em" },
    { value: "pregnant", label: "Mẹ bầu" },
    { value: "elderly", label: "Lớn tuổi" },
    { value: "adult", label: "Người lớn" },
  ];

function AdminNutritionContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [messageApi, contextHolder] = message.useMessage();
  const [patients, setPatients] = useState<NutritionPatientListItem[]>([]);
  const [stats, setStats] = useState<NutritionStats>({
    totalPatients: 0,
    todayVisits: 0,
    weekVisits: 0,
    upcomingFollowups: 0,
    overdueFollowups: 0,
  });
  const [loading, setLoading] = useState(true);
  const [schemaNotReady, setSchemaNotReady] = useState(false);
  const [search, setSearch] = useState("");
  const [groupFilter, setGroupFilter] = useState<PatientGroup | "all">("all");
  const [isPatientModalOpen, setIsPatientModalOpen] = useState(false);

  useEffect(() => {
    if (searchParams.get("create") === "1") {
      setIsPatientModalOpen(true);
      router.replace("/admin/nutrition");
    }
  }, [searchParams, router]);

  const fetchPatients = useCallback(
    async (searchText = search, group = groupFilter) => {
      try {
        setLoading(true);
        const params = new URLSearchParams();
        if (searchText.trim()) params.set("search", searchText.trim());
        if (group !== "all") params.set("group", group);

        const res = await fetch(
          `/api/admin/nutrition/patients?${params.toString()}`,
        );
        const data = await res.json();

        if (!res.ok) {
          if (data.code === "SCHEMA_NOT_READY") {
            setSchemaNotReady(true);
            return;
          }
          throw new Error(data.error || "Không thể tải danh sách hồ sơ");
        }

        setSchemaNotReady(false);
        setPatients(data.patients || []);
        if (data.stats) setStats(data.stats);
      } catch (error) {
        messageApi.error(
          error instanceof Error ? error.message : "Lỗi tải dữ liệu",
        );
      } finally {
        setLoading(false);
      }
    },
    [search, groupFilter, messageApi],
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchPatients(search, groupFilter);
    }, 250);
    return () => clearTimeout(timer);
  }, [search, groupFilter, fetchPatients]);

  const todayIso = new Date().toISOString().slice(0, 10);

  const columns: ColumnsType<NutritionPatientListItem> = [
    {
      title: "Khách hàng / Người khám",
      key: "patient",
      render: (_, record) => {
        const meta = PATIENT_GROUP_META[record.patient_group];
        return (
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <a
                onClick={() =>
                  router.push(`/admin/nutrition/patients/${record.id}`)
                }
                className="font-semibold text-gray-900 hover:text-emerald-600 cursor-pointer"
              >
                {record.full_name}
                {record.nickname ? ` (${record.nickname})` : ""}
              </a>
              <Tag color={meta.color}>{meta.shortLabel}</Tag>
            </div>
            <div className="text-xs text-gray-500 mt-0.5">
              {record.gender === "male" ? "Nam" : "Nữ"} •{" "}
              {formatAgeLabel(record.birth_date, record.patient_group)}
              {record.allergies && (
                <Tag color="red" style={{ marginLeft: 6, fontSize: 11 }}>
                  Có dị ứng
                </Tag>
              )}
            </div>
          </div>
        );
      },
    },
    {
      title: "Liên hệ Zalo",
      key: "contact",
      render: (_, record) => (
        <div>
          <div className="font-medium text-blue-700">
            {record.contact?.zalo_phone}
          </div>
          <div className="text-xs text-gray-500">
            {record.contact?.contact_name}
            {record.contact?.contact_relation
              ? ` (${record.contact.contact_relation})`
              : ""}
          </div>
        </div>
      ),
    },
    {
      title: "Lần khám gần nhất",
      key: "latest_visit",
      render: (_, record) => {
        const latest = record.latest_visit;
        if (!latest) {
          return <Text type="secondary">Chưa có buổi khám</Text>;
        }
        return (
          <div className="text-xs">
            <div className="font-medium text-gray-800">
              {formatDateVN(latest.visit_date)}{" "}
              <Tag style={{ marginLeft: 4 }}>{record.total_visits} lần</Tag>
            </div>
            <div className="text-gray-500 mt-0.5">
              {latest.weight_kg ? `${latest.weight_kg} kg` : "—"} •{" "}
              {latest.height_cm ? `${latest.height_cm} cm` : "—"}
              {latest.bmi ? ` • BMI ${latest.bmi}` : ""}
            </div>
          </div>
        );
      },
    },
    {
      title: "Lịch hẹn tái khám",
      key: "next_visit",
      render: (_, record) => {
        const latest = record.latest_visit;
        if (!latest?.next_visit_date) {
          return <Text type="secondary">—</Text>;
        }
        const statusMeta = FOLLOWUP_STATUS_META[latest.followup_status];
        const isOverdue =
          latest.followup_status !== "completed" &&
          latest.next_visit_date < todayIso;

        return (
          <div className="text-xs">
            <div
              className={
                isOverdue
                  ? "font-semibold text-red-600"
                  : "font-medium text-gray-800"
              }
            >
              {formatDateVN(latest.next_visit_date)}
              {isOverdue && (
                <Tag color="red" style={{ marginLeft: 6 }}>
                  Quá hẹn
                </Tag>
              )}
            </div>
            <Tag color={statusMeta.color} style={{ marginTop: 4 }}>
              {statusMeta.label}
            </Tag>
          </div>
        );
      },
    },
    {
      title: "Thao tác",
      key: "actions",
      align: "right",
      render: (_, record) => (
        <Space size="small">
          <Tooltip title="Mở hồ sơ & ghi nhận lần khám mới">
            <Button
              type="primary"
              size="small"
              icon={<MedicineBoxOutlined />}
              onClick={() =>
                router.push(`/admin/nutrition/patients/${record.id}?newVisit=1`)
              }
            >
              Khám mới
            </Button>
          </Tooltip>
          <Button
            size="small"
            icon={<EyeOutlined />}
            onClick={() =>
              router.push(`/admin/nutrition/patients/${record.id}`)
            }
          >
            Hồ sơ
          </Button>
        </Space>
      ),
    },
  ];

  const totalDue = stats.upcomingFollowups + stats.overdueFollowups;

  return (
    <div className="space-y-4 pb-24 md:pb-0">
      {contextHolder}

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Title level={4} style={{ margin: 0 }}>
            Hồ sơ Khám & Tư vấn Dinh dưỡng
          </Title>
          <Text type="secondary" style={{ fontSize: 13 }}>
            Tra cứu theo SĐT Zalo, ghi nhận buổi khám và gửi phiếu cho khách.
          </Text>
        </div>
        <Space wrap className="hidden md:flex">
          <Button
            icon={<CalendarOutlined />}
            onClick={() => router.push("/admin/nutrition/follow-ups")}
          >
            Lịch tái khám ({totalDue})
          </Button>
          <Button
            icon={<FileTextOutlined />}
            onClick={() => router.push("/admin/nutrition/templates")}
          >
            Mẫu tư vấn
          </Button>
          <Button
            type="primary"
            size="large"
            icon={<PlusOutlined />}
            onClick={() => setIsPatientModalOpen(true)}
          >
            Tiếp nhận / Khám mới
          </Button>
        </Space>
      </div>

      {schemaNotReady && (
        <Alert
          type="warning"
          showIcon
          message="Cần chạy file SQL khởi tạo bảng trên Supabase (1 lần duy nhất)"
          description={
            <div className="space-y-1 text-sm">
              <p>
                Mở <strong>Supabase Dashboard → SQL Editor</strong>, dán nội
                dung file <code>database/nutrition_schema.sql</code> và bấm{" "}
                <strong>Run</strong>.
              </p>
            </div>
          }
          action={
            <Button size="small" onClick={() => fetchPatients()}>
              Kiểm tra lại
            </Button>
          }
        />
      )}

      {/* Thống kê gọn 2x2 trên điện thoại, 4 cột trên desktop */}
      <Row gutter={[10, 10]}>
        <Col xs={12} sm={6}>
          <Card size="small" styles={{ body: { padding: "10px 12px" } }}>
            <Statistic
              title={<span className="text-xs">Tổng hồ sơ</span>}
              value={stats.totalPatients}
              valueStyle={{ fontSize: 20 }}
              prefix={<UserOutlined style={{ color: "#059669" }} />}
            />
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card size="small" styles={{ body: { padding: "10px 12px" } }}>
            <Statistic
              title={<span className="text-xs">Khám hôm nay</span>}
              value={stats.todayVisits}
              valueStyle={{ fontSize: 20 }}
              suffix={
                <span className="text-[11px] text-gray-400">
                  ({stats.weekVisits}/tuần)
                </span>
              }
              prefix={<MedicineBoxOutlined style={{ color: "#2563eb" }} />}
            />
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card
            size="small"
            hoverable
            styles={{ body: { padding: "10px 12px" } }}
            onClick={() => router.push("/admin/nutrition/follow-ups")}
          >
            <Statistic
              title={<span className="text-xs">Hẹn 7 ngày tới</span>}
              value={stats.upcomingFollowups}
              valueStyle={{ fontSize: 20 }}
              prefix={<ClockCircleOutlined style={{ color: "#d97706" }} />}
            />
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card
            size="small"
            hoverable
            styles={{ body: { padding: "10px 12px" } }}
            onClick={() => router.push("/admin/nutrition/follow-ups?tab=overdue")}
          >
            <Statistic
              title={<span className="text-xs">Quá hẹn</span>}
              value={stats.overdueFollowups}
              valueStyle={{
                fontSize: 20,
                color: stats.overdueFollowups > 0 ? "#dc2626" : undefined,
              }}
              prefix={<ExclamationCircleOutlined />}
            />
          </Card>
        </Col>
      </Row>

      {/* Tìm kiếm & Lọc nhóm */}
      <div className="space-y-2.5">
        <div className="flex gap-2">
          <Input
            allowClear
            prefix={<SearchOutlined />}
            placeholder="Nhập SĐT Zalo, tên bé, tên bố mẹ..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            size="large"
            style={{ fontSize: 16 }}
          />
          <Button
            size="large"
            icon={<ReloadOutlined />}
            onClick={() => fetchPatients()}
            loading={loading}
          />
        </div>

        {/* Filter pills cuộn ngang mượt trên điện thoại */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex gap-1.5 overflow-x-auto pb-1 md:hidden">
            {GROUP_FILTER_OPTIONS.map((opt) => {
              const active = groupFilter === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setGroupFilter(opt.value)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap border cursor-pointer ${
                    active
                      ? "bg-emerald-600 text-white border-emerald-600"
                      : "bg-white text-gray-700 border-gray-200"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className="hidden md:block">
            <Radio.Group
              value={groupFilter}
              onChange={(e) => setGroupFilter(e.target.value)}
              optionType="button"
              buttonStyle="solid"
            >
              {GROUP_FILTER_OPTIONS.map((opt) => (
                <Radio.Button key={opt.value} value={opt.value}>
                  {opt.label}
                </Radio.Button>
              ))}
            </Radio.Group>
          </div>
        </div>
      </div>

      {/* DANH SÁCH DẠNG THẺ CHẠM CHO ĐIỆN THOẠI (md:hidden) */}
      <div className="md:hidden space-y-2.5">
        {loading ? (
          <div className="py-12 text-center">
            <Spin />
          </div>
        ) : patients.length === 0 ? (
          <Card>
            <Empty
              description="Chưa có hồ sơ khám nào"
              image={Empty.PRESENTED_IMAGE_SIMPLE}
            >
              <Button
                type="primary"
                size="large"
                icon={<PlusOutlined />}
                onClick={() => setIsPatientModalOpen(true)}
              >
                Tiếp nhận khách đầu tiên
              </Button>
            </Empty>
          </Card>
        ) : (
          patients.map((record) => {
            const meta = PATIENT_GROUP_META[record.patient_group];
            const latest = record.latest_visit;
            const isOverdue =
              latest?.next_visit_date &&
              latest.followup_status !== "completed" &&
              latest.next_visit_date < todayIso;

            return (
              <div
                key={record.id}
                className="bg-white rounded-2xl border border-gray-200 p-3.5 shadow-sm space-y-2.5"
              >
                <div
                  className="flex items-start justify-between gap-2 cursor-pointer"
                  onClick={() =>
                    router.push(`/admin/nutrition/patients/${record.id}`)
                  }
                >
                  <div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-base font-bold text-gray-900">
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
                    <div className="text-xs text-gray-500 mt-0.5">
                      {record.gender === "male" ? "Nam" : "Nữ"} •{" "}
                      {formatAgeLabel(record.birth_date, record.patient_group)}
                    </div>
                  </div>
                  <Tag style={{ margin: 0 }}>{record.total_visits} lần</Tag>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs bg-gray-50 rounded-xl px-3 py-2">
                  <div className="text-blue-700 font-semibold">
                    <PhoneOutlined /> {record.contact?.zalo_phone}{" "}
                    <span className="text-gray-500 font-normal">
                      ({record.contact?.contact_name})
                    </span>
                  </div>
                  {latest && (
                    <div className="text-gray-700">
                      {latest.weight_kg ? `${latest.weight_kg}kg` : "—"} •{" "}
                      {latest.height_cm ? `${latest.height_cm}cm` : "—"}
                    </div>
                  )}
                </div>

                {latest?.next_visit_date && (
                  <div className="flex items-center justify-between text-xs px-1">
                    <span
                      className={
                        isOverdue
                          ? "font-semibold text-red-600"
                          : "text-blue-700 font-medium"
                      }
                    >
                      <CalendarOutlined /> Hẹn:{" "}
                      {formatDateVN(latest.next_visit_date)}
                      {isOverdue ? " (Quá hẹn)" : ""}
                    </span>
                    <Tag
                      color={FOLLOWUP_STATUS_META[latest.followup_status]?.color}
                      style={{ margin: 0 }}
                    >
                      {FOLLOWUP_STATUS_META[latest.followup_status]?.label}
                    </Tag>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <Button
                    type="primary"
                    size="large"
                    icon={<MedicineBoxOutlined />}
                    onClick={() =>
                      router.push(
                        `/admin/nutrition/patients/${record.id}?newVisit=1`,
                      )
                    }
                    style={{
                      backgroundColor: "#059669",
                      height: 40,
                      fontWeight: 600,
                    }}
                  >
                    Khám mới
                  </Button>
                  <Button
                    size="large"
                    icon={<EyeOutlined />}
                    onClick={() =>
                      router.push(`/admin/nutrition/patients/${record.id}`)
                    }
                    style={{ height: 40 }}
                  >
                    Xem hồ sơ
                  </Button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* DANH SÁCH DẠNG BẢNG CHO DESKTOP (hidden md:block) */}
      <Card className="hidden md:block">
        <Table
          rowKey="id"
          columns={columns}
          dataSource={patients}
          loading={loading}
          scroll={{ x: 820 }}
          pagination={{ pageSize: 15, showSizeChanger: true }}
          locale={{
            emptyText: (
              <Empty
                description="Chưa có hồ sơ khám dinh dưỡng nào"
                image={Empty.PRESENTED_IMAGE_SIMPLE}
              >
                <Button
                  type="primary"
                  icon={<PlusOutlined />}
                  onClick={() => setIsPatientModalOpen(true)}
                >
                  Tạo hồ sơ khách đầu tiên
                </Button>
              </Empty>
            ),
          }}
        />
      </Card>

      {/* Thanh điều hướng dưới đáy cho điện thoại */}
      <NutritionMobileBottomBar
        onPrimaryAction={() => setIsPatientModalOpen(true)}
        primaryLabel="Khám mới"
        followupBadge={totalDue}
      />

      {/* Modal tạo hồ sơ / tra cứu khách cũ */}
      <PatientFormModal
        open={isPatientModalOpen}
        onClose={() => setIsPatientModalOpen(false)}
        onSaved={(patient, openVisitImmediately) => {
          if (openVisitImmediately) {
            router.push(`/admin/nutrition/patients/${patient.id}?newVisit=1`);
          } else {
            fetchPatients();
          }
        }}
        onSelectExistingPatient={(patientId) => {
          router.push(`/admin/nutrition/patients/${patientId}?newVisit=1`);
        }}
      />
    </div>
  );
}

export default function AdminNutritionPage() {
  return (
    <Suspense
      fallback={
        <div className="py-16 text-center">
          <Spin size="large" />
        </div>
      }
    >
      <AdminNutritionContent />
    </Suspense>
  );
}
