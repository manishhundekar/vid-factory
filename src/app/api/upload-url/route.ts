import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { createPresignedPutUrl, isR2Configured } from "@/lib/r2";

export async function POST(req: Request) {
  const authed = await isAdminAuthenticated();
  if (!authed) {
    return NextResponse.json(
      { error: "Admin login required" },
      { status: 401 }
    );
  }
  if (!isR2Configured()) {
    return NextResponse.json(
      { error: "Cloudflare R2 is not configured yet" },
      { status: 400 }
    );
  }
  try {
    const { jobId, filename, contentType, kind } = (await req.json()) as {
      jobId: string;
      filename: string;
      contentType: string;
      kind: "flow_clip" | "flow_image" | "custom_bgm" | "character_ref";
    };
    const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, "_");
    const key =
      kind === "custom_bgm"
        ? `jobs/${jobId}/audio_${safeName}`
        : kind === "flow_image"
        ? `jobs/${jobId}/imagen_${safeName}`
        : kind === "character_ref"
        ? `characters/${jobId}_${safeName}`
        : `jobs/${jobId}/flow_${safeName}`;
    const uploadUrl = await createPresignedPutUrl(
      key,
      contentType || "application/octet-stream"
    );
    return NextResponse.json({ key, uploadUrl });
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Failed to create upload URL";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
