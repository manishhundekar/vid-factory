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

/**
 * Splits Indian compound landmark names & camelCase strings so queries like
 * "Vidhanasoudha", "TajMahal", "IndiaGate", "RedFort", "Lalbagh" resolve cleanly.
 */
function splitCompoundQuery(raw: string): string {
  let q = raw.trim().replace(/[_-]+/g, " ");
  // Insert space on camelCase boundaries
  q = q.replace(/([a-z])([A-Z])/g, "$1 $2");

  const suffixes = [
    "soudha",
    "bhavan",
    "bhawan",
    "mandir",
    "mahal",
    "nagar",
    "puram",
    "fort",
    "gate",
    "metro",
    "station",
    "palace",
    "temple",
    "stadium",
    "airport",
    "bridge",
    "expressway",
    "highway",
    "lake",
    "dam",
    "falls",
    "market",
    "bazaar",
    "chowk",
    "marg",
    "road",
    "park",
    "garden",
    "museum",
    "university",
    "institute",
    "parliament",
    "court",
    "tower",
    "minar",
    "masjid",
    "ghat",
    "dham",
    "yatra",
  ];

  const words = q.split(/\s+/).map((w) => {
    const low = w.toLowerCase();
    for (const suf of suffixes) {
      if (low.length > suf.length + 2 && low.endsWith(suf)) {
        const prefix = w.slice(0, w.length - suf.length);
        const tail = w.slice(w.length - suf.length);
        return `${prefix} ${tail}`;
      }
    }
    return w;
  });

  return words.join(" ").replace(/\s+/g, " ").trim();
}

/**
 * Uses Wikipedia's fuzzy search & suggestion engine to canonicalize typos or
 * fused compound words (e.g. "Vidhanasoudha" -> "Vidhana Soudha").
 */
