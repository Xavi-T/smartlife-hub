import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase-server";

export function createNutritionServiceClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    return null;
  }

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

export async function requireNutritionAdmin() {
  const authClient = await createServerSupabaseClient();
  const {
    data: { user },
  } = await authClient.auth.getUser();

  if (!user) {
    return {
      error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }

  const db = createNutritionServiceClient();
  if (!db) {
    return {
      error: NextResponse.json(
        {
          error:
            "Thiếu cấu hình SUPABASE_SERVICE_ROLE_KEY trên máy chủ. Vui lòng kiểm tra file .env.local.",
        },
        { status: 500 },
      ),
    };
  }

  return { user, db };
}

export function isSchemaMissingError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const err = error as { code?: string; message?: string };
  if (err.code === "42P01" || err.code === "PGRST205") return true;
  const msg = (err.message || "").toLowerCase();
  return (
    msg.includes("does not exist") ||
    msg.includes("could not find the table") ||
    msg.includes("schema cache")
  );
}

export function handleNutritionApiError(error: unknown, fallbackMessage: string) {
  console.error("[Nutrition API Error]:", error);
  if (isSchemaMissingError(error)) {
    return NextResponse.json(
      {
        error:
          "Chưa khởi tạo bảng dữ liệu dinh dưỡng trên Supabase. Vui lòng chạy file database/nutrition_schema.sql trong Supabase SQL Editor.",
        code: "SCHEMA_NOT_READY",
      },
      { status: 503 },
    );
  }

  const message =
    error && typeof error === "object" && "message" in error
      ? String((error as { message: unknown }).message)
      : fallbackMessage;

  return NextResponse.json(
    { error: message || fallbackMessage },
    { status: 500 },
  );
}
