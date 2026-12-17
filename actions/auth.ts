"use server";

import { cookies } from "next/headers";
import { createServerSupabaseClient } from "@/lib/supabase-server";
import {
  ADMIN_PIN_COOKIE_NAME,
  ADMIN_PIN_MAX_AGE_SECONDS,
  createPinSessionToken,
  verifyAdminPin,
} from "@/lib/pinAuth";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";

function sanitizeRedirectPath(redirectPath?: string | null): string {
  if (!redirectPath) return "/admin";
  if (redirectPath.startsWith("/admin")) {
    return redirectPath;
  }
  return "/admin";
}

export async function loginWithPin(pin: string, redirectTo?: string) {
  const cleaned = (pin || "").trim();

  if (!/^\d{6}$/.test(cleaned)) {
    return {
      success: false,
      error: "Vui lòng nhập đủ 6 chữ số mã PIN",
    };
  }

  if (!verifyAdminPin(cleaned)) {
    return {
      success: false,
      error: "Mã PIN không chính xác. Vui lòng thử lại.",
    };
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

  revalidatePath("/", "layout");
  redirect(sanitizeRedirectPath(redirectTo));
}

export async function login(formData: FormData) {
  const pin = formData.get("pin") as string | null;
  const redirectTo = formData.get("redirect") as string | null;

  if (pin !== null) {
    return loginWithPin(pin, redirectTo || undefined);
  }

  const email = formData.get("email") as string;
  const password = formData.get("password") as string;

  if (!email || !password) {
    return {
      success: false,
      error: "Vui lòng nhập mã PIN 6 số",
    };
  }

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error || !data.user) {
    return {
      success: false,
      error: error?.message || "Đăng nhập thất bại",
    };
  }

  revalidatePath("/", "layout");
  redirect(sanitizeRedirectPath(redirectTo));
}

export async function logout() {
  const cookieStore = await cookies();
  cookieStore.delete(ADMIN_PIN_COOKIE_NAME);

  try {
    const supabase = await createServerSupabaseClient();
    await supabase.auth.signOut();
  } catch {
    // Ignore when only PIN session was used
  }

  revalidatePath("/", "layout");
  redirect("/login");
}

export async function getCurrentUser() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
}
