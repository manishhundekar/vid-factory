import { NextResponse } from "next/server";
import {
  createAdminSessionCookie,
  getExpectedPasscode,
} from "@/lib/auth";

export async function POST(req: Request) {
  try {
    const { passcode } = (await req.json()) as { passcode?: string };
    if (!passcode || passcode !== getExpectedPasscode()) {
      return NextResponse.json(
        { error: "Invalid admin passcode" },
        { status: 401 }
      );
    }
    const cookie = await createAdminSessionCookie();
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
