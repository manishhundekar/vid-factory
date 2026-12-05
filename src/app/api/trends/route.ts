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
  trendKeyword?: string;
  approxTraffic?: string;
  trafficNumeric?: number;
  trendRank?: number;
  isLiveTrend?: boolean;
  relatedHeadlines?: string[];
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

const BROWSER_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
  Accept: "application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8",
};

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

function formatTrendTitle(raw: string): string {
  const cleaned = decodeHtmlEntities(raw);
  if (!cleaned) return "";
  // If already has uppercase letters (e.g. "IPL 2026" or "Rohit Sharma"), keep original casing
  if (/[A-Z]/.test(cleaned)) return cleaned;
  // Title-case lowercase queries while uppercasing common short acronyms
  const acronyms = new Set([
    "ipl",
    "ufc",
    "wwe",
    "nba",
    "nfl",
    "f1",
    "ai",
    "isro",
    "rbi",
    "upi",
    "gst",
    "bjp",
    "aap",
    "csk",
    "rcb",
    "mi",
    "kkr",
    "srh",
    "gt",
    "lsg",
    "dc",
    "pbks",
    "rr",
    "bcci",
    "icc",
    "usa",
    "uk",
    "uae",
    "gdp",
    "ipo",
    "nse",
    "bse",
  ]);
  return cleaned
    .split(/\s+/)
    .map((word) => {
      const lower = word.toLowerCase();
      if (acronyms.has(lower)) return lower.toUpperCase();
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(" ");
}

function formatTrafficLabel(numeric: number, raw: string): string {
  if (numeric >= 1_000_000) {
    const val = (numeric / 1_000_000).toFixed(numeric % 1_000_000 === 0 ? 0 : 1);
    return `${val}M+`;
  }
  if (numeric >= 1_000) {
    const val = Math.round(numeric / 1_000);
    return `${val}K+`;
  }
  return raw || "Trending";
}

function detectCategories(text: string, fallback: string[]): string[] {
  const lower = text.toLowerCase();
  const matched = REEL_CATEGORIES.filter((c) => {
    const words = c.rssKeywords
      .replace(/[()"]/g, "")
      .split(/\s+OR\s+/i)
      .map((w) => w.trim().toLowerCase());
    return words.some((w) => w && lower.includes(w));
  }).map((c) => c.id);

  // Extra viral beat hints for real-time trends (sports, movies, gold/market, tech)
  if (
    matched.length === 0 &&
    /\b(vs|match|score|ipl|cricket|ufc|football|goal|premier league|fc|rcb|csk|kohli|rohit|dhoni|wwe)\b/i.test(
      lower
    )
  ) {
    matched.push("cricket_sports");
  } else if (
    matched.length === 0 &&
    /\b(movie|film|trailer|box office|actor|actress|ott|netflix|song|concert|bollywood|tollywood|sandalwood|bigg boss)\b/i.test(
      lower
    )
  ) {
    matched.push("cinema_pop");
  } else if (
    matched.length === 0 &&
    /\b(gold|silver|share|stock|nifty|sensex|ipo|bitcoin|crypto|rupee|rate|price|bank|salary|tax)\b/i.test(
      lower
    )
  ) {
    matched.push("finance_markets");
  } else if (
    matched.length === 0 &&
    /\b(iphone|samsung|ai|chatgpt|gemini|launch|app|update|space|nasa|isro|phone|laptop|gaming)\b/i.test(
      lower
    )
  ) {
    matched.push("tech_ai");
  }

  return matched.length > 0 ? matched : fallback;
}

function scoreFromTraffic(trafficNumeric: number, ageHours: number): number {
  let base = 76;
  if (trafficNumeric >= 1_000_000) base = 99;
  else if (trafficNumeric >= 500_000) base = 98;
  else if (trafficNumeric >= 200_000) base = 96;
  else if (trafficNumeric >= 100_000) base = 94;
  else if (trafficNumeric >= 50_000) base = 91;
  else if (trafficNumeric >= 20_000) base = 88;
  else if (trafficNumeric >= 10_000) base = 85;
  else if (trafficNumeric >= 5_000) base = 82;
  else if (trafficNumeric >= 2_000) base = 79;

  const freshness = ageHours <= 3 ? 2 : ageHours <= 8 ? 1 : 0;
  return Math.min(99, base + freshness);
}

function buildTrendHookIdea(
  keyword: string,
  trafficLabel: string,
  topHeadline?: string
): string {
  if (topHeadline) {
    return `${trafficLabel} searches right now: "${keyword}" — break down why ${topHeadline.slice(
      0,
      92
    )}${topHeadline.length > 92 ? "..." : ""}`;
  }
  return `${trafficLabel} Indians are searching "${keyword}" right now — explain what just happened in 30 seconds.`;
}

function parseGoogleTrendsRss(xml: string, geoLabel = "India Trending"): FilteredStory[] {
  if (!xml) return [];
  try {
    const parser = new XMLParser({
      ignoreAttributes: false,
      parseTagValue: false,
    });
    const parsed = parser.parse(xml);
    const rawItems = parsed?.rss?.channel?.item;
    const list = Array.isArray(rawItems) ? rawItems : rawItems ? [rawItems] : [];

    return list.map((item: Record<string, unknown>, idx: number) => {
      const rawKeyword = String(item.title ?? "").trim();
      const trendKeyword = formatTrendTitle(rawKeyword);
      const rawTraffic = String(item["ht:approx_traffic"] ?? "").trim();
      const trafficNumeric =
        parseInt(rawTraffic.replace(/[^\d]/g, ""), 10) || 1000;
      const approxTraffic = formatTrafficLabel(trafficNumeric, rawTraffic);

      const rawNews = item["ht:news_item"];
      const newsItems = Array.isArray(rawNews)
        ? rawNews
        : rawNews
        ? [rawNews]
        : [];

      const relatedHeadlines: string[] = [];
      let primarySource = "Google Trends India";
      let primaryLink = item.link ? String(item.link) : undefined;

      newsItems.forEach((n: Record<string, unknown>, nIdx: number) => {
        const nt = decodeHtmlEntities(String(n["ht:news_item_title"] ?? ""));
        const ns = decodeHtmlEntities(String(n["ht:news_item_source"] ?? ""));
        const nu = String(n["ht:news_item_url"] ?? "").trim();
        if (nt) {
          relatedHeadlines.push(ns ? `${nt} (${ns})` : nt);
        }
        if (nIdx === 0) {
          if (ns) primarySource = ns;
          if (nu) primaryLink = nu;
        }
      });

      const topHeadlineClean = newsItems[0]
        ? decodeHtmlEntities(
            String((newsItems[0] as Record<string, unknown>)["ht:news_item_title"] ?? "")
          )
        : "";

      const combinedText = `${trendKeyword} ${topHeadlineClean}`;
      const categoryIds = detectCategories(combinedText, ["breaking_policy"]);

      const pubStr = item.pubDate ? String(item.pubDate) : undefined;
      const ageHours = pubStr
        ? Math.max(0.25, (Date.now() - new Date(pubStr).getTime()) / 3600000)
        : 4;

      const viralAngle = categoryIds.includes("cricket_sports") ||
        categoryIds.includes("cinema_pop")
        ? "debate"
        : categoryIds.includes("finance_markets") ||
          categoryIds.includes("crime_alert")
        ? "dm_share"
        : trafficNumeric >= 50_000
        ? "shock_stat"
        : "explainer";

      return {
        id: `gtrend_${idx}_${trendKeyword.slice(0, 14).replace(/\W+/g, "")}`,
        title: topHeadlineClean || trendKeyword,
        trendKeyword,
        approxTraffic,
        trafficNumeric,
        isLiveTrend: true,
        relatedHeadlines: relatedHeadlines.slice(0, 2),
        source: primarySource,
        pubDate: pubStr,
        link: primaryLink,
        stateLabel: geoLabel,
        categoryIds,
        language: "en" as const,
        viralityScore: scoreFromTraffic(trafficNumeric, ageHours),
        viralAngle,
        hookIdea: buildTrendHookIdea(trendKeyword, approxTraffic, topHeadlineClean),
      };
    });
  } catch {
    return [];
  }
}

function parseGoogleNewsRss(
  xml: string,
  language: "en" | "hi" | "kn",
  stateLabel: string,
  defaultCategories: string[],
  limit = 14
): FilteredStory[] {
  if (!xml) return [];
  try {
    const parser = new XMLParser({ ignoreAttributes: false });
    const parsed = parser.parse(xml);
    const rawItems = parsed?.rss?.channel?.item;
    const list = Array.isArray(rawItems) ? rawItems : rawItems ? [rawItems] : [];
    return list.slice(0, limit).map((item: Record<string, unknown>, idx: number) => {
      const rawTitle = decodeHtmlEntities(String(item.title ?? ""));
      const sourceObj = item.source as Record<string, unknown> | string | undefined;
      const publisher =
        typeof sourceObj === "string"
          ? decodeHtmlEntities(sourceObj)
          : sourceObj?.["#text"]
          ? decodeHtmlEntities(String(sourceObj["#text"]))
          : "India News";

      const cleanTitle = rawTitle.replace(/\s+-\s+[^-]+$/, "").trim() || rawTitle;
      const categoryIds = detectCategories(cleanTitle, defaultCategories);

      const pubStr = item.pubDate ? String(item.pubDate) : undefined;
      const ageHours = pubStr
        ? Math.max(0.5, (Date.now() - new Date(pubStr).getTime()) / 3600000)
        : 12;
      const recencyBoost = Math.max(0, Math.round(28 - ageHours));

      return {
        id: `${language}_${idx}_${cleanTitle.slice(0, 12).replace(/\W+/g, "")}`,
        title: cleanTitle,
        isLiveTrend: false,
        source: publisher,
        pubDate: pubStr,
        link: item.link ? String(item.link) : undefined,
        stateLabel,
        categoryIds,
        language,
        viralityScore: Math.min(89, 52 + recencyBoost + categoryIds.length * 4),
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
    const res = await fetch(url, {
      cache: "no-store",
      headers: BROWSER_HEADERS,
    });
    if (!res.ok) return "";
    return await res.text();
  } catch {
    return "";
  }
}

function buildGoogleNewsTopStoriesRss(lang: "en" | "hi" | "kn"): string {
  if (lang === "hi") {
    return "https://news.google.com/rss?hl=hi&gl=IN&ceid=IN:hi";
  }
  if (lang === "kn") {
    return "https://news.google.com/rss?hl=kn&gl=IN&ceid=IN:kn";
  }
  return "https://news.google.com/rss?hl=en-IN&gl=IN&ceid=IN:en";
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
  const mode =
    searchParams.get("mode") === "regional_news"
      ? "regional_news"
      : "top_trends";
  const stateId = searchParams.get("state") || "national";
  const categoriesParam =
    searchParams.get("categories") || "breaking_policy,tech_ai,finance_markets";
  const langParam = (searchParams.get("lang") || "en") as
    | "all"
    | "en"
    | "hi"
    | "kn";
  const timeId = searchParams.get("timeWindow") || "24h";
  const angle = searchParams.get("angle") || "all";
  const keyword = (searchParams.get("q") || "").trim();
  const useAiRank = searchParams.get("aiRank") === "1";
  const forceRefresh = searchParams.get("refresh") === "1";

  const cacheKeyRaw = `v2_${mode}_${stateId}_${categoriesParam}_${langParam}_${timeId}_${angle}_${keyword}_${
    useAiRank ? "ai" : "live"
  }`;
  const cacheHash = cacheKeyRaw.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 96);
  const r2CacheKey = `cache/trends_${cacheHash}.json`;
  const cacheTtlMs = mode === "top_trends" ? 10 * 60 * 1000 : 20 * 60 * 1000;

  if (!forceRefresh && isR2Configured()) {
    const cached = await getJsonFromR2<{
      cachedAt: string;
      payload: Record<string, unknown>;
    }>(r2CacheKey);
    if (
      cached?.cachedAt &&
      Date.now() - new Date(cached.cachedAt).getTime() < cacheTtlMs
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

  let stories: FilteredStory[] = [];
  let liveTrendsCount = 0;

  if (mode === "top_trends") {
    // Primary source: Real-Time Google Trends India RSS (exact breakout search spikes + traffic volume)
    // Backup / supplement: Google News India Top Stories
    const [trendsXml, topNewsXml] = await Promise.all([
      fetchTextSafe("https://trends.google.com/trending/rss?geo=IN"),
      fetchTextSafe(
        buildGoogleNewsTopStoriesRss(langParam === "all" ? "en" : langParam)
      ),
    ]);

    const liveTrends = parseGoogleTrendsRss(trendsXml, "India Live Trend");
    liveTrends.sort(
      (a, b) => (b.trafficNumeric || 0) - (a.trafficNumeric || 0)
    );
    liveTrendsCount = liveTrends.length;

    const topStories = parseGoogleNewsRss(
      topNewsXml,
      langParam === "all" ? "en" : langParam,
      "India Top Story",
      ["breaking_policy"],
      10
    );

    // Put real-time Google Trends FIRST, then append non-duplicate Top Stories if needed
    stories = liveTrends.length >= 12 ? liveTrends : [...liveTrends, ...topStories];
  } else {
    // Regional & Beat Filter mode: combine matching Live Trends + Regional/Category Google News RSS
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

    const [trendsXml, ...newsBatches] = await Promise.all([
      fetchTextSafe("https://trends.google.com/trending/rss?geo=IN"),
      ...langsToFetch.map(async (lg) => {
        const url = buildGoogleNewsSearchRss(
          combinedQuery,
          lg,
          timeObj.googleWhen
        );
        const xml = await fetchTextSafe(url);
        return parseGoogleNewsRss(
          xml,
          lg,
          stateObj.label,
          activeCats.map((c) => c.id),
          12
        );
      }),
    ]);

    const liveTrends = parseGoogleTrendsRss(trendsXml, "India Live Trend");
    const stateTerms = stateObj.queryTerms
      .replace(/[()"]/g, "")
      .split(/\s+OR\s+/i)
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean);

    const matchingLiveTrends = liveTrends.filter((t) => {
      const hay = `${t.trendKeyword || ""} ${t.title} ${(t.relatedHeadlines || []).join(" ")}`.toLowerCase();
      const matchesState =
        stateObj.id === "national" || stateTerms.some((term) => hay.includes(term));
      const matchesCat = t.categoryIds.some((c) =>
        activeCats.some((ac) => ac.id === c)
      );
      return matchesState && matchesCat;
    });

    liveTrendsCount = matchingLiveTrends.length;
    stories = [...matchingLiveTrends, ...newsBatches.flat()];
  }

  // Deduplicate similar titles / trend keywords
  const seen = new Set<string>();
  stories = stories.filter((s) => {
    const key = (s.trendKeyword || s.title).toLowerCase().slice(0, 44);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  if (keyword) {
    const kw = keyword.toLowerCase();
    stories = stories.filter((s) => {
      const hay = `${s.trendKeyword || ""} ${s.title} ${(s.relatedHeadlines || []).join(" ")} ${s.source}`.toLowerCase();
      return hay.includes(kw);
    });
  }

  let igYtDemand: {
    viralFormats: string[];
    recommendedHookStyles: string[];
    suggestedBpmRange: string;
    grounded: boolean;
  } = {
    viralFormats:
      mode === "top_trends"
        ? [
            "Real-Time Breakout Explainer: Hook with the exact search surge in the first 1.5s",
            "Debate / Reaction Cut: Split the internet's two opposing takes on today's #1 trend",
            "Fast 3-Beat Breakdown: What happened -> Why it's blowing up -> What happens next",
          ]
        : activeCats.map((c) => `${c.label}: ${c.viralCue}`),
    recommendedHookStyles: [
      mode === "top_trends"
        ? "Open directly with the exact trending name + why everyone in India is searching it today"
        : `State spotlight (${stateObj.label}): Start with direct local impact in 1.7s`,
      "Use animated stat reveal + dramatic sub-bass drop on line 2",
    ],
    suggestedBpmRange: "124-132 BPM",
    grounded: false,
  };

  // Optional Gemini Virality Ranking + Tailored Reel Hooks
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
        .slice(0, 14)
        .map(
          (s, i) =>
            `${i}: ${
              s.trendKeyword ? `[TREND ${s.approxTraffic || ""}: ${s.trendKeyword}] ` : ""
            }[${s.source}] ${s.title}`
        )
        .join("\n");
      const angleLabel =
        VIRAL_ANGLES.find((a) => a.id === angle)?.label || "All Viral Angles";

      const rankPrompt = `You are a top Indian Instagram Reels & YouTube Shorts viral producer.
Mode: ${mode === "top_trends" ? "India Real-Time Breakout Trends" : `${stateObj.label} Regional Stories`}, DesiredAngle=${angleLabel}.
Candidates:
${candidateList}

Score each candidate 0-100 for short-form Reel/Shorts virality (curiosity gap + DM shares + visual storytelling), pick its best viralAngle ("dm_share"|"shock_stat"|"debate"|"explainer"), and write a super punchy 1-line Reel hookIdea that makes viewers stop scrolling.
Return strictly JSON:
{
  "rankings": [{"index": 0, "viralityScore": 95, "viralAngle": "debate", "hookIdea": "string"}],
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
              target.viralityScore =
                Number(r.viralityScore) || target.viralityScore;
              if (r.viralAngle) target.viralAngle = String(r.viralAngle);
              if (r.hookIdea) target.hookIdea = String(r.hookIdea);
            }
          }
        }
        igYtDemand = {
          viralFormats: parsed.viralFormats || igYtDemand.viralFormats,
          recommendedHookStyles:
            parsed.recommendedHookStyles || igYtDemand.recommendedHookStyles,
          suggestedBpmRange:
            parsed.suggestedBpmRange || igYtDemand.suggestedBpmRange,
          grounded: true,
        };
      }
    } catch {
      // Fallback gracefully to live traffic ranking
    }
  }

  if (angle !== "all") {
    const filteredByAngle = stories.filter((s) => s.viralAngle === angle);
    if (filteredByAngle.length > 0) stories = filteredByAngle;
  }

  // Sort: live breakout trends sorted by real search traffic first, then virality score
  stories.sort((a, b) => {
    if (mode === "top_trends" && !useAiRank) {
      if (Boolean(a.isLiveTrend) !== Boolean(b.isLiveTrend)) {
        return a.isLiveTrend ? -1 : 1;
      }
      if ((b.trafficNumeric || 0) !== (a.trafficNumeric || 0)) {
        return (b.trafficNumeric || 0) - (a.trafficNumeric || 0);
      }
    }
    return b.viralityScore - a.viralityScore;
  });

  // Assign crisp #1, #2, #3 rank numbers
  stories = stories.map((s, i) => ({
    ...s,
    trendRank: i + 1,
  }));

  const responsePayload = {
    mode,
    liveTrendsCount,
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
