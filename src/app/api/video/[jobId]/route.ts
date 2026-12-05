import { GetObjectCommand } from "@aws-sdk/client-s3";
import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { getR2Client, isR2Configured } from "@/lib/r2";

export const dynamic = "force-dynamic";

const SAFE_JOB_ID_REGEX = /^[a-zA-Z0-9_-]{3,80}$/;

export async function GET(
  req: Request,
  context: { params: Promise<{ jobId: string }> }
) {
  const authed = await isAdminAuthenticated();
  if (!authed) {
    return NextResponse.json(
      { error: "Authentication required" },
      { status: 401 }
    );
  }

  if (!isR2Configured()) {
    return NextResponse.json(
      { error: "Cloudflare R2 is not configured" },
      { status: 400 }
    );
  }

  const { jobId } = await context.params;
  if (!SAFE_JOB_ID_REGEX.test(jobId)) {
    return NextResponse.json({ error: "Invalid project ID" }, { status: 400 });
  }

  const { searchParams } = new URL(req.url);
  const asDownload = searchParams.get("download") === "1";
  const rangeHeader = req.headers.get("range") || undefined;

  const key = `renders/${jobId}.mp4`;

  try {
    const client = getR2Client();
    const result = await client.send(
      new GetObjectCommand({
        Bucket: process.env.R2_BUCKET!,
        Key: key,
        Range: rangeHeader,
      })
    );

    if (!result.Body) {
      return NextResponse.json(
        { error: "Rendered video not found" },
        { status: 404 }
      );
    }

    const headers = new Headers();
    headers.set("Content-Type", result.ContentType || "video/mp4");
    headers.set("Accept-Ranges", "bytes");
    headers.set("Cache-Control", "private, max-age=300");
    headers.set("X-Content-Type-Options", "nosniff");
    if (typeof result.ContentLength === "number") {
      headers.set("Content-Length", String(result.ContentLength));
    }
    if (result.ContentRange) {
      headers.set("Content-Range", result.ContentRange);
    }
    if (asDownload) {
      headers.set(
        "Content-Disposition",
        `attachment; filename="${jobId}.mp4"`
      );
    } else {
      headers.set("Content-Disposition", `inline; filename="${jobId}.mp4"`);
    }

    const bodyStream = result.Body.transformToWebStream();
    return new Response(bodyStream, {
      status: result.ContentRange ? 206 : 200,
      headers,
    });
  } catch (err) {
    const code =
      (err as { name?: string; $metadata?: { httpStatusCode?: number } })
        ?.name || "";
    const statusCode =
      (err as { $metadata?: { httpStatusCode?: number } })?.$metadata
        ?.httpStatusCode || 500;
    if (code === "NoSuchKey" || statusCode === 404) {
      return NextResponse.json(
        { error: "Rendered MP4 not found in R2" },
        { status: 404 }
      );
    }
    if (statusCode === 416) {
      return new Response(null, { status: 416 });
    }
    const msg =
      err instanceof Error ? err.message : "Failed to stream rendered video";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
