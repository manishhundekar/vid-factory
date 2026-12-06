import { NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { isAdminAuthenticated } from "@/lib/auth";
import {
  DEFAULT_IMAGE_MODEL,
  isRetiredOrUnsupportedModel,
  normalizeModelId,
} from "@/lib/geminiModels";
import {
  assertSafeJobId,
  isLocalRenderEnabled,
  sanitizeFilename,
  writeLocalBuffer,
} from "@/lib/localRender";
import {
  assertR2WriteAllowed,
  getAdminSettings,
  isR2Configured,
  putBufferToR2,
  R2GuardrailError,
} from "@/lib/r2";

export async function POST(req: Request) {
  const authed = await isAdminAuthenticated();
  if (!authed) {
    return NextResponse.json(
      { error: "Admin login required" },
      { status: 401 }
    );
  }

  try {
    const {
      jobId,
      sceneId,
      prompt,
      imageModel: overrideModel,
      styleDirective,
      provider: overrideProvider,
    } = (await req.json()) as {
      jobId: string;
      sceneId: string;
      prompt: string;
      imageModel?: string;
      styleDirective?: string;
      provider?: "flow_manual_only" | "hf_free_worker" | "gemini_paid_api";
    };

    const safeJobId = assertSafeJobId(jobId);
    const safeSceneId = sanitizeFilename(sceneId || "scene_1", "scene_1");

    const { settings } = await getAdminSettings();
    const activeProvider = overrideProvider || settings.imageProvider;
    const directive = styleDirective?.trim() || settings.cinematic.realismDirective;
    const enrichedPrompt = `${prompt}. ${directive}, vertical 9:16 portrait composition, no text or watermarks.`;

    // Option 1: Free Hugging Face Space Worker (FLUX.1 / Cartoon SDXL — ₹0)
    if (activeProvider === "hf_free_worker") {
      if (isR2Configured()) {
        await assertR2WriteAllowed(2_000_000);
      }

      const hfUrl = process.env.HF_SPACE_URL?.trim();
      if (!hfUrl) {
        return NextResponse.json(
          {
            error:
              "HF_SPACE_URL is not configured yet. Add HF_SPACE_URL in environment variables for free open-source FLUX/Cartoon generation, or use 'Copy Prompt' with Google Flow/Whisk + Upload.",
          },
          { status: 400 }
        );
      }

      const hfRes = await fetch(
        `${hfUrl.replace(/\/$/, "")}/generate-image`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-worker-secret": process.env.HF_WORKER_SECRET || "",
          },
          body: JSON.stringify({
            jobId: safeJobId,
            sceneId: safeSceneId,
            prompt: enrichedPrompt,
          }),
        }
      );

      if (!hfRes.ok) {
        const errText = await hfRes.text();
        return NextResponse.json(
          { error: `HF Free Worker image error (${hfRes.status}): ${errText}` },
          { status: 502 }
        );
      }

      const hfData = (await hfRes.json()) as {
        imageBase64?: string;
        mimeType?: string;
      };
      if (!hfData.imageBase64) {
        return NextResponse.json(
          { error: "HF Free Worker returned no image data." },
          { status: 502 }
        );
      }

      const mimeType = hfData.mimeType || "image/png";
      const ext = mimeType.includes("jpeg") ? "jpg" : "png";
      const r2Key = `jobs/${safeJobId}/imagen_${safeSceneId}.${ext}`;
      const imgBuffer = Buffer.from(hfData.imageBase64, "base64");
      if (isR2Configured()) {
        await putBufferToR2(r2Key, imgBuffer, mimeType);
      }
      if (isLocalRenderEnabled() || !isR2Configured()) {
        await writeLocalBuffer(r2Key, imgBuffer);
      }

      return NextResponse.json({
        r2Key,
        modelUsed: "hf-free-worker",
        providerUsed: "hf_free_worker",
        previewDataUrl: `data:${mimeType};base64,${hfData.imageBase64}`,
      });
    }

    // Option 2: Guard paid Gemini Image API when Free-Key-Only Mode is active
    if (
      settings.freeKeyOnlyMode &&
      activeProvider === "flow_manual_only"
    ) {
      return NextResponse.json(
        {
          error:
            "Free Key Guard is ON (Google image models require a billing-enabled key). Use 'Copy Prompt' -> Google Flow / Whisk + Upload Image for ₹0, or switch Image Provider in Settings.",
        },
        { status: 402 }
      );
    }

    if (!process.env.GEMINI_API_KEY) {
      return NextResponse.json(
        { error: "GEMINI_API_KEY is not configured" },
        { status: 400 }
      );
    }

    if (isR2Configured()) {
      await assertR2WriteAllowed(2_000_000);
    }

    const cleanedOverride = normalizeModelId(overrideModel || "");
    const modelId =
      cleanedOverride && !isRetiredOrUnsupportedModel(cleanedOverride)
        ? cleanedOverride
        : settings.imageModel || DEFAULT_IMAGE_MODEL;

    const ai = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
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
    const r2Key = `jobs/${safeJobId}/imagen_${safeSceneId}.${ext}`;
    const imgBuffer = Buffer.from(b64, "base64");
    if (isR2Configured()) {
      await putBufferToR2(r2Key, imgBuffer, mimeType);
    }
    if (isLocalRenderEnabled() || !isR2Configured()) {
      await writeLocalBuffer(r2Key, imgBuffer);
    }

    return NextResponse.json({
      r2Key,
      modelUsed: modelId,
      providerUsed: "gemini_paid_api",
      previewDataUrl: `data:${mimeType};base64,${b64}`,
    });
  } catch (err) {
    if (err instanceof R2GuardrailError) {
      return NextResponse.json(
        { error: err.message, guardrailBlocked: true, r2Usage: err.usage },
        { status: 507 }
      );
    }
    const msg = err instanceof Error ? err.message : "Image generation failed";
    const status =
      msg.includes("402") || msg.includes("RESOURCE_EXHAUSTED")
        ? 402
        : msg.includes("404") || msg.includes("NOT_FOUND")
        ? 404
        : 500;
    return NextResponse.json({ error: msg }, { status });
  }
}
