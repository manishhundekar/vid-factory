import { NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { isAdminAuthenticated } from "@/lib/auth";
import {
  DEFAULT_TEXT_MODEL,
  isRetiredOrUnsupportedModel,
  normalizeModelId,
} from "@/lib/geminiModels";
import { getAdminSettings, getJsonFromR2, isR2Configured, putJsonToR2 } from "@/lib/r2";
import { buildDirectorSystemPrompt } from "@/lib/skills";
import { ReelManifestSchema } from "@/lib/timelineSchema";

function stripJsonFences(raw: string): string {
  return raw
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();
}

export async function POST(req: Request) {
  const authed = await isAdminAuthenticated();
  if (!authed) {
    return NextResponse.json({ error: "Admin login required" }, { status: 401 });
  }
  if (!process.env.GEMINI_API_KEY) {
    return NextResponse.json(
      { error: "GEMINI_API_KEY is not configured in Vercel environment" },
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
    } = (await req.json()) as {
      topic: string;
      igYtContext?: string;
      audioMode?: "synth_thriller_bed" | "r2_cc0" | "custom_r2_mp3" | "ig_native_bpm_sync";
      targetBpm?: number;
      igAudioTitle?: string;
      trackKey?: string;
      textModel?: string;
    };

    const { settings } = await getAdminSettings();
    const cleanedOverride = normalizeModelId(overrideModel || "");
    const modelId =
      cleanedOverride && !isRetiredOrUnsupportedModel(cleanedOverride)
        ? cleanedOverride
        : settings.textModel || DEFAULT_TEXT_MODEL;

    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    const prompt = buildDirectorSystemPrompt(
      topic,
      igYtContext || "Fast-paced Indian breaking news with dramatic storytelling",
      settings
    );

    let response;
    try {
      response = await ai.models.generateContent({
        model: modelId,
        contents: prompt,
        config: {
          tools: [{ googleSearch: {} }],
          responseMimeType: "application/json",
        },
      });
    } catch (searchErr) {
      const errMsg = searchErr instanceof Error ? searchErr.message : String(searchErr);
      // Do not swallow 402 billing or 404 model errors; only retry without googleSearch if search tool isn't enabled on this model/tier
      if (errMsg.includes("402") || errMsg.includes("RESOURCE_EXHAUSTED") || errMsg.includes("404")) {
        throw searchErr;
      }
      response = await ai.models.generateContent({
        model: modelId,
        contents: prompt,
        config: {
          responseMimeType: "application/json",
        },
      });
    }

    const rawText = stripJsonFences(response.text || "{}");
    const generated = JSON.parse(rawText);
    const jobId = `reel_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

    const manifest = ReelManifestSchema.parse({
      ...generated,
      jobId,
      createdAt: new Date().toISOString(),
      audio: {
        mode: audioMode || "synth_thriller_bed",
        targetBpm: targetBpm || 128,
        igAudioTitle,
        trackKey,
      },
      assetKeys: { imagenStills: {}, flowClips: {} },
      settings: { ...settings, textModel: modelId },
    });

    if (isR2Configured()) {
      await putJsonToR2(`jobs/${manifest.jobId}/manifest.json`, manifest).catch(() => {});
      const existing =
        (await getJsonFromR2<Array<Record<string, unknown>>>("jobs/index.json")) || [];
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
      ].slice(0, 20);
      await putJsonToR2("jobs/index.json", updated).catch(() => {});
    }

    return NextResponse.json({ manifest, modelUsed: modelId });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to generate script";
    const status = msg.includes("402") || msg.includes("RESOURCE_EXHAUSTED")
      ? 402
      : msg.includes("404") || msg.includes("NOT_FOUND")
      ? 404
      : 500;
    return NextResponse.json({ error: msg }, { status });
  }
}
