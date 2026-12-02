// Edge- and Node-compatible HMAC-SHA256 session token helper using Web Crypto API

export const SESSION_COOKIE_NAME = "reel_admin_session";

function getAuthSecret(): string | null {
  const s = process.env.AUTH_SECRET?.trim();
  return s && s.length >= 16 ? s : null;
}

export function getAdminPasscode(): string | null {
  const p = process.env.ADMIN_PASSCODE?.trim();
  return p && p.length > 0 ? p : null;
}

export function isAuthConfigured(): boolean {
  return Boolean(getAuthSecret() && getAdminPasscode());
}

async function hmacHex(secret: string, data: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sigBuf = await crypto.subtle.sign("HMAC", key, enc.encode(data));
  return Array.from(new Uint8Array(sigBuf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function signSessionToken(): Promise<{
  name: string;
  value: string;
  maxAge: number;
} | null> {
  const secret = getAuthSecret();
  if (!secret) return null;
  const maxAge = 60 * 60 * 24 * 7;
  const exp = String(Date.now() + maxAge * 1000);
  const sig = await hmacHex(secret, exp);
  return {
    name: SESSION_COOKIE_NAME,
    value: `${exp}.${sig}`,
    maxAge,
  };
}

export async function verifySessionToken(token?: string | null): Promise<boolean> {
  if (!token) return false;
  const secret = getAuthSecret();
  if (!secret) return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [expStr, sig] = parts;
  const expected = await hmacHex(secret, expStr);
  if (!constantTimeEqual(sig, expected)) return false;
  const exp = Number(expStr);
  return Number.isFinite(exp) && Date.now() < exp;
}
