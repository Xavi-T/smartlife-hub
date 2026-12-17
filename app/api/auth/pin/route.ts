import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import {
  ADMIN_PIN_COOKIE_NAME,
  ADMIN_PIN_MAX_AGE_SECONDS,
  createPinSessionToken,
  verifyAdminPin,
} from "@/lib/pinAuth";
import { createServerSupabaseClient, isPinAuthenticated } from "@/lib/supabase-server";

export async function GET() {
  try {
    const pinOk = await isPinAuthenticated();
    if (pinOk) {
      return NextResponse.json({ authenticated: true });
    }

    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    return NextResponse.json({ authenticated: Boolean(user) });
  } catch {
    return NextResponse.json({ authenticated: false });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const pin = String(body.pin || "").trim();

    if (!/^\d{6}$/.test(pin)) {
      return NextResponse.json(
        { error: "Vui lòng nhập đủ 6 chữ số mã mở khóa" },
        { status: 400 },
      );
    }

    if (!verifyAdminPin(pin)) {
      return NextResponse.json(
        { error: "Mã mở khóa không đúng. Vui lòng thử lại." },
        { status: 401 },
      );
    }

    const token = await createPinSessionToken();
    const cookieStore = await cookies();

    cookieStore.set(ADMIN_PIN_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: ADMIN_PIN_MAX_AGE_SECONDS,
    });

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json(
      { error: "Không thể xác thực mã mở khóa" },
      { status: 500 },
    );
  }
}

export async function DELETE() {
  const cookieStore = await cookies();
  cookieStore.delete(ADMIN_PIN_COOKIE_NAME);
  return NextResponse.json({ success: true });
}
