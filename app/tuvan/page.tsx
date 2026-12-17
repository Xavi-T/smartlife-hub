import type { Metadata } from "next";
import { APP_CONFIG } from "@/lib/appConfig";
import { isPinAuthenticated } from "@/lib/supabase-server";
import { TuvanMobileWorkspace } from "@/components/nutrition/TuvanMobileWorkspace";

export const metadata: Metadata = {
  title: `Tư vấn Dinh dưỡng | ${APP_CONFIG.shopName}`,
  robots: {
    index: false,
    follow: false,
    nocache: true,
  },
};

export default async function TuvanPage() {
  const initialUnlocked = await isPinAuthenticated();
  return <TuvanMobileWorkspace initialUnlocked={initialUnlocked} />;
}
