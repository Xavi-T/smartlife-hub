import type { Metadata } from "next";
import { APP_CONFIG } from "@/lib/appConfig";
import { PublicConsultationSlip } from "@/components/nutrition/PublicConsultationSlip";

export const metadata: Metadata = {
  title: `Phiếu Tư Vấn Dinh Dưỡng | ${APP_CONFIG.shopName}`,
  description: `Phiếu tổng kết khám & tư vấn dinh dưỡng từ ${APP_CONFIG.shopName}.`,
  robots: {
    index: false,
    follow: false,
    nocache: true,
  },
};

export default async function PublicNutritionSlipPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <PublicConsultationSlip token={token} />;
}
