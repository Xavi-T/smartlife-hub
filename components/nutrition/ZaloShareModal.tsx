"use client";

import { useEffect, useMemo, useState } from "react";
import { Button, Input, Modal, Space, Typography, message } from "antd";
import {
  CopyOutlined,
  LinkOutlined,
  MessageOutlined,
  ExportOutlined,
  CheckCircleFilled,
  ShareAltOutlined,
  PictureOutlined,
} from "@ant-design/icons";
import type {
  NutritionContact,
  NutritionPatient,
  NutritionVisit,
} from "@/types/nutrition";
import {
  buildPublicSlipUrl,
  buildZaloChatUrl,
  buildZaloVisitMessage,
} from "@/lib/nutritionHelpers";
import { downloadOrShareSlipPng } from "@/lib/nutritionSlipImage";

const { TextArea } = Input;
const { Text } = Typography;

interface ZaloShareModalProps {
  open: boolean;
  onClose: () => void;
  visit: NutritionVisit | null;
  patient: NutritionPatient | null;
  contact: NutritionContact | null;
}

export function ZaloShareModal({
  open,
  onClose,
  visit,
  patient,
  contact,
}: ZaloShareModalProps) {
  const [messageApi, contextHolder] = message.useMessage();
  const [origin, setOrigin] = useState("");
  const [customMessage, setCustomMessage] = useState("");
  const [exportingImage, setExportingImage] = useState(false);
  const [canNativeShare, setCanNativeShare] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setOrigin(window.location.origin);
      setCanNativeShare(typeof navigator?.share === "function");
    }
  }, []);

  const shareUrl = useMemo(() => {
    if (!visit?.share_token) return "";
    return buildPublicSlipUrl(visit.share_token, origin || undefined);
  }, [visit?.share_token, origin]);

  useEffect(() => {
    if (open && visit && patient && contact && shareUrl) {
      setCustomMessage(
        buildZaloVisitMessage({ visit, patient, contact, shareUrl }),
      );
    }
  }, [open, visit, patient, contact, shareUrl]);

  const handleNativeShareText = async () => {
    if (!patient || typeof navigator?.share !== "function") return;
    try {
      await navigator.share({
        title: `Phiếu tư vấn dinh dưỡng - ${patient.full_name}`,
        text: customMessage,
      });
    } catch (err) {
      if ((err as Error)?.name !== "AbortError") {
        messageApi.error("Không thể mở hộp chia sẻ, hãy dùng nút Copy & Mở Zalo.");
      }
    }
  };

  const handleShareOrDownloadImage = async () => {
    if (!visit || !patient) return;
    try {
      setExportingImage(true);
      const mode = await downloadOrShareSlipPng({
        visit,
        patient,
        shareUrl,
        preferNativeShare: true,
      });
      if (mode === "downloaded") {
        messageApi.success("Đã tải ảnh phiếu tư vấn (PNG) về máy!");
      }
    } catch (err) {
      if ((err as Error)?.name !== "AbortError") {
        messageApi.error("Không thể tạo ảnh phiếu tư vấn.");
      }
    } finally {
      setExportingImage(false);
    }
  };

  const handleCopyMessage = async () => {
    try {
      await navigator.clipboard.writeText(customMessage);
      messageApi.success("Đã copy tin nhắn Zalo!");
    } catch {
      messageApi.error("Không thể copy tự động, vui lòng bôi đen để copy.");
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      messageApi.success("Đã copy link phiếu tư vấn (vô thời hạn)!");
    } catch {
      messageApi.error("Không thể copy tự động.");
    }
  };

  const handleOpenZalo = async () => {
    try {
      await navigator.clipboard.writeText(customMessage);
      messageApi.success("Đã tự động copy tin nhắn — dán vào khung chat Zalo!");
    } catch {
      // Ignore clipboard failure
    }
    if (contact?.zalo_phone) {
      window.open(buildZaloChatUrl(contact.zalo_phone), "_blank", "noopener");
    }
  };

  return (
    <>
      {contextHolder}
      <Modal
        open={open}
        onCancel={onClose}
        footer={null}
        width="min(560px, 96vw)"
        centered
        styles={{ body: { paddingTop: 8 } }}
        title={
          <Space>
            <CheckCircleFilled style={{ color: "#10b981", fontSize: 18 }} />
            <span>Gửi phiếu tư vấn cho khách</span>
          </Space>
        }
      >
        {visit && patient && contact && (
          <div className="space-y-3.5">
            {/* Nút hành động lớn tối ưu 1 chạm trên điện thoại */}
            <div className="grid grid-cols-1 gap-2.5">
              <Button
                type="primary"
                size="large"
                block
                icon={<MessageOutlined />}
                onClick={handleOpenZalo}
                style={{
                  backgroundColor: "#0068ff",
                  height: 48,
                  fontSize: 15,
                  fontWeight: 600,
                }}
              >
                Copy tin nhắn & Mở Zalo ({contact.zalo_phone})
              </Button>

              <div className="grid grid-cols-2 gap-2">
                {canNativeShare ? (
                  <Button
                    size="large"
                    block
                    icon={<ShareAltOutlined />}
                    onClick={handleNativeShareText}
                    style={{ height: 44, fontWeight: 600 }}
                  >
                    Chia sẻ sang Zalo
                  </Button>
                ) : (
                  <Button
                    size="large"
                    block
                    icon={<CopyOutlined />}
                    onClick={handleCopyMessage}
                    style={{ height: 44, fontWeight: 600 }}
                  >
                    Copy tin nhắn
                  </Button>
                )}

                <Button
                  size="large"
                  block
                  loading={exportingImage}
                  icon={<PictureOutlined />}
                  onClick={handleShareOrDownloadImage}
                  style={{ height: 44, fontWeight: 600 }}
                >
                  Gửi / Lưu ảnh PNG
                </Button>
              </div>
            </div>

            {/* Link công khai vô thời hạn */}
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <Text strong style={{ color: "#065f46", fontSize: 12 }}>
                  Link xem phiếu (Public vô thời hạn)
                </Text>
                <a
                  href={shareUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-semibold text-emerald-700 hover:underline inline-flex items-center gap-1"
                >
                  Mở xem thử <ExportOutlined />
                </a>
              </div>
              <div className="flex gap-2">
                <Input value={shareUrl} readOnly style={{ fontSize: 13 }} />
                <Button icon={<LinkOutlined />} onClick={handleCopyLink}>
                  Copy
                </Button>
              </div>
            </div>

            {/* Nội dung tin nhắn mẫu gửi Zalo */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <Text strong style={{ fontSize: 12 }}>
                  Nội dung tin nhắn (chạm để sửa nếu cần)
                </Text>
                <Button
                  type="link"
                  size="small"
                  icon={<CopyOutlined />}
                  onClick={handleCopyMessage}
                  style={{ padding: 0 }}
                >
                  Copy
                </Button>
              </div>
              <TextArea
                rows={6}
                value={customMessage}
                onChange={(e) => setCustomMessage(e.target.value)}
                style={{ fontSize: 14 }}
              />
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
