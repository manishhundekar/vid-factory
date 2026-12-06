import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { keyToLocalPath, localFileExists } from "@/lib/localRender";
import { getR2Client, isR2Configured } from "@/lib/r2";

export const dynamic = "force-dynamic";

const ALLOWED_KEY_REGEX =
  /^(jobs\/[a-zA-Z0-9_-]{3,80}\/[a-zA-Z0-9._-]{1,160}|characters\/[a-zA-Z0-9._-]{1,160})$/;

function guessContentType(key: string): string {
  const ext = path.extname(key).toLowerCase();
  if (ext === ".png") return "image/png";
  if (ext === ".jpg" || ext === ".jpeg") return "image/jpeg";
  if (ext === ".webp") return "image/webp";
  if (ext === ".gif") return "image/gif";
  if (ext === ".mp4" || ext === ".m4v") return "video/mp4";
  if (ext === ".webm") return "video/webm";
  if (ext === ".mov") return "video/quicktime";
  if (ext === ".mp3") return "audio/mpeg";
  if (ext === ".wav") return "audio/wav";
  if (ext === ".ogg") return "audio/ogg";
  return "application/octet-stream";
}

export async function GET(req: Request) {
  const authed = await isAdminAuthenticated();
  if (!authed) {
    return NextResponse.json(
      { error: "Authentication required" },
      { status: 401 }
    );
  }

  const { searchParams } = new URL(req.url);
  const key = (searchParams.get("key") || "").trim();

  if (!ALLOWED_KEY_REGEX.test(key) || key.includes("..")) {
    return NextResponse.json({ error: "Invalid asset key" }, { status: 400 });
  }

  const rangeHeader = req.headers.get("range") || undefined;
  const fallbackMime = guessContentType(key);

  // Check local disk first
  if (await localFileExists(key)) {
    try {
      const filePath = keyToLocalPath(key);
      const stat = await fsp.stat(filePath);
      const fileSize = stat.size;
      const headers = new Headers();
      headers.set("Content-Type", fallbackMime);
      headers.set("Accept-Ranges", "bytes");
      headers.set("Cache-Control", "private, max-age=300");
      headers.set("X-Content-Type-Options", "nosniff");

      if (rangeHeader) {
        const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
        if (!match) return new Response(null, { status: 416 });
        const start = match[1] ? parseInt(match[1], 10) : 0;
        const end = match[2]
          ? Math.min(parseInt(match[2], 10), fileSize - 1)
          : fileSize - 1;
        if (start > end || start >= fileSize) {
          return new Response(null, {
            status: 416,
            headers: { "Content-Range": `bytes */${fileSize}` },
          });
        }
        headers.set("Content-Range", `bytes ${start}-${end}/${fileSize}`);
        headers.set("Content-Length", String(end - start + 1));
        const stream = fs.createReadStream(filePath, { start, end });
        return new Response(Readable.toWeb(stream) as ReadableStream, {
          status: 206,
          headers,
        });
      }

      headers.set("Content-Length", String(fileSize));
      const stream = fs.createReadStream(filePath);
      return new Response(Readable.toWeb(stream) as ReadableStream, {
        status: 200,
        headers,
      });
    } catch {
      return NextResponse.json(
        { error: "Failed to read local asset" },
        { status: 500 }
      );
    }
  }

  if (!isR2Configured()) {
    return NextResponse.json({ error: "Asset not found" }, { status: 404 });
  }

  try {
    const client = getR2Client();
    const res = await client.send(
      new GetObjectCommand({
        Bucket: process.env.R2_BUCKET!,
        Key: key,
        Range: rangeHeader,
      })
    );
    if (!res.Body) {
      return NextResponse.json({ error: "Asset not found" }, { status: 404 });
    }
    const headers = new Headers();
    headers.set("Content-Type", res.ContentType || fallbackMime);
    headers.set("Accept-Ranges", "bytes");
    headers.set("Cache-Control", "private, max-age=300");
    headers.set("X-Content-Type-Options", "nosniff");
    if (typeof res.ContentLength === "number") {
      headers.set("Content-Length", String(res.ContentLength));
    }
    if (res.ContentRange) {
      headers.set("Content-Range", res.ContentRange);
    }
    return new Response(res.Body.transformToWebStream(), {
      status: res.ContentRange ? 206 : 200,
      headers,
    });
  } catch {
    return NextResponse.json({ error: "Asset not found" }, { status: 404 });
  }
}
