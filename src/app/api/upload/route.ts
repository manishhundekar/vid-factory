import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import {
  assertSafeJobId,
  isLocalRenderEnabled,
  sanitizeFilename,
  writeLocalBuffer,
} from "@/lib/localRender";
import {
  assertR2WriteAllowed,
  isR2Configured,
  putBufferToR2,
  R2GuardrailError,
} from "@/lib/r2";

export const dynamic = "force-dynamic";

const MAX_UPLOAD_BYTES = 100 * 1024 * 1024; // 100 MB

const ALLOWED_IMAGE_MIMES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "image/gif",
]);

const ALLOWED_VIDEO_MIMES = new Set([
  "video/mp4",
  "video/webm",
  "video/quicktime",
  "video/x-m4v",
]);

const ALLOWED_AUDIO_MIMES = new Set([
  "audio/mpeg",
  "audio/mp3",
  "audio/wav",
  "audio/x-wav",
  "audio/ogg",
  "audio/mp4",
  "audio/aac",
  "audio/webm",
]);

function inferContentType(
  provided: string,
  filename: string,
  kind: string
): string {
  const clean = (provided || "").toLowerCase().split(";")[0].trim();
  const ext = filename.toLowerCase().split(".").pop() || "";

  if (kind === "flow_image" || kind === "character_ref") {
    if (ALLOWED_IMAGE_MIMES.has(clean)) return clean === "image/jpg" ? "image/jpeg" : clean;
    if (ext === "png") return "image/png";
    if (ext === "webp") return "image/webp";
    if (ext === "gif") return "image/gif";
    if (ext === "jpg" || ext === "jpeg") return "image/jpeg";
    throw new Error("Unsupported image format. Upload PNG, JPG, or WebP.");
  }

  if (kind === "flow_clip") {
    if (ALLOWED_VIDEO_MIMES.has(clean)) return clean;
    if (ext === "mp4" || ext === "m4v") return "video/mp4";
    if (ext === "webm") return "video/webm";
    if (ext === "mov") return "video/quicktime";
    throw new Error("Unsupported video format. Upload MP4, MOV, or WebM.");
  }

  if (kind === "custom_bgm") {
    if (ALLOWED_AUDIO_MIMES.has(clean)) return clean;
    if (ext === "mp3") return "audio/mpeg";
    if (ext === "wav") return "audio/wav";
    if (ext === "ogg") return "audio/ogg";
    if (ext === "m4a" || ext === "aac") return "audio/mp4";
    throw new Error("Unsupported audio format. Upload MP3, WAV, M4A, or OGG.");
  }

  throw new Error("Invalid upload kind.");
}

export async function POST(req: Request) {
  const authed = await isAdminAuthenticated();
  if (!authed) {
    return NextResponse.json(
      { error: "Admin login required" },
      { status: 401 }
    );
  }

  try {
    const formData = await req.formData();
    const fileEntry = formData.get("file");
    const rawJobId = String(formData.get("jobId") || "").trim();
    const kind = String(formData.get("kind") || "").trim();
    const sceneId = String(formData.get("sceneId") || "")
      .replace(/[^a-zA-Z0-9_-]/g, "_")
      .slice(0, 48);

    if (!(fileEntry instanceof File)) {
      return NextResponse.json(
        { error: "No file provided in upload request." },
        { status: 400 }
      );
    }

    if (fileEntry.size <= 0) {
      return NextResponse.json(
        { error: "Selected file is empty." },
        { status: 400 }
      );
    }

    if (fileEntry.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: "File exceeds 100 MB upload limit." },
        { status: 413 }
      );
    }

    const safeJobId = assertSafeJobId(rawJobId || `draft_${Date.now()}`);
    const safeName = sanitizeFilename(fileEntry.name || "asset");
    const contentType = inferContentType(fileEntry.type, safeName, kind);

    const suffix = sceneId ? `${sceneId}_${safeName}` : safeName;
    const key =
      kind === "custom_bgm"
        ? `jobs/${safeJobId}/audio_${safeName}`
        : kind === "flow_image"
        ? `jobs/${safeJobId}/imagen_${suffix}`
        : kind === "character_ref"
        ? `characters/${safeJobId}_${safeName}`
        : `jobs/${safeJobId}/flow_${suffix}`;

    const arrayBuf = await fileEntry.arrayBuffer();
    const buffer = Buffer.from(arrayBuf);

    const r2Configured = isR2Configured();
    const localRender = isLocalRenderEnabled();

    if (r2Configured) {
      await assertR2WriteAllowed(buffer.length);
      await putBufferToR2(key, buffer, contentType);
    }

    // Always write locally when LOCAL_RENDER=true or when R2 is not configured
    if (localRender || !r2Configured) {
      await writeLocalBuffer(key, buffer);
    }

    return NextResponse.json({
      ok: true,
      key,
      contentType,
      size: buffer.length,
      storage: r2Configured && localRender ? "r2+local" : r2Configured ? "r2" : "local",
      previewUrl: `/api/asset?key=${encodeURIComponent(key)}`,
    });
  } catch (err) {
    if (err instanceof R2GuardrailError) {
      return NextResponse.json(
        { error: err.message, guardrailBlocked: true, r2Usage: err.usage },
        { status: 507 }
      );
    }
    const msg = err instanceof Error ? err.message : "Media upload failed";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
