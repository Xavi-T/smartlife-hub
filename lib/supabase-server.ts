import { createServerClient } from "@supabase/ssr";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import type { Database } from "@/types/database";
import {
  ADMIN_PIN_COOKIE_NAME,
  getPinAdminUser,
  verifyPinSessionToken,
} from "@/lib/pinAuth";

function wrapWithPinAuth<T extends { auth: object }>(client: T): T {
  const originalAuth = client.auth;
  const proxiedAuth = new Proxy(originalAuth, {
    get(target, prop, receiver) {
      if (prop === "getUser") {
        return async () => ({
          data: { user: getPinAdminUser() },
          error: null,
        });
      }
      const value = Reflect.get(target, prop, receiver);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });

  return new Proxy(client, {
    get(target, prop, receiver) {
      if (prop === "auth") {
        return proxiedAuth;
      }
      const value = Reflect.get(target, prop, receiver);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}

export async function isPinAuthenticated(): Promise<boolean> {
  const cookieStore = await cookies();
  const pinToken = cookieStore.get(ADMIN_PIN_COOKIE_NAME)?.value;
  return verifyPinSessionToken(pinToken);
}

export async function createServerSupabaseClient(): Promise<
  SupabaseClient<Database>
> {
  const cookieStore = await cookies();
  const pinToken = cookieStore.get(ADMIN_PIN_COOKIE_NAME)?.value;
  const hasValidPinSession = await verifyPinSessionToken(pinToken);

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (hasValidPinSession && serviceRoleKey) {
    const adminClient = createClient<Database>(supabaseUrl, serviceRoleKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
    return wrapWithPinAuth(adminClient);
  }

  const client = createServerClient<Database>(
    supabaseUrl,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) => {
              cookieStore.set(name, value, options);
            });
          } catch {
            // Ignored when called from a Server Component.
          }
        },
      },
    },
  );

  if (hasValidPinSession) {
    return wrapWithPinAuth(client) as unknown as SupabaseClient<Database>;
  }

  return client as unknown as SupabaseClient<Database>;
}

/**
 * Untyped server Supabase client (dùng cho các API route cũ thao tác bảng chưa khai báo trong Database type).
 */
export async function createUntypedServerSupabaseClient(): Promise<
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  SupabaseClient<any>
> {
  const cookieStore = await cookies();
  const pinToken = cookieStore.get(ADMIN_PIN_COOKIE_NAME)?.value;
  const hasValidPinSession = await verifyPinSessionToken(pinToken);

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (hasValidPinSession && serviceRoleKey) {
    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
    return wrapWithPinAuth(adminClient);
  }

  const client = createServerClient(
    supabaseUrl,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) => {
              cookieStore.set(name, value, options);
            });
          } catch {
            // Ignored when called from a Server Component.
          }
        },
      },
    },
  );

  return (
    hasValidPinSession ? wrapWithPinAuth(client) : client
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
  ) as unknown as SupabaseClient<any>;
}
