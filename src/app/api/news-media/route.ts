import { NextResponse } from "next/server";
import { XMLParser } from "fast-xml-parser";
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

export interface RealMediaCandidate {
  id: string;
  kind: "photo" | "video";
  title: string;
  mediaUrl: string;
  thumbUrl: string;
  credit: string;
  sourceName: string;
  license: string;
  width?: number;
  height?: number;
  durationSec?: number;
}

const USER_AGENT = "IndiaReelFactoryStudio/1.0 (https://commons.wikimedia.org)";
const MAX_PHOTO_BYTES = 18 * 1024 * 1024;
const MAX_VIDEO_BYTES = 55 * 1024 * 1024;

function stripHtml(raw: string): string {
  return String(raw || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function isPrivateOrBlockedHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    !h ||
    h === "localhost" ||
    h.endsWith(".local") ||
    h.endsWith(".internal") ||
    h.endsWith(".localhost") ||
    h === "0.0.0.0" ||
    h === "::1"
  ) {
    return true;
  }
  // IPv4 private/loopback/link-local/CGNAT ranges
  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h);
  if (ipv4) {
    const a = Number(ipv4[1]);
    const b = Number(ipv4[2]);
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
  }
  // IPv6 unique local / link-local
  if (/^(fc|fd|fe8|fe9|fea|feb)/i.test(h)) return true;
  return false;
}

function assertSafePublicHttpsUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error("Invalid media URL.");
  }
  if (parsed.protocol !== "https:") {
    throw new Error("Only HTTPS public media URLs are permitted.");
  }
  if (isPrivateOrBlockedHost(parsed.hostname)) {
    throw new Error("Blocked private or internal host.");
  }
  return parsed;
}

