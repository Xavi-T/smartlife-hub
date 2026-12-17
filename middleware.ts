import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import {
  canAccessAdminPath,
  getAdminHomePath,
  getRoleFromUser,
} from "@/lib/rbac";
import {
  ADMIN_PIN_COOKIE_NAME,
  getPinAdminUser,
  verifyPinSessionToken,
} from "@/lib/pinAuth";

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  });

  const isServerActionRequest =
    request.method === "POST" && request.headers.has("next-action");

  if (isServerActionRequest) {
    return response;
  }

  const pathname = request.nextUrl.pathname;
  const isAdminRoute = pathname.startsWith("/admin");
  const isLoginRoute = pathname === "/login";

  // Chỉ kiểm tra phiên đăng nhập ở /admin và /login để các trang public & phiếu /tu-van/[token] tải siêu nhanh
  if (!isAdminRoute && !isLoginRoute) {
    return response;
  }

  const pinToken = request.cookies.get(ADMIN_PIN_COOKIE_NAME)?.value;
  const hasValidPinSession = await verifyPinSessionToken(pinToken);

  let user = hasValidPinSession ? getPinAdminUser() : null;

  if (!user) {
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() {
            return request.cookies.getAll();
          },
          setAll(cookiesToSet) {
            cookiesToSet.forEach(({ name, value }) =>
              request.cookies.set(name, value),
            );
            response = NextResponse.next({
              request,
            });
            cookiesToSet.forEach(({ name, value, options }) =>
              response.cookies.set(name, value, options),
            );
          },
        },
      },
    );

    const {
      data: { user: supabaseUser },
    } = await supabase.auth.getUser();
    user = supabaseUser;
  }

  if (isAdminRoute) {
    if (!user) {
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("redirect", pathname);
      return NextResponse.redirect(loginUrl);
    }

    const role = getRoleFromUser(user);
    if (!canAccessAdminPath(role, pathname)) {
      return NextResponse.redirect(
        new URL(getAdminHomePath(role), request.url),
      );
    }
  }

  if (isLoginRoute && user) {
    const role = getRoleFromUser(user);
    return NextResponse.redirect(new URL(getAdminHomePath(role), request.url));
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|api|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
