import { cookies } from "next/headers";
import {
  getAdminPasscode,
  isAuthConfigured,
  SESSION_COOKIE_NAME,
  signSessionToken,
  verifySessionToken,
} from "./authToken";
import { isLocalRenderEnabled } from "./localRender";

export function verifyPasscode(input?: string): { ok: boolean; reason?: string } {
  if (isLocalRenderEnabled()) {
    return { ok: true };
  }
  if (!isAuthConfigured()) {
    return {
      ok: false,
      reason:
        "Server authentication is not configured. Set ADMIN_PASSCODE and AUTH_SECRET (16+ chars) in environment variables.",
    };
  }
  const expected = getAdminPasscode()!;
  if (!input || input.length !== expected.length) {
    return { ok: false, reason: "Invalid passcode" };
  }
  let diff = 0;
  for (let i = 0; i < input.length; i++) {
    diff |= input.charCodeAt(i) ^ expected.charCodeAt(i);
  }
  return diff === 0 ? { ok: true } : { ok: false, reason: "Invalid passcode" };
}

export async function createAdminSessionCookie() {
  return signSessionToken();
}

export async function isAdminAuthenticated(): Promise<boolean> {
  if (isLocalRenderEnabled()) {
    return true;
  }
  const store = await cookies();
  const cookie = store.get(SESSION_COOKIE_NAME);
  return verifySessionToken(cookie?.value);
}

export function getSessionCookieName(): string {
  return SESSION_COOKIE_NAME;
}
