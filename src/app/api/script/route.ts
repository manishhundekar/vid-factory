import { NextResponse } from "next/server";
import { XMLParser } from "fast-xml-parser";
import { GoogleGenAI } from "@google/genai";
import { isAdminAuthenticated } from "@/lib/auth";
import { AdminSettings } from "@/lib/adminSettings";
import {
  CharacterProfile,
  injectCharacterDnaIntoPrompt,
  ProductionMode,
  VideoStylePreset,
} from "@/lib/creativeCatalog";
import {
  DEFAULT_FREE_TEXT_MODEL,
  DEFAULT_TEXT_MODEL,
  FREE_TEXT_FALLBACK_CHAIN,
  isFreeTierModel,
  isRetiredOrUnsupportedModel,
  normalizeModelId,
} from "@/lib/geminiModels";
import { isLocalRenderEnabled, writeLocalJson } from "@/lib/localRender";
import {
  getAdminSettings,
  getJsonFromR2,
  isR2Configured,
  putJsonToR2,
} from "@/lib/r2";
import { buildDirectorSystemPrompt } from "@/lib/skills";
import { ReelManifestSchema } from "@/lib/timelineSchema";

function stripJsonFences(raw: string): string {
  return raw
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();
}

function decodeXmlText(raw: string): string {
  return String(raw || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function isQuotaOrMissingError(msg: string): boolean {
  return (
    msg.includes("429") ||
    msg.includes("RESOURCE_EXHAUSTED") ||
    msg.includes("quota") ||
    msg.includes("404") ||
    msg.includes("NOT_FOUND")
  );
}

/**
 * Zero-cost live news & entity fact retrieval so scripts (even on 100% Free-Tier Gemini keys)
 * cite concrete verified events, numbers, dates, and publisher sources instead of generic filler.
 */
async function fetchLiveTopicBriefing(topic: string): Promise<string[]> {
  const cleanQuery = topic
    .replace(/[—–|]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
  if (!cleanQuery || cleanQuery.length < 3) return [];

  const facts: string[] = [];

  const newsPromise = (async () => {
    try {
      const rssUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(
        cleanQuery
      )}&hl=en-IN&gl=IN&ceid=IN:en`;
      const res = await fetch(rssUrl, {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
        },
        signal: AbortSignal.timeout(5500),
        cache: "no-store",
      });
      if (!res.ok) return;
      const xml = await res.text();
      const parser = new XMLParser({ ignoreAttributes: false });
      const parsed = parser.parse(xml);
      const rawItems = parsed?.rss?.channel?.item;
      const list = Array.isArray(rawItems)
        ? rawItems
        : rawItems
        ? [rawItems]
        : [];
      for (const item of list.slice(0, 5)) {
        const rawTitle = decodeXmlText(String(item.title || ""));
        const srcObj = item.source as
          | Record<string, unknown>
          | string
          | undefined;
        const publisher =
          typeof srcObj === "string"
            ? decodeXmlText(srcObj)
            : srcObj?.["#text"]
            ? decodeXmlText(String(srcObj["#text"]))
            : "News";
        const pubDate = item.pubDate
          ? new Date(String(item.pubDate)).toISOString().slice(0, 10)
          : "";
        const cleanTitle = rawTitle.replace(/\s+-\s+[^-]+$/, "").trim();
        if (cleanTitle) {
          facts.push(
            `[${publisher}${pubDate ? `, ${pubDate}` : ""}] ${cleanTitle}`
          );
        }
      }
    } catch {
      // Non-blocking
    }
  })();

  const wikiPromise = (async () => {
    try {
      const primaryEntity = cleanQuery.split(/\s+/).slice(0, 4).join(" ");
      const searchUrl = `https://en.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(
        primaryEntity
      )}&limit=1&format=json&origin=*`;
      const sRes = await fetch(searchUrl, {
        headers: { "User-Agent": "IndiaReelFactoryStudio/1.0" },
        signal: AbortSignal.timeout(4000),
        cache: "no-store",
      });
      if (!sRes.ok) return;
      const sData = await sRes.json();
      const matchedTitle = Array.isArray(sData?.[1]) ? String(sData[1][0] || "") : "";
      if (!matchedTitle) return;

      const sumRes = await fetch(
        `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(
          matchedTitle
        )}`,
        {
          headers: { "User-Agent": "IndiaReelFactoryStudio/1.0" },
          signal: AbortSignal.timeout(4000),
          cache: "no-store",
        }
      );
      if (!sumRes.ok) return;
      const sumData = await sumRes.json();
      const extract = decodeXmlText(String(sumData?.extract || "")).slice(0, 260);
      if (extract) {
        facts.push(`[Background: ${matchedTitle}] ${extract}`);
      }
    } catch {
      // Non-blocking
    }
  })();

  await Promise.all([newsPromise, wikiPromise]);
  return facts.slice(0, 6);
}

async function generateWithFallback(
  ai: GoogleGenAI,
  candidateModels: string[],
  prompt: string,
  trySearchGrounding: boolean
) {
  let lastError: unknown = null;

  for (const model of candidateModels) {
    if (trySearchGrounding) {
      try {
        const res = await ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            tools: [{ googleSearch: {} }],
            responseMimeType: "application/json",
          },
        });
        if (res.text)
          return { response: res, modelUsed: model, usedSearch: true };
      } catch (searchErr) {
        lastError = searchErr;
      }
    }

    try {
      const res = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          responseMimeType: "application/json",
        },
      });
      if (res.text)
        return { response: res, modelUsed: model, usedSearch: false };
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      if (!isQuotaOrMissingError(msg)) {
        throw err;
      }
    }
  }

  throw lastError || new Error("No Gemini model succeeded.");
}

export async function POST(req: Request) {
  const authed = await isAdminAuthenticated();
  if (!authed) {
    return NextResponse.json(
      { error: "Admin login required" },
      { status: 401 }
    );
  }
  if (!process.env.GEMINI_API_KEY) {
    return NextResponse.json(
      { error: "GEMINI_API_KEY is not configured in server environment" },
      { status: 400 }
    );
  }

  try {
    const {
      topic,
      igYtContext,
      audioMode,
      targetBpm,
      igAudioTitle,
      trackKey,
      textModel: overrideModel,
      stylePreset,
      productionMode,
      customArtDirection,
      characters,
      sceneCountHint,
      freeKeyOnlyMode,
      voiceProfile: voiceProfileOverride,
    } = (await req.json()) as {
      topic: string;
      igYtContext?: string;
      audioMode?:
        | "synth_thriller_bed"
        | "r2_cc0"
        | "custom_r2_mp3"
        | "ig_native_bpm_sync";
      targetBpm?: number;
      igAudioTitle?: string;
      trackKey?: string;
      textModel?: string;
      stylePreset?: VideoStylePreset;
      productionMode?: ProductionMode;
      customArtDirection?: string;
      characters?: CharacterProfile[];
      sceneCountHint?: "quick" | "auto" | "story";
      freeKeyOnlyMode?: boolean;
      voiceProfile?: AdminSettings["voiceProfile"];
    };

    const [{ settings }, liveFacts] = await Promise.all([
      getAdminSettings(),
      fetchLiveTopicBriefing(topic),
    ]);

    const effectiveVoiceProfile: AdminSettings["voiceProfile"] =
      voiceProfileOverride === "hindi_kokoro" ||
      voiceProfileOverride === "english_kokoro" ||
      voiceProfileOverride === "kannada_indic"
        ? voiceProfileOverride
        : settings.voiceProfile;

    const effectiveSettings: AdminSettings = {
      ...settings,
      voiceProfile: effectiveVoiceProfile,
    };

    const enforceFree =
      typeof freeKeyOnlyMode === "boolean"
        ? freeKeyOnlyMode
        : settings.freeKeyOnlyMode;

    const cleanedOverride = normalizeModelId(overrideModel || "");
    let primaryModel =
      cleanedOverride && !isRetiredOrUnsupportedModel(cleanedOverride)
        ? cleanedOverride
        : settings.textModel || DEFAULT_TEXT_MODEL;

    if (enforceFree && !isFreeTierModel(primaryModel)) {
      primaryModel = DEFAULT_FREE_TEXT_MODEL;
    }

    const candidateModels = Array.from(
      new Set([primaryModel, ...FREE_TEXT_FALLBACK_CHAIN])
    );

    const ai = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });

    const activeStyle = stylePreset || settings.defaultStylePreset || "cinema";
    const assignedCast = Array.isArray(characters) ? characters : [];
    const effectiveMode: ProductionMode =
      productionMode ||
      (assignedCast.length > 0
        ? "character_film"
        : activeStyle === "documentary"
        ? "real_news"
        : "cinematic_world");

    const prompt = buildDirectorSystemPrompt(
      topic,
      igYtContext ||
        "High-retention vertical cinema & documentary storytelling for Instagram Reels and YouTube Shorts",
      effectiveSettings,
      {
        stylePreset: activeStyle,
        productionMode: effectiveMode,
        customArtDirection,
        characters: assignedCast,
        sceneCountHint,
        liveFacts: effectiveMode === "real_news" ? liveFacts : liveFacts.slice(0, 3),
        voiceProfileOverride: effectiveVoiceProfile,
      }
    );

    const { response, modelUsed, usedSearch } = await generateWithFallback(
      ai,
      candidateModels,
      prompt,
      !enforceFree
    );

    const rawText = stripJsonFences(response.text || "{}");
    const generated = JSON.parse(rawText);
    const jobId = `reel_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

    const validCastIds = new Set(assignedCast.map((c) => c.id));

    // Normalize generated scenes:
    // 1. Strict single mediaKind ("photo" | "video")
    // 2. Strict Character Consistency Lock (only valid pre-built cast IDs, DNA baked into prompts)
    // 3. Clean Cinema overlayMode by default for cinematic short films
    const rawScenes = Array.isArray(generated?.scenes) ? generated.scenes : [];
    const normalizedScenes = rawScenes.map(
      (sc: Record<string, unknown>, idx: number) => {
        const vt = String(sc.visualType || "imagen_kenburns");
        const role = String(sc.sceneRole || "");
        const inferredKind =
          sc.mediaKind === "video" || sc.mediaKind === "photo"
            ? sc.mediaKind
            : vt === "flow_video" ||
              vt === "character_shot" ||
              role === "character_talking"
            ? "video"
            : "photo";

        const inferredRole =
          role === "real_footage" ||
          role === "character_talking" ||
          role === "cinematic_broll" ||
          role === "data_visual"
            ? role
            : vt === "stat_chart"
            ? "data_visual"
            : vt === "character_shot"
            ? "character_talking"
            : vt === "news_cutout"
            ? "real_footage"
            : effectiveMode === "real_news"
            ? "real_footage"
            : "cinematic_broll";

        const rawOverlay = String(sc.overlayMode || "");
        const inferredOverlay =
          rawOverlay === "clean_cinema" ||
          rawOverlay === "lower_third" ||
          rawOverlay === "card"
            ? rawOverlay
            : vt === "stat_chart" || vt === "hook_card" || vt === "news_cutout"
            ? "card"
            : effectiveMode === "real_news"
            ? "lower_third"
            : "clean_cinema";

        // Enforce pre-built character consistency
        let matchedIds = Array.isArray(sc.characterIds)
          ? (sc.characterIds as string[]).filter((id) => validCastIds.has(id))
          : [];
        if (
          matchedIds.length === 0 &&
          assignedCast.length > 0 &&
          (inferredRole === "character_talking" ||
            effectiveMode === "character_film")
        ) {
          matchedIds = [assignedCast[0].id];
        }
        const primaryChar =
          matchedIds.length > 0
            ? assignedCast.find((c) => c.id === matchedIds[0])
            : undefined;

        const rawImagen = typeof sc.imagenPrompt === "string" ? sc.imagenPrompt : "";
        const rawFlow = typeof sc.flowPrompt === "string" ? sc.flowPrompt : "";

        const lockedImagen = rawImagen
          ? injectCharacterDnaIntoPrompt(rawImagen, matchedIds, assignedCast).slice(0, 1380)
          : undefined;
        const lockedFlow = rawFlow
          ? injectCharacterDnaIntoPrompt(rawFlow, matchedIds, assignedCast).slice(0, 1380)
          : undefined;

        const fallbackQuery = `${topic.split(/[—–|]/)[0].trim()} ${String(
          sc.headline || ""
        )
          .replace(/[^\w\s]/g, " ")
          .trim()}`
          .trim()
          .slice(0, 80);

        return {
          ...sc,
          id: String(sc.id || `scene_${idx + 1}`),
          mediaKind: inferredKind,
          sceneRole: inferredRole,
          overlayMode: inferredOverlay,
          characterIds: matchedIds,
          speakerName:
            primaryChar?.name ||
            (typeof sc.speakerName === "string" ? sc.speakerName : undefined),
          imagenPrompt: lockedImagen,
          flowPrompt: lockedFlow,
          realMediaQuery: String(sc.realMediaQuery || fallbackQuery).slice(
            0,
            180
          ),
        };
      }
    );

    const voiceLabel =
      effectiveVoiceProfile === "hindi_kokoro"
        ? `Hindi · Kokoro (${effectiveSettings.kokoroHindiVoice})`
        : effectiveVoiceProfile === "english_kokoro"
        ? `English · Kokoro (${effectiveSettings.kokoroEnglishVoice})`
        : `Kannada · ${effectiveSettings.kannadaEngine}`;

    const manifest = ReelManifestSchema.parse({
      ...generated,
      scenes: normalizedScenes,
      jobId,
      createdAt: new Date().toISOString(),
      stylePreset: activeStyle,
      productionMode: effectiveMode,
      customArtDirection: customArtDirection || undefined,
      characters: assignedCast.length > 0 ? assignedCast : undefined,
      audio: {
        mode: audioMode || "synth_thriller_bed",
        targetBpm: targetBpm || 128,
        igAudioTitle,
        trackKey,
      },
      assetKeys: { imagenStills: {}, flowClips: {} },
      settings: {
        ...effectiveSettings,
        textModel: modelUsed,
        freeKeyOnlyMode: enforceFree,
      },
      usage: {
        textModelUsed: modelUsed,
        imageModelsUsed: [],
        imageProvidersUsed: [settings.imageProvider],
        voiceEngineUsed: voiceLabel,
        videoEngineUsed: settings.videoEngine,
        freeTierOnly: enforceFree,
        scriptCalls: 1,
        imageApiCalls: 0,
        flowManualUploads: 0,
        renderRuns: 0,
        usedGoogleSearchGrounding: usedSearch || liveFacts.length > 0,
      },
    });

    if (isLocalRenderEnabled() || !isR2Configured()) {
      await writeLocalJson(`jobs/${manifest.jobId}/manifest.json`, manifest).catch(
        () => {}
      );
    }

    if (isR2Configured()) {
      await putJsonToR2(`jobs/${manifest.jobId}/manifest.json`, manifest).catch(
        () => {}
      );
      const existing =
        (await getJsonFromR2<Array<Record<string, unknown>>>(
          "jobs/index.json"
        )) || [];
      const updated = [
        {
          jobId: manifest.jobId,
          topicTitle: manifest.topicTitle,
          createdAt: manifest.createdAt,
          voiceProfile: manifest.settings.voiceProfile,
          videoEngine: manifest.settings.videoEngine,
          sceneCount: manifest.scenes.length,
          imageCount: 0,
        },
        ...existing.filter((j) => j.jobId !== manifest.jobId),
      ].slice(0, 50);
      await putJsonToR2("jobs/index.json", updated).catch(() => {});
    }

    return NextResponse.json({
      manifest,
      modelUsed,
      liveFactsUsed: liveFacts.length,
      freeKeyOnlyMode: enforceFree,
    });
  } catch (err) {
    const rawMsg =
      err instanceof Error ? err.message : "Failed to generate script";
    const isQuota =
      rawMsg.includes("429") || rawMsg.includes("RESOURCE_EXHAUSTED");
    const isBilling = rawMsg.includes("402");
    const isMissing = rawMsg.includes("404") || rawMsg.includes("NOT_FOUND");

    const friendlyError = isQuota
      ? "Gemini API quota exceeded (429 RESOURCE_EXHAUSTED) across available free models. Free-tier keys have per-minute/daily caps (or 0 quota on some preview models)—wait 60 seconds and retry with Gemini 4 Hydrogen, or check your quota at ai.dev/rate-limit / attach a billing-enabled key."
      : rawMsg;

    const status = isQuota ? 429 : isBilling ? 402 : isMissing ? 404 : 500;
    return NextResponse.json({ error: friendlyError }, { status });
  }
}