async function searchWikimediaPhotos(query: string): Promise<RealMediaCandidate[]> {
  const url = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(
    `${query} filetype:bitmap`
  )}&gsrlimit=10&prop=imageinfo&iiprop=url|extmetadata|size|mime&iiurlwidth=1280&format=json&origin=*`;

  try {
    const res = await fetch(url, {
      headers: { "User-Agent": USER_AGENT },
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });
    if (!res.ok) return [];
    const data = await res.json();
    const pages = Object.values(
      (data?.query?.pages || {}) as Record<string, Record<string, unknown>>
    );

    const results: RealMediaCandidate[] = [];
    for (const page of pages) {
      const infoArr = page.imageinfo as Array<Record<string, unknown>> | undefined;
      const info = infoArr?.[0];
      if (!info) continue;
      const mime = String(info.mime || "").toLowerCase();
      if (!mime.startsWith("image/") || mime.includes("svg") || mime.includes("tiff")) {
        continue;
      }
      const width = Number(info.width || 0);
      const height = Number(info.height || 0);
      if (width < 400 || height < 300) continue;

      const mediaUrl = String(info.thumburl || info.url || "");
      const thumbUrl = String(info.thumburl || info.url || "");
      if (!mediaUrl.startsWith("https://")) continue;

      const meta = (info.extmetadata || {}) as Record<
        string,
        { value?: string } | undefined
      >;
      const artist = stripHtml(meta.Artist?.value || "").slice(0, 48);
      const license = stripHtml(meta.LicenseShortName?.value || "CC / Public").slice(
        0,
        32
      );
      const title = String(page.title || "")
        .replace(/^File:/i, "")
        .replace(/\.[^.]+$/, "")
        .replace(/_/g, " ");

      const credit = artist
        ? `Photo: ${artist} / Wikimedia Commons (${license})`
        : `Photo: Wikimedia Commons (${license})`;

      results.push({
        id: `wm_img_${String(page.pageid || results.length)}`,
        kind: "photo",
        title: title.slice(0, 90),
        mediaUrl,
        thumbUrl,
        credit: credit.slice(0, 120),
        sourceName: "Wikimedia Commons",
        license,
        width,
        height,
      });
    }
    return results;
  } catch {
    return [];
  }
}

async function searchWikipediaLeadPhotos(query: string): Promise<RealMediaCandidate[]> {
  const url = `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
    query
  )}&gsrlimit=6&prop=pageimages|info&piprop=original|thumbnail&pithumbsize=1080&format=json&origin=*`;

  try {
    const res = await fetch(url, {
      headers: { "User-Agent": USER_AGENT },
      signal: AbortSignal.timeout(7000),
      cache: "no-store",
    });
    if (!res.ok) return [];
    const data = await res.json();
    const pages = Object.values(
      (data?.query?.pages || {}) as Record<string, Record<string, unknown>>
    );

    const results: RealMediaCandidate[] = [];
    for (const page of pages) {
      const thumb = page.thumbnail as
        | { source?: string; width?: number; height?: number }
        | undefined;
      const orig = page.original as
        | { source?: string; width?: number; height?: number }
        | undefined;
      const imgUrl = thumb?.source || orig?.source || "";
      if (!imgUrl.startsWith("https://") || imgUrl.endsWith(".svg")) continue;

      const title = String(page.title || query);
      results.push({
        id: `wp_img_${String(page.pageid || results.length)}`,
        kind: "photo",
        title,
        mediaUrl: imgUrl,
        thumbUrl: imgUrl,
        credit: `Photo: ${title} / Wikimedia Commons`,
        sourceName: "Wikipedia Editorial",
        license: "Wikimedia Commons",
        width: thumb?.width || orig?.width,
        height: thumb?.height || orig?.height,
      });
    }
    return results;
  } catch {
    return [];
  }
}

async function searchGoogleTrendsNewsThumbs(query: string): Promise<RealMediaCandidate[]> {
  // Check live Google Trends India RSS for matching topic pictures with publisher credits
  try {
    const res = await fetch("https://trends.google.com/trending/rss?geo=IN", {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
      },
      signal: AbortSignal.timeout(6000),
      cache: "no-store",
    });
    if (!res.ok) return [];
    const xml = await res.text();
    const parser = new XMLParser({ ignoreAttributes: false, parseTagValue: false });
    const parsed = parser.parse(xml);
    const rawItems = parsed?.rss?.channel?.item;
    const list = Array.isArray(rawItems) ? rawItems : rawItems ? [rawItems] : [];
    const terms = query
      .toLowerCase()
      .split(/\s+/)
      .filter((t) => t.length >= 3);

    const results: RealMediaCandidate[] = [];
    for (const item of list) {
      const kw = String(item.title || "");
      const pic = String(item["ht:picture"] || "").trim();
      const picSource = stripHtml(String(item["ht:picture_source"] || "Google News"));
      const rawNews = item["ht:news_item"];
      const firstNews = Array.isArray(rawNews) ? rawNews[0] : rawNews;
      const newsTitle = stripHtml(String(firstNews?.["ht:news_item_title"] || kw));
      const hay = `${kw} ${newsTitle}`.toLowerCase();

      if (
        pic.startsWith("https://") &&
        terms.some((t) => hay.includes(t))
      ) {
        results.push({
          id: `gt_pic_${results.length}_${kw.slice(0, 10).replace(/\W+/g, "")}`,
          kind: "photo",
          title: newsTitle.slice(0, 90),
          mediaUrl: pic,
          thumbUrl: pic,
          credit: `Photo: ${picSource}`,
          sourceName: picSource,
          license: "Editorial News Credit",
        });
      }
    }
    return results.slice(0, 4);
  } catch {
    return [];
  }
}

async function searchWikimediaVideos(query: string): Promise<RealMediaCandidate[]> {
  const url = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(
    `${query} filetype:video`
  )}&gsrlimit=8&prop=imageinfo&iiprop=url|extmetadata|size|mime|duration&iiurlwidth=720&format=json&origin=*`;

  try {
    const res = await fetch(url, {
      headers: { "User-Agent": USER_AGENT },
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });
    if (!res.ok) return [];
    const data = await res.json();
    const pages = Object.values(
      (data?.query?.pages || {}) as Record<string, Record<string, unknown>>
    );

    const results: RealMediaCandidate[] = [];
    for (const page of pages) {
      const infoArr = page.imageinfo as Array<Record<string, unknown>> | undefined;
      const info = infoArr?.[0];
      if (!info) continue;
      const mime = String(info.mime || "").toLowerCase();
      if (!mime.startsWith("video/")) continue;

      const mediaUrl = String(info.url || "");
      const thumbUrl = String(info.thumburl || "");
      if (!mediaUrl.startsWith("https://")) continue;

      const meta = (info.extmetadata || {}) as Record<
        string,
        { value?: string } | undefined
      >;
      const artist = stripHtml(meta.Artist?.value || "").slice(0, 42);
      const license = stripHtml(meta.LicenseShortName?.value || "CC").slice(0, 28);
      const title = String(page.title || "")
        .replace(/^File:/i, "")
        .replace(/\.[^.]+$/, "")
        .replace(/_/g, " ");

      results.push({
        id: `wm_vid_${String(page.pageid || results.length)}`,
        kind: "video",
        title: title.slice(0, 90),
        mediaUrl,
        thumbUrl,
        credit: artist
          ? `Footage: ${artist} / Wikimedia Commons (${license})`
          : `Footage: Wikimedia Commons (${license})`,
        sourceName: "Wikimedia Commons Video",
        license,
        width: Number(info.width || 0) || undefined,
        height: Number(info.height || 0) || undefined,
        durationSec: Number(info.duration || 0) || undefined,
      });
    }
    return results;
  } catch {
    return [];
  }
}

