import fs from "node:fs";
import fsp from "node:fs/promises";
import { Readable } from "node:stream";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import {
  assertSafeJobId,
  keyToLocalPath,
  localFileExists,
} from "@/lib/localRender";
import { getR2Client, isR2Configured } from "@/lib/r2";

export const dynamic = "force-dynamic";

async function streamLocalVideo(
  filePath: string,
  jobId: string,
  rangeHeader: string | undefined,
  asDownload: boolean
): Promise<Response> {
  const stat = await fsp.stat(filePath);
  const fileSize = stat.size;
  const headers = new Headers();
  headers.set("Content-Type", "video/mp4");
  headers.set("Accept-Ranges", "bytes");
  headers.set("Cache-Control", "private, max-age=300");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set(
    "Content-Disposition",
    asDownload
      ? `attachment; filename="${jobId}.mp4"`
      : `inline; filename="${jobId}.mp4"`
  );

  if (rangeHeader) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
    if (!match) {
      return new Response(null, { status: 416 });
    }
    const start = match[1] ? parseInt(match[1], 10) : 0;
    const end = match[2] ? Math.min(parseInt(match[2], 10), fileSize - 1) : fileSize - 1;
    if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= fileSize) {
      return new Response(null, {
        status: 416,
        headers: { "Content-Range": `bytes */${fileSize}` },
      });
    }
    headers.set("Content-Range", `bytes ${start}-${end}/${fileSize}`);
    headers.set("Content-Length", String(end - start + 1));
    const nodeStream = fs.createReadStream(filePath, { start, end });
    return new Response(Readable.toWeb(nodeStream) as ReadableStream, {
      status: 206,
      headers,
    });
  }

  headers.set("Content-Length", String(fileSize));
  const nodeStream = fs.createReadStream(filePath);
  return new Response(Readable.toWeb(nodeStream) as ReadableStream, {
    status: 200,
    headers,
  });
}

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

  let jobId: string;
  try {
    jobId = assertSafeJobId((await context.params).jobId);
  } catch {
    return NextResponse.json({ error: "Invalid project ID" }, { status: 400 });
  }

  const { searchParams } = new URL(req.url);
  const asDownload = searchParams.get("download") === "1";
  const rangeHeader = req.headers.get("range") || undefined;
  const key = `renders/${jobId}.mp4`;

  // Prefer local render output when present on disk (supports LOCAL_RENDER=true)
  if (await localFileExists(key)) {
    try {
      const localPath = keyToLocalPath(key);
      return await streamLocalVideo(localPath, jobId, rangeHeader, asDownload);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Failed to stream local video";
      return NextResponse.json({ error: msg }, { status: 500 });
    }
  }

  if (!isR2Configured()) {
    return NextResponse.json(
      { error: "Rendered video not found locally and Cloudflare R2 is not configured" },
      { status: 404 }
    );
  }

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
