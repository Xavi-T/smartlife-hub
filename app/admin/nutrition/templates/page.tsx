"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Alert,
  Button,
  Card,
  Col,
  Empty,
  Form,
  Input,
  Modal,
  Popconfirm,
  Row,
  Select,
  Space,
  Tag,
  Typography,
  message,
} from "antd";
import {
  PlusOutlined,
  EditOutlined,
  DeleteOutlined,
  ArrowLeftOutlined,
  FileTextOutlined,
} from "@ant-design/icons";
import type {
  NutritionTemplate,
  PatientGroup,
  SupplementItem,
} from "@/types/nutrition";
import { PATIENT_GROUP_META } from "@/lib/nutritionHelpers";

const { Title, Text } = Typography;
const { TextArea } = Input;

export default function NutritionTemplatesPage() {
  const router = useRouter();
  const [form] = Form.useForm();
  const [messageApi, contextHolder] = message.useMessage();
  const [templates, setTemplates] = useState<NutritionTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [schemaNotReady, setSchemaNotReady] = useState(false);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editing, setEditing] = useState<NutritionTemplate | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [supplements, setSupplements] = useState<SupplementItem[]>([]);

  const fetchTemplates = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/admin/nutrition/templates");
      const data = await res.json();
      if (!res.ok) {
        if (data.code === "SCHEMA_NOT_READY") {
          setSchemaNotReady(true);
          return;
        }
        throw new Error(data.error || "Không thể tải thư viện mẫu");
      }
      setSchemaNotReady(false);
      setTemplates(data.templates || []);
    } catch (error) {
      messageApi.error(
        error instanceof Error ? error.message : "Lỗi tải thư viện mẫu",
      );
    } finally {
      setLoading(false);
    }
  }, [messageApi]);

  useEffect(() => {
    fetchTemplates();
  }, [fetchTemplates]);

  const openCreateModal = () => {
    setEditing(null);
    form.resetFields();
    form.setFieldsValue({ patient_group: "child" });
    setSupplements([]);
    setIsModalOpen(true);
  };

  const openEditModal = (tpl: NutritionTemplate) => {
    setEditing(tpl);
    form.setFieldsValue({
      title: tpl.title,
      patient_group: tpl.patient_group,
      diagnosis_template: tpl.diagnosis_template || "",
      diet_plan_template: tpl.diet_plan_template || "",
      home_care_template: tpl.home_care_template || "",
    });
    setSupplements(
      Array.isArray(tpl.supplement_template) ? tpl.supplement_template : [],
    );
    setIsModalOpen(true);
  };

  const handleSave = async () => {
    try {
      const values = await form.validateFields();
      setSubmitting(true);
      const payload = {
        ...values,
        supplement_template: supplements.filter((s) => s.name.trim()),
      };

      const url = editing
        ? `/api/admin/nutrition/templates/${editing.id}`
        : "/api/admin/nutrition/templates";
      const method = editing ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Lưu mẫu thất bại");

      messageApi.success(editing ? "Đã cập nhật mẫu" : "Đã thêm mẫu tư vấn mới");
      setIsModalOpen(false);
      fetchTemplates();
    } catch (error) {
      if (error && typeof error === "object" && "errorFields" in error) return;
      messageApi.error(
        error instanceof Error ? error.message : "Không thể lưu mẫu",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const res = await fetch(`/api/admin/nutrition/templates/${id}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Xóa mẫu thất bại");
      messageApi.success("Đã xóa mẫu tư vấn");
      fetchTemplates();
    } catch (error) {
      messageApi.error(error instanceof Error ? error.message : "Lỗi xóa mẫu");
    }
  };

  const renderGroupTag = (group: PatientGroup | "all") => {
    if (group === "all") return <Tag>Dùng chung</Tag>;
    const meta = PATIENT_GROUP_META[group];
    return <Tag color={meta.color}>{meta.shortLabel}</Tag>;
  };

  return (
    <div className="space-y-5">
      {contextHolder}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Space>
            <Button
              icon={<ArrowLeftOutlined />}
              onClick={() => router.push("/admin/nutrition")}
            >
              Hồ sơ
            </Button>
            <Title level={3} style={{ margin: 0 }}>
              <FileTextOutlined style={{ marginRight: 8, color: "#059669" }} />
              Thư viện Mẫu Tư Vấn Nhanh
            </Title>
          </Space>
          <div className="mt-1">
            <Text type="secondary">
              Lưu sẵn các mẫu chế độ ăn & lời dặn hay dùng để bác sĩ điền nhanh
              trong 1 chạm khi đang khám.
            </Text>
          </div>
        </div>
        <Button
          type="primary"
          size="large"
          icon={<PlusOutlined />}
          onClick={openCreateModal}
        >
          Tạo mẫu mới
        </Button>
      </div>

      {schemaNotReady && (
        <Alert
          type="warning"
          showIcon
          message="Chưa chạy file database/nutrition_schema.sql trên Supabase"
        />
      )}

      {!loading && templates.length === 0 ? (
        <Card>
          <Empty description="Chưa có mẫu tư vấn nào">
            <Button type="primary" icon={<PlusOutlined />} onClick={openCreateModal}>
              Tạo mẫu đầu tiên
            </Button>
          </Empty>
        </Card>
      ) : (
        <Row gutter={[16, 16]}>
          {templates.map((tpl) => (
            <Col xs={24} lg={12} key={tpl.id}>
              <Card
                loading={loading}
                title={
                  <Space wrap>
                    <span>{tpl.title}</span>
                    {renderGroupTag(tpl.patient_group)}
                  </Space>
                }
                extra={
                  <Space size="small">
                    <Button
                      size="small"
                      icon={<EditOutlined />}
                      onClick={() => openEditModal(tpl)}
                    >
                      Sửa
                    </Button>
                    <Popconfirm
                      title="Xóa mẫu này?"
                      okText="Xóa"
                      cancelText="Hủy"
                      okButtonProps={{ danger: true }}
                      onConfirm={() => handleDelete(tpl.id)}
                    >
                      <Button size="small" danger icon={<DeleteOutlined />} />
                    </Popconfirm>
                  </Space>
                }
              >
                <div className="space-y-2.5 text-sm text-gray-700">
                  {tpl.diagnosis_template && (
                    <div>
                      <Text strong>Đánh giá mẫu: </Text>
                      <span className="text-gray-600">{tpl.diagnosis_template}</span>
                    </div>
                  )}
                  {tpl.diet_plan_template && (
                    <div>
                      <Text strong>Chế độ ăn mẫu:</Text>
                      <div className="whitespace-pre-line text-xs text-gray-600 bg-gray-50 rounded-lg p-2.5 mt-1 max-h-40 overflow-y-auto">
                        {tpl.diet_plan_template}
                      </div>
                    </div>
                  )}
                  {Array.isArray(tpl.supplement_template) &&
                    tpl.supplement_template.length > 0 && (
                      <div>
                        <Text strong>Vi chất mẫu: </Text>
                        <Space wrap size={4}>
                          {tpl.supplement_template.map((s, i) => (
                            <Tag key={i} color="cyan">
                              {s.name}
                            </Tag>
                          ))}
                        </Space>
                      </div>
                    )}
                </div>
              </Card>
            </Col>
          ))}
        </Row>
      )}

      <Modal
        open={isModalOpen}
        onCancel={() => setIsModalOpen(false)}
        onOk={handleSave}
        confirmLoading={submitting}
        okText={editing ? "Lưu thay đổi" : "Tạo mẫu"}
        cancelText="Hủy"
        width={720}
        title={editing ? "Chỉnh sửa mẫu tư vấn" : "Tạo mẫu tư vấn mới"}
      >
        <Form form={form} layout="vertical" className="pt-2">
          <Row gutter={12}>
            <Col xs={24} sm={16}>
              <Form.Item
                name="title"
                label="Tên mẫu tư vấn *"
                rules={[{ required: true, message: "Nhập tên mẫu" }]}
              >
                <Input placeholder="VD: Trẻ 1-3 tuổi biếng ăn, chậm tăng cân" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={8}>
              <Form.Item name="patient_group" label="Nhóm áp dụng">
                <Select
                  options={[
                    { value: "child", label: "Trẻ em" },
                    { value: "pregnant", label: "Mẹ bầu" },
                    { value: "elderly", label: "Người lớn tuổi" },
                    { value: "adult", label: "Người lớn" },
                    { value: "all", label: "Dùng chung mọi nhóm" },
                  ]}
                />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item name="diagnosis_template" label="Đánh giá / Kết luận mẫu">
            <TextArea rows={2} />
          </Form.Item>

          <Form.Item name="diet_plan_template" label="Chế độ ăn & Thực đơn mẫu">
            <TextArea rows={5} />
          </Form.Item>

          <div className="mb-4">
            <div className="flex items-center justify-between mb-2">
              <Text strong style={{ fontSize: 13 }}>
                Vi chất / Dinh dưỡng bổ sung mẫu (nếu có)
              </Text>
              <Button
                size="small"
                type="dashed"
                icon={<PlusOutlined />}
                onClick={() =>
                  setSupplements((prev) => [
                    ...prev,
                    { name: "", dosage: "", timing: "", notes: "" },
                  ])
                }
              >
                Thêm dòng
              </Button>
            </div>
            <div className="space-y-2">
              {supplements.map((item, idx) => (
                <Row gutter={8} key={idx} align="middle">
                  <Col span={7}>
                    <Input
                      size="small"
                      placeholder="Tên vi chất"
                      value={item.name}
                      onChange={(e) =>
                        setSupplements((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, name: e.target.value } : row,
                          ),
                        )
                      }
                    />
                  </Col>
                  <Col span={5}>
                    <Input
                      size="small"
                      placeholder="Liều dùng"
                      value={item.dosage}
                      onChange={(e) =>
                        setSupplements((prev) =>
                          prev.map((row, i) =>
                            i === idx
                              ? { ...row, dosage: e.target.value }
                              : row,
                          ),
                        )
                      }
                    />
                  </Col>
                  <Col span={5}>
                    <Input
                      size="small"
                      placeholder="Thời điểm"
                      value={item.timing}
                      onChange={(e) =>
                        setSupplements((prev) =>
                          prev.map((row, i) =>
                            i === idx
                              ? { ...row, timing: e.target.value }
                              : row,
                          ),
                        )
                      }
                    />
                  </Col>
                  <Col span={5}>
                    <Input
                      size="small"
                      placeholder="Ghi chú"
                      value={item.notes || ""}
                      onChange={(e) =>
                        setSupplements((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, notes: e.target.value } : row,
                          ),
                        )
                      }
                    />
                  </Col>
                  <Col span={2}>
                    <Button
                      size="small"
                      danger
                      type="text"
                      icon={<DeleteOutlined />}
                      onClick={() =>
                        setSupplements((prev) => prev.filter((_, i) => i !== idx))
                      }
                    />
                  </Col>
                </Row>
              ))}
            </div>
          </div>

          <Form.Item name="home_care_template" label="Lời dặn theo dõi tại nhà mẫu">
            <TextArea rows={3} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
