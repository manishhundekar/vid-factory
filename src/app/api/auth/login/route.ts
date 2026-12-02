import { NextResponse } from "next/server";
import { createAdminSessionCookie, verifyPasscode } from "@/lib/auth";

export async function POST(req: Request) {
  try {
    const { passcode } = (await req.json()) as { passcode?: string };
    const check = verifyPasscode(passcode);
    if (!check.ok) {
      return NextResponse.json(
        { error: check.reason || "Invalid passcode" },
        { status: check.reason?.includes("not configured") ? 503 : 401 }
      );
    }
    const cookie = await createAdminSessionCookie();
    if (!cookie) {
      return NextResponse.json(
        { error: "AUTH_SECRET is not configured" },
        { status: 503 }
      );
    }
    const res = NextResponse.json({ ok: true });
    res.cookies.set(cookie.name, cookie.value, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: cookie.maxAge,
    });
    return res;
  } catch {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }
}
