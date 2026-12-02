import { NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { isAdminAuthenticated } from "@/lib/auth";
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
    const { jobId, sceneId, prompt } = (await req.json()) as {
      jobId: string;
      sceneId: string;
      prompt: string;
    };

    const { settings } = await getAdminSettings();
    const enrichedPrompt = `${prompt}. ${settings.cinematic.realismDirective}, dramatic lighting, vertical 9:16 composition, no text or watermarks.`;

    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    const response = await ai.models.generateImages({
      model: "imagen-3.0-generate-002",
      prompt: enrichedPrompt,
      config: {
        numberOfImages: 1,
        aspectRatio: "9:16",
        outputMimeType: "image/png",
      },
    });

    const b64 = response.generatedImages?.[0]?.image?.imageBytes;
    if (!b64) {
      return NextResponse.json(
        { error: "Imagen returned no image bytes" },
        { status: 502 }
      );
    }

    const r2Key = `jobs/${jobId}/imagen_${sceneId}.png`;
    if (isR2Configured()) {
      await putBufferToR2(r2Key, Buffer.from(b64, "base64"), "image/png");
    }

    return NextResponse.json({
      r2Key,
      previewDataUrl: `data:image/png;base64,${b64}`,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Imagen generation failed";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
