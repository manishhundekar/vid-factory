import { NextResponse } from "next/server";
import { AdminSettings, AdminSettingsSchema } from "@/lib/adminSettings";
import { isAdminAuthenticated } from "@/lib/auth";
import {
  isLocalRenderEnabled,
  readLocalJson,
  writeLocalJson,
} from "@/lib/localRender";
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
  const r2Configured = isR2Configured();
  const localRenderEnabled = isLocalRenderEnabled();
  let { settings, persistedInR2 } = await getAdminSettings();
  if (!persistedInR2) {
    const localSettings = await readLocalJson<AdminSettings>(
      "config/admin-settings.json"
    );
    if (localSettings) {
      try {
        settings = AdminSettingsSchema.parse(localSettings);
      } catch {
        // fallback to default
      }
    }
  }
  return NextResponse.json(
    {
      settings,
      persistedInR2,
      r2Configured,
      localRenderEnabled,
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
      updatedAt: new Date().toISOString(),
    });
    if (!isR2Configured()) {
      await writeLocalJson("config/admin-settings.json", parsed);
      return NextResponse.json(
        {
          settings: parsed,
          persistedInR2: false,
          persistedLocally: true,
          localRenderEnabled: isLocalRenderEnabled(),
          warning: isLocalRenderEnabled()
            ? "Saved locally (.local-studio/config/admin-settings.json)."
            : "Cloudflare R2 env vars are not set yet. Settings saved locally.",
        },
        { status: 200 }
      );
    }
    const saved = await saveAdminSettings(parsed);
    if (isLocalRenderEnabled()) {
      await writeLocalJson("config/admin-settings.json", saved).catch(() => {});
    }
    return NextResponse.json({
      settings: saved,
      persistedInR2: true,
      localRenderEnabled: isLocalRenderEnabled(),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Invalid settings payload";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
