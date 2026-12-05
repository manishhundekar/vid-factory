import { NextResponse } from "next/server";
import { XMLParser } from "fast-xml-parser";
import { GoogleGenAI } from "@google/genai";
import { isAdminAuthenticated } from "@/lib/auth";
import {
  DEFAULT_TEXT_MODEL,
  isRetiredOrUnsupportedModel,
  normalizeModelId,
} from "@/lib/geminiModels";
import {
  getAdminSettings,
  getJsonFromR2,
  isR2Configured,
  putJsonToR2,
} from "@/lib/r2";
import {
  INDIAN_STATES,
  REEL_CATEGORIES,
  TIME_WINDOWS,
  VIRAL_ANGLES,
} from "@/lib/indiaCatalog";

export const dynamic = "force-dynamic";

export interface FilteredStory {
  id: string;
  title: string;
  source: string;
  pubDate?: string;
  link?: string;
  stateLabel: string;
  categoryIds: string[];
  language: "en" | "hi" | "kn";
  viralityScore: number;
  viralAngle: string;
  hookIdea?: string;
}

function parseRssItems(
  xml: string,
  language: "en" | "hi" | "kn",
  stateLabel: string,
  defaultCategories: string[],
  limit = 12
): FilteredStory[] {
  if (!xml) return [];
  try {
    const parser = new XMLParser({ ignoreAttributes: false });
    const parsed = parser.parse(xml);
    const rawItems = parsed?.rss?.channel?.item;
    const list = Array.isArray(rawItems) ? rawItems : rawItems ? [rawItems] : [];
    return list.slice(0, limit).map((item: Record<string, unknown>, idx: number) => {
      const rawTitle = String(item.title ?? "").trim();
      const sourceObj = item.source as Record<string, unknown> | string | undefined;
      const publisher =
        typeof sourceObj === "string"
          ? sourceObj
          : sourceObj?.["#text"]
          ? String(sourceObj["#text"])
          : "India News";

      // Clean trailing " - Publisher" from Google News titles
      const cleanTitle = rawTitle.replace(/\s+-\s+[^-]+$/, "").trim() || rawTitle;
      const lower = cleanTitle.toLowerCase();

      const matchedCats = REEL_CATEGORIES.filter((c) => {
        const words = c.rssKeywords
          .replace(/[()"]/g, "")
          .split(/\s+OR\s+/i)
          .map((w) => w.trim().toLowerCase());
        return words.some((w) => w && lower.includes(w));
      }).map((c) => c.id);

      const categoryIds =
        matchedCats.length > 0 ? matchedCats : defaultCategories;

      const pubStr = item.pubDate ? String(item.pubDate) : undefined;
      const ageHours = pubStr
        ? Math.max(0.5, (Date.now() - new Date(pubStr).getTime()) / 3600000)
        : 12;
      const recencyBoost = Math.max(0, Math.round(35 - ageHours));

      return {
        id: `${language}_${idx}_${cleanTitle.slice(0, 12).replace(/\W+/g, "")}`,
        title: cleanTitle,
        source: publisher,
        pubDate: pubStr,
        link: item.link ? String(item.link) : undefined,
        stateLabel,
        categoryIds,
        language,
        viralityScore: Math.min(96, 52 + recencyBoost + matchedCats.length * 6),
        viralAngle:
          categoryIds.includes("crime_alert") || categoryIds.includes("finance_markets")
            ? "dm_share"
            : categoryIds.includes("cricket_sports") || categoryIds.includes("cinema_pop")
            ? "debate"
            : "explainer",
      };
    });
  } catch {
    return [];
  }
}

async function fetchTextSafe(url: string): Promise<string> {
  try {
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) return "";
    return await res.text();
  } catch {
    return "";
  }
}

function buildGoogleNewsSearchRss(
  query: string,
  lang: "en" | "hi" | "kn",
  when: string
): string {
  const fullQ = `${query} when:${when}`;
  const encoded = encodeURIComponent(fullQ);
  if (lang === "hi") {
    return `https://news.google.com/rss/search?q=${encoded}&hl=hi&gl=IN&ceid=IN:hi`;
  }
  if (lang === "kn") {
    return `https://news.google.com/rss/search?q=${encoded}&hl=kn&gl=IN&ceid=IN:kn`;
  }
  return `https://news.google.com/rss/search?q=${encoded}&hl=en-IN&gl=IN&ceid=IN:en`;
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
  const stateId = searchParams.get("state") || "national";
  const categoriesParam = searchParams.get("categories") || "breaking_policy,tech_ai,finance_markets";
  const langParam = (searchParams.get("lang") || "en") as "all" | "en" | "hi" | "kn";
  const timeId = searchParams.get("timeWindow") || "24h";
  const angle = searchParams.get("angle") || "all";
  const keyword = (searchParams.get("q") || "").trim();
  const useAiRank = searchParams.get("aiRank") === "1"; // Opt-in only to preserve Gemini credits
  const forceRefresh = searchParams.get("refresh") === "1";

  const cacheKeyRaw = `${stateId}_${categoriesParam}_${langParam}_${timeId}_${angle}_${keyword}_${useAiRank ? "ai" : "rss"}`;
  const cacheHash = cacheKeyRaw.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 96);
  const r2CacheKey = `cache/trends_${cacheHash}.json`;

  if (!forceRefresh && isR2Configured()) {
    const cached = await getJsonFromR2<{
      cachedAt: string;
      payload: Record<string, unknown>;
    }>(r2CacheKey);
    if (
      cached?.cachedAt &&
      Date.now() - new Date(cached.cachedAt).getTime() < 30 * 60 * 1000
    ) {
      return NextResponse.json(
        { ...cached.payload, fromCache: true, cachedAt: cached.cachedAt },
        { headers: { "Cache-Control": "private, no-store" } }
      );
    }
  }

  const stateObj =
    INDIAN_STATES.find((s) => s.id === stateId) || INDIAN_STATES[0];
  const selectedCategoryIds = categoriesParam
    .split(",")
    .map((s) => s.trim())
    .filter((id) => REEL_CATEGORIES.some((c) => c.id === id));
  const activeCats =
    selectedCategoryIds.length > 0
      ? REEL_CATEGORIES.filter((c) => selectedCategoryIds.includes(c.id))
      : REEL_CATEGORIES.slice(0, 3);
  const timeObj =
    TIME_WINDOWS.find((t) => t.id === timeId) || TIME_WINDOWS[1];

  const catQuery =
    activeCats.length === 1
      ? activeCats[0].rssKeywords
      : `(${activeCats.map((c) => c.rssKeywords).join(" OR ")})`;

  const combinedQuery = [
    stateObj.id === "national" ? "India" : `(${stateObj.queryTerms})`,
    catQuery,
    keyword ? `"${keyword}"` : "",
  ]
    .filter(Boolean)
    .join(" ");

  const langsToFetch: Array<"en" | "hi" | "kn"> =
    langParam === "all" ? ["en", "hi", "kn"] : [langParam];

  const rssFetches = langsToFetch.map(async (lg) => {
    const url = buildGoogleNewsSearchRss(combinedQuery, lg, timeObj.googleWhen);
    const xml = await fetchTextSafe(url);
    return parseRssItems(
      xml,
      lg,
      stateObj.label,
      activeCats.map((c) => c.id),
      10
    );
  });

  const batches = await Promise.all(rssFetches);
  let stories = batches.flat();

  // Deduplicate similar titles
  const seen = new Set<string>();
  stories = stories.filter((s) => {
    const key = s.title.toLowerCase().slice(0, 48);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  if (keyword) {
    const kw = keyword.toLowerCase();
    stories = stories.filter((s) => s.title.toLowerCase().includes(kw));
  }

  let igYtDemand: {
    viralFormats: string[];
    recommendedHookStyles: string[];
    suggestedBpmRange: string;
    grounded: boolean;
  } = {
    viralFormats: activeCats.map((c) => `${c.label}: ${c.viralCue}`),
    recommendedHookStyles: [
      `State spotlight (${stateObj.label}): Start with direct local impact in 1.7s`,
      "Use animated stat reveal + dramatic sub-bass drop on line 2",
    ],
    suggestedBpmRange: "124-132 BPM",
    grounded: false,
  };

  // Optional Gemini Virality Scoring + IG/YT Demand Grounding on the filtered slice
  if (useAiRank && process.env.GEMINI_API_KEY && stories.length > 0) {
    try {
      const { settings } = await getAdminSettings();
      const requestedModel = normalizeModelId(searchParams.get("textModel") || "");
      const modelId =
        requestedModel && !isRetiredOrUnsupportedModel(requestedModel)
          ? requestedModel
          : settings.textModel || DEFAULT_TEXT_MODEL;

      const ai = new GoogleGenAI({
        apiKey: process.env.GEMINI_API_KEY,
        httpOptions: {
          headers: {
            "User-Agent": "aistudio-build",
          },
        },
      });
      const candidateList = stories
        .slice(0, 12)
        .map((s, i) => `${i}: [${s.source}] ${s.title}`)
        .join("\n");
      const angleLabel =
        VIRAL_ANGLES.find((a) => a.id === angle)?.label || "All Viral Angles";

      const rankPrompt = `You are an Indian Instagram Reels & YouTube Shorts editor.
Filter Context: State=${stateObj.label}, Categories=${activeCats.map((c) => c.label).join(", ")}, DesiredAngle=${angleLabel}.
Candidates:
${candidateList}

Score each candidate 0-100 for Reel virality (DM Shares + Watch Time + Visual Drama), pick its best viralAngle ("dm_share"|"shock_stat"|"debate"|"explainer"), and write a 1-line hookIdea.
Return strictly JSON:
{
  "rankings": [{"index": 0, "viralityScore": 88, "viralAngle": "dm_share", "hookIdea": "string"}],
  "viralFormats": ["string (3 items)"],
  "recommendedHookStyles": ["string (2-3 items)"],
  "suggestedBpmRange": "126-132 BPM"
}`;

      let res;
      try {
        res = await ai.models.generateContent({
          model: modelId,
          contents: rankPrompt,
          config: settings.freeKeyOnlyMode
            ? { responseMimeType: "application/json" }
            : {
                tools: [{ googleSearch: {} }],
                responseMimeType: "application/json",
              },
        });
      } catch {
        res = await ai.models.generateContent({
          model: DEFAULT_TEXT_MODEL,
          contents: rankPrompt,
          config: { responseMimeType: "application/json" },
        });
      }

      if (res.text) {
        const parsed = JSON.parse(res.text);
        if (Array.isArray(parsed.rankings)) {
          for (const r of parsed.rankings) {
            const target = stories[r.index];
            if (target) {
              target.viralityScore = Number(r.viralityScore) || target.viralityScore;
              if (r.viralAngle) target.viralAngle = String(r.viralAngle);
              if (r.hookIdea) target.hookIdea = String(r.hookIdea);
            }
          }
        }
        igYtDemand = {
          viralFormats: parsed.viralFormats || igYtDemand.viralFormats,
          recommendedHookStyles:
            parsed.recommendedHookStyles || igYtDemand.recommendedHookStyles,
          suggestedBpmRange: parsed.suggestedBpmRange || igYtDemand.suggestedBpmRange,
          grounded: true,
        };
      }
    } catch {
      // Fallback gracefully to RSS-only ranking
    }
  }

  if (angle !== "all") {
    const filteredByAngle = stories.filter((s) => s.viralAngle === angle);
    if (filteredByAngle.length > 0) stories = filteredByAngle;
  }

  stories.sort((a, b) => b.viralityScore - a.viralityScore);

  const responsePayload = {
    zeroExtraAccountMode: true,
    fromCache: false,
    cachedAt: new Date().toISOString(),
    filters: {
      state: stateObj,
      categories: activeCats.map((c) => c.id),
      lang: langParam,
      timeWindow: timeId,
      angle,
    },
    stories,
    igYtDemand,
  };

  if (isR2Configured() && stories.length > 0) {
    await putJsonToR2(r2CacheKey, {
      cachedAt: responsePayload.cachedAt,
      payload: responsePayload,
    }).catch(() => {});
  }

  return NextResponse.json(responsePayload, {
    headers: { "Cache-Control": "private, no-store" },
  });
}