async function resolveCanonicalQuery(rawQuery: string): Promise<string> {
  const split = splitCompoundQuery(rawQuery);
  const candidatesToTry = split.toLowerCase() !== rawQuery.toLowerCase() ? [split, rawQuery] : [rawQuery];

  for (const term of candidatesToTry) {
    try {
      const searchUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
        term
      )}&srlimit=3&srinfo=suggestion&format=json&origin=*`;
      const res = await fetch(searchUrl, {
        headers: { "User-Agent": USER_AGENT },
        signal: AbortSignal.timeout(4500),
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        const suggestion = String(data?.query?.searchinfo?.suggestion || "").trim();
        const hits = Array.isArray(data?.query?.search) ? data.query.search : [];
        if (hits.length > 0) {
          const topTitle = String(hits[0]?.title || "").trim();
          const normRaw = rawQuery.toLowerCase().replace(/[^a-z0-9]/g, "");
          const normTop = topTitle.toLowerCase().replace(/[^a-z0-9]/g, "");
          // If the top Wikipedia title is a close spelling/spacing match, adopt it
          if (
            topTitle &&
            (normTop === normRaw ||
              normTop.includes(normRaw) ||
              normRaw.includes(normTop) ||
              split.toLowerCase() !== rawQuery.toLowerCase())
          ) {
            return topTitle;
          }
          return term;
        }
        if (suggestion) {
          return suggestion;
        }
      }
    } catch {
      // ignore and fall through
    }
  }

  return split;
}

async function searchWikimediaPhotos(query: string): Promise<RealMediaCandidate[]> {
  const url = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(
    `${query} filetype:bitmap`
  )}&gsrlimit=12&prop=imageinfo&iiprop=url|extmetadata|size|mime&iiurlwidth=1280&format=json&origin=*`;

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
      if (width < 400 || height < 280) continue;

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

async function searchWikipediaArticlePhotos(query: string): Promise<RealMediaCandidate[]> {
  try {
    // 1. Lead pageimages + embedded image filenames from top Wikipedia articles
    const url = `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
      query
    )}&gsrlimit=6&prop=pageimages|images&piprop=original|thumbnail&pithumbsize=1080&imlimit=10&format=json&origin=*`;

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
    const embeddedFileTitles: string[] = [];

    for (const page of pages) {
      const thumb = page.thumbnail as
        | { source?: string; width?: number; height?: number }
        | undefined;
      const orig = page.original as
        | { source?: string; width?: number; height?: number }
        | undefined;
      const imgUrl = thumb?.source || orig?.source || "";
      if (imgUrl.startsWith("https://") && !imgUrl.toLowerCase().endsWith(".svg")) {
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

      const imgs = Array.isArray(page.images)
        ? (page.images as Array<{ title?: string }>)
        : [];
      for (const im of imgs) {
        const ft = String(im.title || "");
        if (
          ft &&
          /\.(jpg|jpeg|png|webp)$/i.test(ft) &&
          !/icon|logo|flag|map|seal|emblem|commons-logo|symbol|stub/i.test(ft) &&
          embeddedFileTitles.length < 10
        ) {
          embeddedFileTitles.push(ft);
        }
      }
    }

    // 2. Resolve top embedded article photos via imageinfo
    if (embeddedFileTitles.length > 0) {
      const infoUrl = `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(
        embeddedFileTitles.slice(0, 8).join("|")
      )}&prop=imageinfo&iiprop=url|size|mime|extmetadata&iiurlwidth=1200&format=json&origin=*`;
      const infoRes = await fetch(infoUrl, {
        headers: { "User-Agent": USER_AGENT },
        signal: AbortSignal.timeout(6000),
        cache: "no-store",
      });
      if (infoRes.ok) {
        const infoData = await infoRes.json();
        const filePages = Object.values(
          (infoData?.query?.pages || {}) as Record<string, Record<string, unknown>>
        );
        for (const fp of filePages) {
          const info = (fp.imageinfo as Array<Record<string, unknown>> | undefined)?.[0];
          if (!info) continue;
          const width = Number(info.width || 0);
          const height = Number(info.height || 0);
          if (width < 450 || height < 300) continue;
          const mediaUrl = String(info.thumburl || info.url || "");
          if (!mediaUrl.startsWith("https://")) continue;
          const title = String(fp.title || "")
            .replace(/^File:/i, "")
            .replace(/\.[^.]+$/, "")
            .replace(/_/g, " ");
          results.push({
            id: `wp_emb_${String(fp.pageid || results.length)}`,
            kind: "photo",
            title: title.slice(0, 90),
            mediaUrl,
            thumbUrl: mediaUrl,
            credit: `Photo: ${title.slice(0, 48)} / Wikimedia`,
            sourceName: "Wikipedia Editorial",
            license: "Wikimedia Commons",
            width,
            height,
          });
        }
      }
    }

    return results;
  } catch {
    return [];
  }
}

async function searchOpenversePhotos(query: string): Promise<RealMediaCandidate[]> {
  try {
    const url = `https://api.openverse.org/v1/images/?q=${encodeURIComponent(
      query
    )}&page_size=10&mature=false`;
    const res = await fetch(url, {
      headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
      signal: AbortSignal.timeout(6500),
      cache: "no-store",
    });
    if (!res.ok) return [];
    const data = await res.json();
    const list = Array.isArray(data?.results) ? data.results : [];
    const results: RealMediaCandidate[] = [];

    for (const item of list) {
      const mediaUrl = String(item.url || "");
      const thumbUrl = String(item.thumbnail || item.url || "");
      if (!mediaUrl.startsWith("https://")) continue;
      if (/\.(svg|gif|tif|tiff)$/i.test(mediaUrl)) continue;
      const width = Number(item.width || 0);
      const height = Number(item.height || 0);
      if (width > 0 && width < 400) continue;

      const creator = String(item.creator || "Creator").slice(0, 40);
      const provider = String(item.source || "Openverse");
      const license = String(item.license || "CC").toUpperCase();
      results.push({
        id: `ov_img_${String(item.id || results.length)}`,
        kind: "photo",
        title: String(item.title || query).slice(0, 90),
        mediaUrl,
        thumbUrl: thumbUrl.startsWith("https://") ? thumbUrl : mediaUrl,
        credit: `Photo: ${creator} / ${provider} (${license})`.slice(0, 120),
        sourceName: `Openverse (${provider})`,
        license,
        width: width || undefined,
        height: height || undefined,
      });
    }
    return results;
  } catch {
    return [];
  }
}

async function searchPexelsPhotos(query: string): Promise<RealMediaCandidate[]> {
  const key = process.env.PEXELS_API_KEY?.trim();
  if (!key) return [];
  try {
    const res = await fetch(
      `https://api.pexels.com/v1/search?query=${encodeURIComponent(
        query
      )}&per_page=8`,
      {
        headers: { Authorization: key },
        signal: AbortSignal.timeout(6500),
        cache: "no-store",
      }
    );
    if (!res.ok) return [];
    const data = await res.json();
    const photos = Array.isArray(data?.photos) ? data.photos : [];
    const results: RealMediaCandidate[] = [];

    for (const p of photos) {
      const mediaUrl = String(p.src?.large2x || p.src?.large || "");
      const thumbUrl = String(p.src?.medium || mediaUrl);
      if (!mediaUrl.startsWith("https://")) continue;
      const photographer = String(p.photographer || "Pexels Photographer");
      results.push({
        id: `pexels_img_${p.id}`,
        kind: "photo",
        title: String(p.alt || query).slice(0, 90),
        mediaUrl,
        thumbUrl,
        credit: `Photo: ${photographer} / Pexels`,
        sourceName: "Pexels",
        license: "Pexels Free License",
        width: Number(p.width || 0) || undefined,
        height: Number(p.height || 0) || undefined,
      });
    }
    return results;
  } catch {
    return [];
  }
}

async function searchPixabayPhotos(query: string): Promise<RealMediaCandidate[]> {
  const key = process.env.PIXABAY_API_KEY?.trim();
  if (!key) return [];
  try {
    const res = await fetch(
      `https://pixabay.com/api/?key=${encodeURIComponent(key)}&q=${encodeURIComponent(
        query
      )}&image_type=photo&per_page=8&safesearch=true`,
      {
        signal: AbortSignal.timeout(6500),
        cache: "no-store",
      }
    );
    if (!res.ok) return [];
    const data = await res.json();
    const hits = Array.isArray(data?.hits) ? data.hits : [];
    const results: RealMediaCandidate[] = [];

    for (const h of hits) {
      const mediaUrl = String(h.largeImageURL || "");
      const thumbUrl = String(h.webformatURL || mediaUrl);
      if (!mediaUrl.startsWith("https://")) continue;
      const user = String(h.user || "Pixabay Creator");
      results.push({
        id: `px_img_${h.id}`,
        kind: "photo",
        title: String(h.tags || query).slice(0, 90),
        mediaUrl,
        thumbUrl,
        credit: `Photo: ${user} / Pixabay`,
        sourceName: "Pixabay",
        license: "Pixabay Free License",
        width: Number(h.imageWidth || 0) || undefined,
        height: Number(h.imageHeight || 0) || undefined,
      });
    }
    return results;
  } catch {
    return [];
  }
}

async function searchGoogleTrendsNewsThumbs(query: string): Promise<RealMediaCandidate[]> {
  try {
    const res = await fetch("https://trends.google.com/trending/rss?geo=IN", {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
      },
      signal: AbortSignal.timeout(5500),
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

      if (pic.startsWith("https://") && terms.some((t) => hay.includes(t))) {
        results.push({
          id: `gt_pic_${results.length}_${kw.slice(0, 10).replace(/\W+/g, "")}`,
          kind: "photo",
          title: newsTitle.slice(0, 90),
          mediaUrl: pic,
          thumbUrl: pic,
          credit: `Photo: ${picSource}`,
          sourceName: `News (${picSource})`,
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
  const run = async (q: string): Promise<RealMediaCandidate[]> => {
    const url = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(
      `${q} filetype:video`
    )}&gsrlimit=8&prop=imageinfo&iiprop=url|extmetadata|size|mime|duration&iiurlwidth=720&format=json&origin=*`;

    try {
      const res = await fetch(url, {
        headers: { "User-Agent": USER_AGENT },
        signal: AbortSignal.timeout(7500),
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
          sourceName: "Wikimedia Video",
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
  };

  const primary = await run(query);
  if (primary.length > 0) return primary;
  const words = query.split(/\s+/).filter((w) => w.length >= 3);
  if (words.length > 2) {
    return run(words.slice(0, 2).join(" "));
  }
  return [];
}

async function searchInternetArchiveVideos(query: string): Promise<RealMediaCandidate[]> {
  try {
    const searchUrl = `https://archive.org/advancedsearch.php?q=${encodeURIComponent(
      `(${query}) AND mediatype:(movies)`
    )}&fl[]=identifier&fl[]=title&fl[]=creator&sort[]=downloads+desc&rows=5&page=1&output=json`;

    const res = await fetch(searchUrl, {
      headers: { "User-Agent": USER_AGENT },
      signal: AbortSignal.timeout(7000),
      cache: "no-store",
    });
    if (!res.ok) return [];
    const data = await res.json();
    const docs = Array.isArray(data?.response?.docs) ? data.response.docs : [];
    const results: RealMediaCandidate[] = [];

    const metaPromises = docs.slice(0, 4).map(
      async (doc: { identifier?: string; title?: string; creator?: string }) => {
        const id = String(doc.identifier || "").trim();
        if (!id) return null;
        try {
          const mRes = await fetch(`https://archive.org/metadata/${encodeURIComponent(id)}/files`, {
            headers: { "User-Agent": USER_AGENT },
            signal: AbortSignal.timeout(5000),
            cache: "no-store",
          });
          if (!mRes.ok) return null;
          const mData = await mRes.json();
          const files = Array.isArray(mData?.result) ? mData.result : [];
          // Pick a reasonably sized MP4 under 45 MB so staging is fast and reliable
          const mp4 = files.find(
            (f: { name?: string; size?: string | number; format?: string }) => {
              const name = String(f.name || "").toLowerCase();
              const size = Number(f.size || 0);
              return (
                name.endsWith(".mp4") &&
                !name.includes(".ia.") &&
                size > 100_000 &&
                size < 45 * 1024 * 1024
              );
            }
          );
          if (!mp4?.name) return null;
          const creator = Array.isArray(doc.creator)
            ? String(doc.creator[0] || "Internet Archive")
            : String(doc.creator || "Internet Archive");
          const title = String(doc.title || id).slice(0, 90);
          return {
            id: `ia_vid_${id}`,
            kind: "video" as const,
            title,
            mediaUrl: `https://archive.org/download/${encodeURIComponent(
              id
            )}/${encodeURIComponent(String(mp4.name))}`,
            thumbUrl: `https://archive.org/services/img/${encodeURIComponent(id)}`,
            credit: `Footage: ${creator.slice(0, 38)} / Internet Archive`,
            sourceName: "Internet Archive",
            license: "Public / Archive",
            durationSec: Number(mp4.length || 0) || undefined,
          };
        } catch {
          return null;
        }
      }
    );

    const resolved = await Promise.all(metaPromises);
    for (const item of resolved) {
      if (item) results.push(item);
    }
    return results;
  } catch {
    return [];
  }
}

