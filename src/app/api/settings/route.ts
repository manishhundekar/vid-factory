import { NextResponse } from "next/server";
import { AdminSettingsSchema } from "@/lib/adminSettings";
import { isAdminAuthenticated } from "@/lib/auth";
import {
  getAdminSettings,
  isR2Configured,
  saveAdminSettings,
} from "@/lib/r2";

export const dynamic = "force-dynamic";

export async function GET() {
  const authed = await isAdminAuthenticated();
  if (!authed) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }
  const { settings, persistedInR2 } = await getAdminSettings();
  return NextResponse.json(
    {
      settings,
      persistedInR2,
      r2Configured: isR2Configured(),
    },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}

export async function PUT(req: Request) {
  const authed = await isAdminAuthenticated();
  if (!authed) {
    return NextResponse.json(
      { error: "Authentication required" },
      { status: 401 }
    );
  }
  try {
    const body = await req.json();
    const parsed = AdminSettingsSchema.parse({
      ...body,
      zeroExtraAccountMode: true,
    });
    if (!isR2Configured()) {
      return NextResponse.json(
        {
          settings: parsed,
          persistedInR2: false,
          warning:
            "Cloudflare R2 env vars are not set yet. Settings validated but not persisted to R2.",
        },
        { status: 200 }
      );
    }
    const saved = await saveAdminSettings(parsed);
    return NextResponse.json({ settings: saved, persistedInR2: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Invalid settings payload";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
