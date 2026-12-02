import { NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { isAdminAuthenticated } from "@/lib/auth";
import {
  DEFAULT_IMAGE_MODEL,
  isRetiredOrUnsupportedModel,
  normalizeModelId,
} from "@/lib/geminiModels";
import { getAdminSettings, isR2Configured, putBufferToR2 } from "@/lib/r2";

export async function POST(req: Request) {
  const authed = await isAdminAuthenticated();
  if (!authed) {
    return NextResponse.json({ error: "Admin login required" }, { status: 401 });
  }
  if (!process.env.GEMINI_API_KEY) {
    return NextResponse.json(
      { error: "GEMINI_API_KEY is not configured" },
      { status: 400 }
    );
  }

  try {
    const {
      jobId,
      sceneId,
      prompt,
      imageModel: overrideModel,
    } = (await req.json()) as {
      jobId: string;
      sceneId: string;
      prompt: string;
      imageModel?: string;
    };

    const { settings } = await getAdminSettings();
    const cleanedOverride = normalizeModelId(overrideModel || "");
    const modelId =
      cleanedOverride && !isRetiredOrUnsupportedModel(cleanedOverride)
        ? cleanedOverride
        : settings.imageModel || DEFAULT_IMAGE_MODEL;

    const enrichedPrompt = `${prompt}. ${settings.cinematic.realismDirective}, dramatic lighting, vertical 9:16 portrait composition, no text or watermarks.`;

    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    const response = await ai.models.generateContent({
      model: modelId,
      contents: enrichedPrompt,
      config: {
        responseModalities: ["IMAGE"],
      },
    });

    let b64: string | undefined;
    let mimeType = "image/png";
    const parts = response.candidates?.[0]?.content?.parts ?? [];
    for (const part of parts) {
      if (part.inlineData?.data) {
        b64 = part.inlineData.data;
        mimeType = part.inlineData.mimeType || "image/png";
        break;
      }
    }

    if (!b64) {
      return NextResponse.json(
        { error: `Model ${modelId} returned no image data.` },
        { status: 502 }
      );
    }

    const ext = mimeType.includes("jpeg") ? "jpg" : "png";
    const r2Key = `jobs/${jobId}/imagen_${sceneId}.${ext}`;
    if (isR2Configured()) {
      await putBufferToR2(r2Key, Buffer.from(b64, "base64"), mimeType);
    }

    return NextResponse.json({
      r2Key,
      modelUsed: modelId,
      previewDataUrl: `data:${mimeType};base64,${b64}`,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Image generation failed";
    const status = msg.includes("402") || msg.includes("RESOURCE_EXHAUSTED")
      ? 402
      : msg.includes("404") || msg.includes("NOT_FOUND")
      ? 404
      : 500;
    return NextResponse.json({ error: msg }, { status });
  }
}
