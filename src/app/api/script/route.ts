import { NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { isAdminAuthenticated } from "@/lib/auth";
import { getAdminSettings } from "@/lib/r2";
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
    const { topic, igYtContext, audioMode, targetBpm, igAudioTitle, trackKey } =
      (await req.json()) as {
        topic: string;
        igYtContext?: string;
        audioMode?: "synth_thriller_bed" | "r2_cc0" | "custom_r2_mp3" | "ig_native_bpm_sync";
        targetBpm?: number;
        igAudioTitle?: string;
        trackKey?: string;
      };

    const { settings } = await getAdminSettings();
    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    const prompt = buildDirectorSystemPrompt(
      topic,
      igYtContext || "Fast-paced Indian breaking news with dramatic storytelling",
      settings
    );

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: prompt,
      config: {
        tools: [{ googleSearch: {} }],
        responseMimeType: "application/json",
      },
    });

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
      settings,
    });

    return NextResponse.json({ manifest });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to generate script";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
