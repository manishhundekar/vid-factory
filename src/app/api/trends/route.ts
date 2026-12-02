import { NextResponse } from "next/server";
import { XMLParser } from "fast-xml-parser";
import { GoogleGenAI } from "@google/genai";

export const revalidate = 900;

interface TrendItem {
  source: string;
  title: string;
  traffic?: string;
  pubDate?: string;
  link?: string;
}

function parseRss(xml: string, source: string, limit = 10): TrendItem[] {
  try {
    const parser = new XMLParser({ ignoreAttributes: false });
    const parsed = parser.parse(xml);
    const rawItems = parsed?.rss?.channel?.item;
    const list = Array.isArray(rawItems) ? rawItems : rawItems ? [rawItems] : [];
    return list.slice(0, limit).map((item: Record<string, unknown>) => ({
      source,
      title: String(item.title ?? "").trim(),
      traffic: item["ht:approx_traffic"]
        ? String(item["ht:approx_traffic"])
        : undefined,
      pubDate: item.pubDate ? String(item.pubDate) : undefined,
      link: item.link ? String(item.link) : undefined,
    }));
  } catch {
    return [];
  }
}

async function fetchTextSafe(url: string): Promise<string> {
  try {
    const res = await fetch(url, { next: { revalidate: 900 } });
    if (!res.ok) return "";
    return await res.text();
  } catch {
    return "";
  }
}

export async function GET() {
  const [trendsXml, newsEnXml, newsHiXml, newsKnXml] = await Promise.all([
    fetchTextSafe("https://trends.google.com/trending/rss?geo=IN"),
    fetchTextSafe("https://news.google.com/rss?hl=en-IN&gl=IN&ceid=IN:en"),
    fetchTextSafe("https://news.google.com/rss?hl=hi&gl=IN&ceid=IN:hi"),
    fetchTextSafe("https://news.google.com/rss?hl=kn&gl=IN&ceid=IN:kn"),
  ]);

  const googleTrendsIN = parseRss(trendsXml, "GoogleTrendsIN", 12);
  const newsEN = parseRss(newsEnXml, "NewsEN", 10);
  const newsHI = parseRss(newsHiXml, "NewsHI", 8);
  const newsKN = parseRss(newsKnXml, "NewsKN", 8);

  let igYtDemand: {
    viralFormats: string[];
    hotTopics: string[];
    recommendedHookStyles: string[];
    suggestedBpmRange: string;
    grounded: boolean;
  } = {
    viralFormats: [
      "1.5s Shocking Stat / Contrarian News Hook + 2.5s Rapid Visual Cuts",
      "Before vs After Policy/Price Breakdown with Animated Bar Chart",
      "Seamless Loop Story ('Send this to someone who...')",
    ],
    hotTopics: googleTrendsIN.slice(0, 4).map((t) => t.title),
    recommendedHookStyles: [
      "Direct India wallet/career impact in first 5 words",
      "Dramatic thriller newsroom BGM with bass drop on headline reveal",
    ],
    suggestedBpmRange: "124-132 BPM",
    grounded: false,
  };

  if (process.env.GEMINI_API_KEY) {
    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      const topSeeds = googleTrendsIN
        .slice(0, 6)
        .map((t) => t.title)
        .join(", ");
      const res = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: `You are an Indian social media trend analyst. Zero-extra-account mode.
Top Indian search spikes right now: ${topSeeds}.
Use Google Search to check what Instagram Reels formats, YouTube Shorts topics, and viral Indian talking points are trending in India right now.
Return strictly JSON:
{
  "viralFormats": ["string (3 items)"],
  "hotTopics": ["string (4-5 high-DM-share Indian topics combining news + IG/YT demand)"],
  "recommendedHookStyles": ["string (3 short hook formulas)"],
  "suggestedBpmRange": "e.g. 126-132 BPM"
}`,
        config: {
          tools: [{ googleSearch: {} }],
          responseMimeType: "application/json",
        },
      });
      if (res.text) {
        const parsed = JSON.parse(res.text);
        igYtDemand = { ...igYtDemand, ...parsed, grounded: true };
      }
    } catch {
      // Gracefully fall back to RSS-derived demand summary
    }
  }

  return NextResponse.json(
    {
      zeroExtraAccountMode: true,
      fetchedAt: new Date().toISOString(),
      googleTrendsIN,
      newsEN,
      newsHI,
      newsKN,
      igYtDemand,
    },
    {
      headers: {
        "Cache-Control": "public, s-maxage=900, stale-while-revalidate=300",
      },
    }
  );
}
