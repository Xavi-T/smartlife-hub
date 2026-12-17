"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Alert,
  Badge,
  Button,
  Card,
  Empty,
  Select,
  Space,
  Spin,
  Table,
  Tabs,
  Tag,
  Typography,
  message,
} from "antd";
import type { ColumnsType } from "antd/es/table";
import {
  CalendarOutlined,
  CopyOutlined,
  MessageOutlined,
  MedicineBoxOutlined,
  ReloadOutlined,
  ArrowLeftOutlined,
  PhoneOutlined,
} from "@ant-design/icons";
import type {
  FollowupStatus,
  NutritionContact,
  NutritionPatient,
  NutritionVisit,
} from "@/types/nutrition";
import {
  FOLLOWUP_STATUS_META,
  PATIENT_GROUP_META,
  buildPublicSlipUrl,
  buildZaloChatUrl,
  buildZaloReminderMessage,
  formatDateVN,
} from "@/lib/nutritionHelpers";
import { NutritionMobileBottomBar } from "@/components/nutrition/NutritionMobileBottomBar";

const { Title, Text } = Typography;

interface FollowupRow extends NutritionVisit {
  bucket: "today" | "upcoming" | "overdue" | "future" | "completed";
  patient: NutritionPatient & { contact: NutritionContact };
}

function NutritionFollowupsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialTab = searchParams.get("tab") || "due";

  const [messageApi, contextHolder] = message.useMessage();
  const [rows, setRows] = useState<FollowupRow[]>([]);
  const [summary, setSummary] = useState({
    today: 0,
    upcoming: 0,
    overdue: 0,
    completed: 0,
    total: 0,
  });
  const [loading, setLoading] = useState(true);
  const [schemaNotReady, setSchemaNotReady] = useState(false);
  const [activeTab, setActiveTab] = useState(initialTab);

  const fetchFollowups = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/admin/nutrition/follow-ups");
      const data = await res.json();
      if (!res.ok) {
        if (data.code === "SCHEMA_NOT_READY") {
          setSchemaNotReady(true);
          return;
        }
        throw new Error(data.error || "Không thể tải lịch hẹn tái khám");
      }
      setSchemaNotReady(false);
      setRows(data.followups || []);
      if (data.summary) setSummary(data.summary);
    } catch (error) {
      messageApi.error(
        error instanceof Error ? error.message : "Lỗi tải lịch hẹn",
      );
    } finally {
      setLoading(false);
    }
  }, [messageApi]);

  useEffect(() => {
    fetchFollowups();
  }, [fetchFollowups]);

  const updateStatus = async (visitId: string, status: FollowupStatus) => {
    try {
      const res = await fetch(`/api/admin/nutrition/visits/${visitId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ followup_status: status }),
      });
      if (!res.ok) throw new Error("Cập nhật trạng thái thất bại");
      messageApi.success("Đã cập nhật trạng thái nhắc lịch");
      fetchFollowups();
    } catch (error) {
      messageApi.error(
        error instanceof Error ? error.message : "Lỗi cập nhật",
      );
    }
  };

  const handleReminderZalo = async (
    row: FollowupRow,
    openZaloAfterCopy: boolean,
  ) => {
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
      messageApi.success(
        openZaloAfterCopy
          ? "Đã copy tin nhắn nhắc lịch — dán vào Zalo để gửi!"
          : "Đã copy tin nhắn nhắc lịch!",
      );
    } catch {
      messageApi.warning("Không thể copy tự động");
    }

    if (row.followup_status === "pending") {
      updateStatus(row.id, "reminded");
    }

    if (openZaloAfterCopy && row.patient?.contact?.zalo_phone) {
      window.open(
        buildZaloChatUrl(row.patient.contact.zalo_phone),
        "_blank",
        "noopener",
      );
    }
  };

  const filteredRows = useMemo(() => {
    switch (activeTab) {
      case "due":
        return rows.filter(
          (r) =>
            r.bucket === "overdue" ||
            r.bucket === "today" ||
            r.bucket === "upcoming",
        );
      case "today":
        return rows.filter((r) => r.bucket === "today");
      case "overdue":
        return rows.filter((r) => r.bucket === "overdue");
      case "completed":
        return rows.filter((r) => r.bucket === "completed");
      default:
        return rows;
    }
  }, [rows, activeTab]);

  const columns: ColumnsType<FollowupRow> = [
    {
      title: "Ngày hẹn tái khám",
      key: "next_visit_date",
      width: 170,
      render: (_, record) => (
        <div>
          <div
            className={
              record.bucket === "overdue"
                ? "font-bold text-red-600"
                : record.bucket === "today"
                  ? "font-bold text-emerald-700"
                  : "font-semibold text-gray-800"
            }
          >
            {formatDateVN(record.next_visit_date)}
          </div>
          <div className="mt-1">
            {record.bucket === "overdue" && <Tag color="red">Quá hẹn</Tag>}
            {record.bucket === "today" && <Tag color="green">Hôm nay</Tag>}
            {record.bucket === "upcoming" && (
              <Tag color="gold">Trong 7 ngày</Tag>
            )}
            {record.bucket === "completed" && (
              <Tag color="default">Đã hoàn thành</Tag>
            )}
          </div>
        </div>
      ),
    },
    {
      title: "Khách hàng & Liên hệ Zalo",
      key: "patient",
      render: (_, record) => {
        const p = record.patient;
        const meta = PATIENT_GROUP_META[p.patient_group];
        return (
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <a
                onClick={() =>
                  router.push(`/admin/nutrition/patients/${p.id}`)
                }
                className="font-semibold text-gray-900 hover:text-emerald-600 cursor-pointer"
              >
                {p.full_name}
                {p.nickname ? ` (${p.nickname})` : ""}
              </a>
              <Tag color={meta.color}>{meta.shortLabel}</Tag>
            </div>
            <div className="text-xs text-gray-500 mt-0.5">
              Zalo:{" "}
              <strong className="text-blue-700">
                {p.contact?.zalo_phone}
              </strong>{" "}
              ({p.contact?.contact_name}) • Lần gần nhất:{" "}
              {formatDateVN(record.visit_date)}
            </div>
          </div>
        );
      },
    },
    {
      title: "Mục tiêu đánh giá lại",
      dataIndex: "next_visit_goal",
      key: "next_visit_goal",
      render: (val) =>
        val ? (
          <span className="text-sm text-gray-700">{val}</span>
        ) : (
          <Text type="secondary">Kiểm tra tăng trưởng & chế độ ăn</Text>
        ),
    },
    {
      title: "Trạng thái",
      key: "followup_status",
      width: 175,
      render: (_, record) => (
        <Select
          size="small"
          value={record.followup_status}
          style={{ width: 155 }}
          onChange={(val) => updateStatus(record.id, val as FollowupStatus)}
          options={(
            Object.keys(FOLLOWUP_STATUS_META) as FollowupStatus[]
          ).map((key) => ({
            value: key,
            label: FOLLOWUP_STATUS_META[key].label,
          }))}
        />
      ),
    },
    {
      title: "Nhắc lịch / Tái khám",
      key: "actions",
      align: "right",
      render: (_, record) => (
        <Space size="small" wrap>
          <Button
            size="small"
            type="primary"
            style={{ backgroundColor: "#0068ff" }}
            icon={<MessageOutlined />}
            onClick={() => handleReminderZalo(record, true)}
          >
            Nhắc Zalo
          </Button>
          <Button
            size="small"
            icon={<CopyOutlined />}
            onClick={() => handleReminderZalo(record, false)}
          >
            Copy
          </Button>
          <Button
            size="small"
            icon={<MedicineBoxOutlined />}
            onClick={() =>
              router.push(
                `/admin/nutrition/patients/${record.patient.id}?newVisit=1`,
              )
            }
          >
            Khám lại
          </Button>
        </Space>
      ),
    },
  ];

  const totalDue = summary.overdue + summary.today + summary.upcoming;

  return (
    <div className="space-y-4 pb-24 md:pb-0">
      {contextHolder}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <Space>
            <Button
              className="hidden md:inline-flex"
              icon={<ArrowLeftOutlined />}
              onClick={() => router.push("/admin/nutrition")}
            >
              Hồ sơ
            </Button>
            <Title level={4} style={{ margin: 0 }}>
              <CalendarOutlined style={{ marginRight: 8, color: "#2563eb" }} />
              Lịch hẹn tái khám
            </Title>
          </Space>
          <div className="mt-0.5">
            <Text type="secondary" style={{ fontSize: 13 }}>
              Nhắc khách đúng hẹn qua Zalo chỉ với 1 chạm.
            </Text>
          </div>
        </div>

        <Button
          icon={<ReloadOutlined />}
          onClick={fetchFollowups}
          loading={loading}
        >
          Làm mới
        </Button>
      </div>

      {schemaNotReady && (
        <Alert
          type="warning"
          showIcon
          message="Chưa chạy file database/nutrition_schema.sql trên Supabase"
        />
      )}

      <Tabs
        activeKey={activeTab}
        onChange={setActiveTab}
        items={[
          {
            key: "due",
            label: (
              <Space size={6}>
                <span>Cần nhắc</span>
                <Badge count={totalDue} color="#059669" />
              </Space>
            ),
          },
          {
            key: "today",
            label: (
              <Space size={6}>
                <span>Hôm nay</span>
                <Badge count={summary.today} color="#2563eb" />
              </Space>
            ),
          },
          {
            key: "overdue",
            label: (
              <Space size={6}>
                <span>Quá hẹn</span>
                <Badge count={summary.overdue} color="#dc2626" />
              </Space>
            ),
          },
          {
            key: "all",
            label: `Tất cả (${summary.total})`,
          },
          {
            key: "completed",
            label: `Đã xong (${summary.completed})`,
          },
        ]}
      />

      {/* Dạng thẻ chạm cho điện thoại */}
      <div className="md:hidden space-y-2.5">
        {loading ? (
          <div className="py-12 text-center">
            <Spin />
          </div>
        ) : filteredRows.length === 0 ? (
          <Card>
            <Empty description="Không có lịch hẹn nào trong mục này" />
          </Card>
        ) : (
          filteredRows.map((record) => {
            const p = record.patient;
            const meta = PATIENT_GROUP_META[p.patient_group];
            return (
              <div
                key={record.id}
                className="bg-white rounded-2xl border border-gray-200 p-3.5 shadow-sm space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div
                      className="text-base font-bold text-gray-900 cursor-pointer"
                      onClick={() =>
                        router.push(`/admin/nutrition/patients/${p.id}`)
                      }
                    >
                      {p.full_name}
                      {p.nickname ? ` (${p.nickname})` : ""}
                    </div>
                    <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                      <Tag color={meta.color} style={{ margin: 0 }}>
                        {meta.shortLabel}
                      </Tag>
                      {record.bucket === "overdue" && (
                        <Tag color="red" style={{ margin: 0 }}>
                          Quá hẹn
                        </Tag>
                      )}
                      {record.bucket === "today" && (
                        <Tag color="green" style={{ margin: 0 }}>
                          Hôm nay
                        </Tag>
                      )}
                      {record.bucket === "upcoming" && (
                        <Tag color="gold" style={{ margin: 0 }}>
                          Sắp đến hẹn
                        </Tag>
                      )}
                    </div>
                  </div>
                  <div className="text-right">
                    <div
                      className={`text-sm font-bold ${
                        record.bucket === "overdue"
                          ? "text-red-600"
                          : "text-blue-700"
                      }`}
                    >
                      {formatDateVN(record.next_visit_date)}
                    </div>
                    <div className="text-[11px] text-gray-400">
                      Khám: {formatDateVN(record.visit_date)}
                    </div>
                  </div>
                </div>

                <div className="text-xs bg-gray-50 rounded-xl px-3 py-2 space-y-1">
                  <div className="text-blue-700 font-semibold">
                    <PhoneOutlined /> {p.contact?.zalo_phone}{" "}
                    <span className="text-gray-500 font-normal">
                      ({p.contact?.contact_name})
                    </span>
                  </div>
                  {record.next_visit_goal && (
                    <div className="text-gray-700">
                      Mục tiêu: {record.next_visit_goal}
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2">
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    Trạng thái:
                  </Text>
                  <Select
                    size="middle"
                    value={record.followup_status}
                    style={{ width: 170 }}
                    onChange={(val) =>
                      updateStatus(record.id, val as FollowupStatus)
                    }
                    options={(
                      Object.keys(FOLLOWUP_STATUS_META) as FollowupStatus[]
                    ).map((key) => ({
                      value: key,
                      label: FOLLOWUP_STATUS_META[key].label,
                    }))}
                  />
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <Button
                    type="primary"
                    size="large"
                    style={{
                      backgroundColor: "#0068ff",
                      height: 40,
                      fontWeight: 600,
                    }}
                    icon={<MessageOutlined />}
                    onClick={() => handleReminderZalo(record, true)}
                  >
                    Nhắc Zalo
                  </Button>
                  <Button
                    size="large"
                    icon={<MedicineBoxOutlined />}
                    onClick={() =>
                      router.push(
                        `/admin/nutrition/patients/${p.id}?newVisit=1`,
                      )
                    }
                    style={{ height: 40, fontWeight: 600 }}
                  >
                    Khám lại
                  </Button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Dạng bảng cho desktop */}
      <Card className="hidden md:block">
        <Table
          rowKey="id"
          columns={columns}
          dataSource={filteredRows}
          loading={loading}
          scroll={{ x: 920 }}
          pagination={{ pageSize: 15 }}
          locale={{
            emptyText: (
              <Empty description="Không có lịch hẹn nào trong mục này" />
            ),
          }}
        />
      </Card>

      <NutritionMobileBottomBar followupBadge={totalDue} />
    </div>
  );
}

export default function NutritionFollowupsPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-center">
          <Spin size="large" />
        </div>
      }
    >
      <NutritionFollowupsContent />
    </Suspense>
  );
}