async function searchPexelsVideos(query: string): Promise<RealMediaCandidate[]> {
  const key = process.env.PEXELS_API_KEY?.trim();
  if (!key) return [];
  const run = async (orientation?: "portrait"): Promise<RealMediaCandidate[]> => {
    try {
      const orientParam = orientation ? `&orientation=${orientation}` : "";
      const res = await fetch(
        `https://api.pexels.com/videos/search?query=${encodeURIComponent(
          query
        )}${orientParam}&per_page=8`,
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
          sourceName: "Pexels Video",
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
  };

  const portrait = await run("portrait");
  if (portrait.length >= 3) return portrait;
  const anyOrient = await run();
  return [...portrait, ...anyOrient];
}

async function searchPixabayVideos(query: string): Promise<RealMediaCandidate[]> {
  const key = process.env.PIXABAY_API_KEY?.trim();
  if (!key) return [];
  try {
    const res = await fetch(
      `https://pixabay.com/api/videos/?key=${encodeURIComponent(
        key
      )}&q=${encodeURIComponent(query)}&per_page=8&safesearch=true`,
      {
        signal: AbortSignal.timeout(7000),
        cache: "no-store",
      }
    );
    if (!res.ok) return [];
    const data = await res.json();
    const hits = Array.isArray(data?.hits) ? data.hits : [];
    const results: RealMediaCandidate[] = [];

    for (const h of hits) {
      const vid = h.videos?.medium || h.videos?.large || h.videos?.small;
      const mediaUrl = String(vid?.url || "");
      const thumbUrl = String(vid?.thumbnail || "");
      if (!mediaUrl.startsWith("https://")) continue;
      const user = String(h.user || "Pixabay Creator");
      results.push({
        id: `px_vid_${h.id}`,
        kind: "video",
        title: String(h.tags || query).slice(0, 90),
        mediaUrl,
        thumbUrl,
        credit: `Footage: ${user} / Pixabay`,
        sourceName: "Pixabay Video",
        license: "Pixabay Free License",
        width: Number(vid?.width || 0) || undefined,
        height: Number(vid?.height || 0) || undefined,
        durationSec: Number(h.duration || 0) || undefined,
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
  const rawQuery = (searchParams.get("q") || "").trim();
  const kind = searchParams.get("kind") === "video" ? "video" : "photo";

  if (!rawQuery || rawQuery.length < 2) {
    return NextResponse.json(
      { error: "Provide a search query (q) of at least 2 characters." },
      { status: 400 }
    );
  }

  // Fuzzy + Indian compound-word resolution (e.g. "Vidhanasoudha" -> "Vidhana Soudha")
  const resolvedQuery = await resolveCanonicalQuery(rawQuery);
  const pexelsConfigured = Boolean(process.env.PEXELS_API_KEY?.trim());
  const pixabayConfigured = Boolean(process.env.PIXABAY_API_KEY?.trim());

  if (kind === "video") {
    const [pexels, pixabay, wikimedia, archive] = await Promise.all([
      searchPexelsVideos(resolvedQuery),
      searchPixabayVideos(resolvedQuery),
      searchWikimediaVideos(resolvedQuery),
      searchInternetArchiveVideos(resolvedQuery),
    ]);

    const seen = new Set<string>();
    const items: RealMediaCandidate[] = [];
    for (const item of [...pexels, ...pixabay, ...wikimedia, ...archive]) {
      if (seen.has(item.mediaUrl)) continue;
      seen.add(item.mediaUrl);
      items.push(item);
    }

    return NextResponse.json(
      {
        query: rawQuery,
        resolvedQuery,
        kind,
        pexelsConfigured,
        pixabayConfigured,
        sourcesChecked: [
          ...(pexelsConfigured ? ["Pexels"] : []),
          ...(pixabayConfigured ? ["Pixabay"] : []),
          "Wikimedia Commons",
          "Internet Archive",
        ],
        items: items.slice(0, 18),
      },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  }

  const [trendsThumbs, wikiArticle, wikimedia, openverse, pexels, pixabay] =
    await Promise.all([
      searchGoogleTrendsNewsThumbs(resolvedQuery),
      searchWikipediaArticlePhotos(resolvedQuery),
      searchWikimediaPhotos(resolvedQuery),
      searchOpenversePhotos(resolvedQuery),
      searchPexelsPhotos(resolvedQuery),
      searchPixabayPhotos(resolvedQuery),
    ]);

  const seen = new Set<string>();
  const items: RealMediaCandidate[] = [];
  for (const item of [
    ...trendsThumbs,
    ...wikiArticle,
    ...wikimedia,
    ...openverse,
    ...pexels,
    ...pixabay,
  ]) {
    if (seen.has(item.mediaUrl)) continue;
    seen.add(item.mediaUrl);
    items.push(item);
  }

  return NextResponse.json(
    {
      query: rawQuery,
      resolvedQuery,
      kind,
      pexelsConfigured,
      pixabayConfigured,
      sourcesChecked: [
        "Google News",
        "Wikipedia",
        "Wikimedia Commons",
        "Openverse",
        ...(pexelsConfigured ? ["Pexels"] : []),
        ...(pixabayConfigured ? ["Pixabay"] : []),
      ],
      items: items.slice(0, 22),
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

    if (upstream.url) {
      assertSafePublicHttpsUrl(upstream.url);
    }

    const contentType = (upstream.headers.get("content-type") || "")
      .toLowerCase()
      .split(";")[0]
      .trim();

    const expectedPrefix = kind === "video" ? "video/" : "image/";
    if (!contentType.startsWith(expectedPrefix)) {
      throw new Error(
        `URL did not return a valid ${kind} file (received ${
          contentType || "unknown"
        }).`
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
