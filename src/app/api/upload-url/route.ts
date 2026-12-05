import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import {
  assertR2WriteAllowed,
  createPresignedPutUrl,
  isR2Configured,
  R2GuardrailError,
} from "@/lib/r2";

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
    const { jobId, filename, contentType, kind, fileSizeBytes } =
      (await req.json()) as {
        jobId: string;
        filename: string;
        contentType: string;
        kind: "flow_clip" | "flow_image" | "custom_bgm" | "character_ref";
        fileSizeBytes?: number;
      };

    // Guard Cloudflare R2 10 GB free-tier cap (hard stop at 9.0 GB)
    await assertR2WriteAllowed(
      typeof fileSizeBytes === "number" && fileSizeBytes > 0
        ? fileSizeBytes
        : 5_000_000
    );

    const safeJobId = String(jobId || "").replace(/[^a-zA-Z0-9_-]/g, "_");
    const safeName = String(filename || "asset").replace(/[^a-zA-Z0-9._-]/g, "_");
    const key =
      kind === "custom_bgm"
        ? `jobs/${safeJobId}/audio_${safeName}`
        : kind === "flow_image"
        ? `jobs/${safeJobId}/imagen_${safeName}`
        : kind === "character_ref"
        ? `characters/${safeJobId}_${safeName}`
        : `jobs/${safeJobId}/flow_${safeName}`;
    const uploadUrl = await createPresignedPutUrl(
      key,
      contentType || "application/octet-stream"
    );
    return NextResponse.json({ key, uploadUrl });
  } catch (err) {
    if (err instanceof R2GuardrailError) {
      return NextResponse.json(
        { error: err.message, guardrailBlocked: true, r2Usage: err.usage },
        { status: 507 }
      );
    }
    const msg =
      err instanceof Error ? err.message : "Failed to create upload URL";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