async function searchPexelsVideos(query: string): Promise<RealMediaCandidate[]> {
  const key = process.env.PEXELS_API_KEY?.trim();
  if (!key) return [];
  try {
    const res = await fetch(
      `https://api.pexels.com/videos/search?query=${encodeURIComponent(
        query
      )}&orientation=portrait&per_page=6`,
      {
        headers: { Authorization: key },
        signal: AbortSignal.timeout(7000),
        cache: "no-store",
      }
    );
    if (!res.ok) return [];
    const data = await res.json();
    const videos = Array.isArray(data?.videos) ? data.videos : [];
    const results: RealMediaCandidate[] = [];

    for (const v of videos) {
      const files = Array.isArray(v.video_files) ? v.video_files : [];
      const best =
        files.find(
          (f: { file_type?: string; height?: number }) =>
            f.file_type === "video/mp4" &&
            Number(f.height || 0) >= 720 &&
            Number(f.height || 0) <= 1920
        ) || files.find((f: { file_type?: string }) => f.file_type === "video/mp4");
      if (!best?.link || !String(best.link).startsWith("https://")) continue;

      const author = String(v.user?.name || "Pexels Creator");
      results.push({
        id: `pexels_vid_${v.id}`,
        kind: "video",
        title: `${query} (${v.duration || 0}s HD clip)`,
        mediaUrl: String(best.link),
        thumbUrl: String(v.image || ""),
        credit: `Footage: ${author} / Pexels`,
        sourceName: "Pexels Stock Video",
        license: "Pexels Free License",
        width: Number(best.width || 0) || undefined,
        height: Number(best.height || 0) || undefined,
        durationSec: Number(v.duration || 0) || undefined,
      });
    }
    return results;
  } catch {
    return [];
  }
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
  const query = (searchParams.get("q") || "").trim();
  const kind = searchParams.get("kind") === "video" ? "video" : "photo";

  if (!query || query.length < 2) {
    return NextResponse.json(
      { error: "Provide a search query (q) of at least 2 characters." },
      { status: 400 }
    );
  }

  if (kind === "video") {
    const [pexels, wikimedia] = await Promise.all([
      searchPexelsVideos(query),
      searchWikimediaVideos(query),
    ]);
    const items = [...pexels, ...wikimedia].slice(0, 12);
    return NextResponse.json(
      {
        query,
        kind,
        pexelsConfigured: Boolean(process.env.PEXELS_API_KEY?.trim()),
        items,
      },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  }

  const [trendsThumbs, wikiLead, wikimedia] = await Promise.all([
    searchGoogleTrendsNewsThumbs(query),
    searchWikipediaLeadPhotos(query),
    searchWikimediaPhotos(query),
  ]);

  // Deduplicate by URL
  const seen = new Set<string>();
  const items: RealMediaCandidate[] = [];
  for (const item of [...trendsThumbs, ...wikiLead, ...wikimedia]) {
    if (seen.has(item.mediaUrl)) continue;
    seen.add(item.mediaUrl);
    items.push(item);
  }

  return NextResponse.json(
    {
      query,
      kind,
      items: items.slice(0, 14),
    },
    { headers: { "Cache-Control": "private, no-store" } }
  );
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
    const body = (await req.json()) as {
      jobId: string;
      sceneId: string;
      mediaUrl: string;
      kind: "photo" | "video";
      credit?: string;
    };

    const safeJobId = assertSafeJobId(body.jobId);
    const safeSceneId = sanitizeFilename(body.sceneId || "scene_1", "scene_1");
    const kind = body.kind === "video" ? "video" : "photo";
    const safeUrl = assertSafePublicHttpsUrl(body.mediaUrl);

    const upstream = await fetch(safeUrl.toString(), {
      headers: { "User-Agent": USER_AGENT },
      redirect: "follow",
      signal: AbortSignal.timeout(15000),
    });

    if (!upstream.ok) {
      throw new Error(`Upstream media host returned HTTP ${upstream.status}`);
    }

    // Re-check final redirected URL against SSRF rules
    if (upstream.url) {
      assertSafePublicHttpsUrl(upstream.url);
    }

    const contentType = (
      upstream.headers.get("content-type") || ""
    ).toLowerCase().split(";")[0].trim();

    const expectedPrefix = kind === "video" ? "video/" : "image/";
    if (!contentType.startsWith(expectedPrefix)) {
      throw new Error(
        `URL did not return a valid ${kind} file (received ${contentType || "unknown"}).`
      );
    }

    const maxBytes = kind === "video" ? MAX_VIDEO_BYTES : MAX_PHOTO_BYTES;
    const contentLen = Number(upstream.headers.get("content-length") || 0);
    if (contentLen > maxBytes) {
      throw new Error(
        `Remote ${kind} exceeds maximum allowed size (${Math.round(
          maxBytes / 1_000_000
        )} MB).`
      );
    }

    const arrayBuf = await upstream.arrayBuffer();
    const buffer = Buffer.from(arrayBuf);
    if (buffer.length === 0 || buffer.length > maxBytes) {
      throw new Error(`Invalid or oversized remote ${kind} payload.`);
    }

    const ext =
      kind === "video"
        ? contentType.includes("webm")
          ? "webm"
          : contentType.includes("quicktime")
          ? "mov"
          : "mp4"
        : contentType.includes("png")
        ? "png"
        : contentType.includes("webp")
        ? "webp"
        : "jpg";

    const key =
      kind === "video"
        ? `jobs/${safeJobId}/flow_${safeSceneId}_real.${ext}`
        : `jobs/${safeJobId}/imagen_${safeSceneId}_real.${ext}`;

    const r2Configured = isR2Configured();
    const localRender = isLocalRenderEnabled();

    if (r2Configured) {
      await assertR2WriteAllowed(buffer.length);
      await putBufferToR2(key, buffer, contentType);
    }

    if (localRender || !r2Configured) {
      await writeLocalBuffer(key, buffer);
    }

    return NextResponse.json({
      ok: true,
      key,
      kind,
      credit: String(body.credit || "").slice(0, 140),
      sourceUrl: safeUrl.toString(),
      previewUrl: `/api/asset?key=${encodeURIComponent(key)}`,
      size: buffer.length,
    });
  } catch (err) {
    if (err instanceof R2GuardrailError) {
      return NextResponse.json(
        { error: err.message, guardrailBlocked: true, r2Usage: err.usage },
        { status: 507 }
      );
    }
    const msg =
      err instanceof Error ? err.message : "Failed to stage real news media";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
