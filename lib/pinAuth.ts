import type { User } from "@supabase/supabase-js";

export const ADMIN_PIN_COOKIE_NAME = "smartlife_admin_pin";
export const ADMIN_PIN_MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 ngày

const DEFAULT_ADMIN_PIN = "190399";

function getSigningSecret(): string {
  return (
    process.env.ADMIN_PIN_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    "smartlife-hub-pin-fallback-secret"
  );
}

export function getConfiguredAdminPin(): string {
  const configured = (process.env.ADMIN_PIN || DEFAULT_ADMIN_PIN).trim();
  return /^\d{6}$/.test(configured) ? configured : DEFAULT_ADMIN_PIN;
}

export function verifyAdminPin(input: string): boolean {
  const cleaned = (input || "").trim();
  if (!/^\d{6}$/.test(cleaned)) {
    return false;
  }

  const expected = getConfiguredAdminPin();
  let diff = cleaned.length ^ expected.length;
  for (let i = 0; i < expected.length; i++) {
    diff |= cleaned.charCodeAt(i) ^ expected.charCodeAt(i);
  }
  return diff === 0;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function signPayload(payload: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await globalThis.crypto.subtle.importKey(
    "raw",
    encoder.encode(getSigningSecret()),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await globalThis.crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(payload),
  );
  return bytesToHex(new Uint8Array(signature));
}

function timingSafeEqualString(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function createPinSessionToken(): Promise<string> {
  const expiresAt = Date.now() + ADMIN_PIN_MAX_AGE_SECONDS * 1000;
  const pinVersion = await signPayload(`pin:${getConfiguredAdminPin()}`);
  const payload = `v1.${expiresAt}.${pinVersion.slice(0, 12)}`;
  const signature = await signPayload(payload);
  return `${payload}.${signature}`;
}

export async function verifyPinSessionToken(
  token?: string | null,
): Promise<boolean> {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 4) return false;

  const [version, expiresAtStr, pinVersionHash, providedSignature] = parts;
  if (version !== "v1") return false;

  const expiresAt = Number(expiresAtStr);
  if (!Number.isFinite(expiresAt) || expiresAt < Date.now()) {
    return false;
  }

  const expectedPinVersion = (
    await signPayload(`pin:${getConfiguredAdminPin()}`)
  ).slice(0, 12);
  if (!timingSafeEqualString(pinVersionHash, expectedPinVersion)) {
    return false;
  }

  const payload = `${version}.${expiresAtStr}.${pinVersionHash}`;
  const expectedSignature = await signPayload(payload);
  return timingSafeEqualString(providedSignature, expectedSignature);
}

export function getPinAdminUser(): User {
  return {
    id: "pin-admin",
    aud: "authenticated",
    role: "authenticated",
    email: "admin@smartlife.com",
    app_metadata: {
      provider: "pin",
      role: "admin",
    },
    user_metadata: {
      role: "admin",
      fullName: "Quản trị viên (PIN)",
    },
    created_at: new Date(0).toISOString(),
  } as User;
}
