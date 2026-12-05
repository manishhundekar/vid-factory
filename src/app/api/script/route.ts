import { NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { isAdminAuthenticated } from "@/lib/auth";
import { CharacterProfile, VideoStylePreset } from "@/lib/creativeCatalog";
import {
  DEFAULT_FREE_TEXT_MODEL,
  DEFAULT_TEXT_MODEL,
  FREE_TEXT_FALLBACK_CHAIN,
  isFreeTierModel,
  isRetiredOrUnsupportedModel,
  normalizeModelId,
} from "@/lib/geminiModels";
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

function isQuotaOrMissingError(msg: string): boolean {
  return (
    msg.includes("429") ||
    msg.includes("RESOURCE_EXHAUSTED") ||
    msg.includes("quota") ||
    msg.includes("404") ||
    msg.includes("NOT_FOUND")
  );
}

async function generateWithFallback(
  ai: GoogleGenAI,
  candidateModels: string[],
  prompt: string,
  trySearchGrounding: boolean
) {
  let lastError: unknown = null;

  for (const model of candidateModels) {
    // Only attempt Google Search Grounding when billing is unlocked (free keys often have 0 search quota and throw 429)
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
        if (res.text) return { response: res, modelUsed: model, usedSearch: true };
      } catch (searchErr) {
        lastError = searchErr;
        // Fall through immediately to plain JSON generation without googleSearch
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
      if (res.text) return { response: res, modelUsed: model, usedSearch: false };
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      if (!isQuotaOrMissingError(msg)) {
        throw err;
      }
      // On 429 RESOURCE_EXHAUSTED or 404 NOT_FOUND for this specific model, try next free-tier fallback model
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
      customArtDirection,
      characters,
      sceneCountHint,
      freeKeyOnlyMode,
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
      customArtDirection?: string;
      characters?: CharacterProfile[];
      sceneCountHint?: "quick" | "auto" | "story";
      freeKeyOnlyMode?: boolean;
    };

    const { settings } = await getAdminSettings();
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
    const prompt = buildDirectorSystemPrompt(
      topic,
      igYtContext ||
        "Fast-paced short-form vertical storytelling tailored for Instagram Reels and YouTube Shorts",
      settings,
      {
        stylePreset: activeStyle,
        customArtDirection,
        characters,
        sceneCountHint,
      }
    );

    // Avoid googleSearch tool in Free-Key-Only mode because free tier search grounding frequently triggers 429 RESOURCE_EXHAUSTED
    const { response, modelUsed, usedSearch } = await generateWithFallback(
      ai,
      candidateModels,
      prompt,
      !enforceFree
    );

    const rawText = stripJsonFences(response.text || "{}");
    const generated = JSON.parse(rawText);
    const jobId = `reel_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

    const voiceLabel =
      settings.voiceProfile === "hindi_kokoro"
        ? `Hindi · Kokoro (${settings.kokoroHindiVoice})`
        : `Kannada · ${settings.kannadaEngine}`;

    const manifest = ReelManifestSchema.parse({
      ...generated,
      jobId,
      createdAt: new Date().toISOString(),
      stylePreset: activeStyle,
      customArtDirection: customArtDirection || undefined,
      characters: characters && characters.length > 0 ? characters : undefined,
      audio: {
        mode: audioMode || "synth_thriller_bed",
        targetBpm: targetBpm || 128,
        igAudioTitle,
        trackKey,
      },
      assetKeys: { imagenStills: {}, flowClips: {} },
      settings: {
        ...settings,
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
        usedGoogleSearchGrounding: usedSearch,
      },
    });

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
