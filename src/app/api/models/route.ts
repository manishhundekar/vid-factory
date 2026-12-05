import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import {
  classifyLiveModel,
  CURATED_IMAGE_MODELS,
  CURATED_TEXT_MODELS,
  ModelOption,
} from "@/lib/geminiModels";

export const dynamic = "force-dynamic";

interface RestModelItem {
  name?: string;
  displayName?: string;
  supportedGenerationMethods?: string[];
}

export async function GET() {
  const authed = await isAdminAuthenticated();
  if (!authed) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  if (!process.env.GEMINI_API_KEY) {
    return NextResponse.json(
      {
        source: "curated_fallback",
        textModels: CURATED_TEXT_MODELS,
        imageModels: CURATED_IMAGE_MODELS,
        warning: "GEMINI_API_KEY not configured; showing curated defaults.",
      },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  }

  try {
    const res = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models?pageSize=100",
      {
        headers: { "x-goog-api-key": process.env.GEMINI_API_KEY },
        cache: "no-store",
      }
    );

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}: ${await res.text()}`);
    }

    const data = (await res.json()) as { models?: RestModelItem[] };
    const textModels: ModelOption[] = [];
    const imageModels: ModelOption[] = [];
    const seen = new Set<string>();

    for (const m of data.models ?? []) {
      if (!m.name) continue;
      const classified = classifyLiveModel(
        m.name,
        m.displayName,
        m.supportedGenerationMethods || []
      );
      if (!classified || seen.has(classified.id)) continue;
      seen.add(classified.id);
      if (classified.kind === "image") {
        imageModels.push(classified);
      } else {
        textModels.push(classified);
      }
    }

    textModels.sort((a, b) => {
      const rank = (m: ModelOption) =>
        m.id === "gemini-4-hydrogen"
          ? 0
          : m.id === "gemini-3.1-flash-lite"
          ? 1
          : m.freeTier
          ? 2
          : 3;
      const diff = rank(a) - rank(b);
      return diff !== 0 ? diff : b.id.localeCompare(a.id);
    });
    imageModels.sort((a, b) => b.id.localeCompare(a.id));

    return NextResponse.json(
      {
        source: "live_api",
        textModels: textModels.length > 0 ? textModels : CURATED_TEXT_MODELS,
        imageModels: imageModels.length > 0 ? imageModels : CURATED_IMAGE_MODELS,
      },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to list live models";
    return NextResponse.json(
      {
        source: "curated_fallback",
        textModels: CURATED_TEXT_MODELS,
        imageModels: CURATED_IMAGE_MODELS,
        warning: `Could not fetch live models from key (${msg}); showing curated valid defaults.`,
      },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  }
}
