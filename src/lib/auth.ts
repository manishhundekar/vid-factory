import crypto from "crypto";
import { cookies } from "next/headers";

const COOKIE_NAME = "reel_admin_session";

function getSecret(): string {
  return process.env.AUTH_SECRET || "dev-only-insecure-secret-change-in-vercel";
}

export function getExpectedPasscode(): string {
  return process.env.ADMIN_PASSCODE || "admin123";
}

function signToken(payload: string): string {
  const sig = crypto
    .createHmac("sha256", getSecret())
    .update(payload)
    .digest("hex");
  return `${payload}.${sig}`;
}

function verifyToken(token: string): boolean {
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const expected = crypto
    .createHmac("sha256", getSecret())
    .update(payload)
    .digest("hex");
  if (sig.length !== expected.length) return false;
  const valid = crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
  if (!valid) return false;
  const exp = Number(payload);
  return Number.isFinite(exp) && Date.now() < exp;
}

export async function createAdminSessionCookie(): Promise<{
  name: string;
  value: string;
  maxAge: number;
}> {
  const maxAge = 60 * 60 * 24 * 7; // 7 days
  const exp = String(Date.now() + maxAge * 1000);
  return {
    name: COOKIE_NAME,
    value: signToken(exp),
    maxAge,
  };
}

export async function isAdminAuthenticated(): Promise<boolean> {
  const store = await cookies();
  const cookie = store.get(COOKIE_NAME);
  if (!cookie?.value) return false;
  return verifyToken(cookie.value);
}

export function getSessionCookieName(): string {
  return COOKIE_NAME;
}
