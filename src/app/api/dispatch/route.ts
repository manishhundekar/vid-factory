import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import {
  assertR2WriteAllowed,
  getJsonFromR2,
  isR2Configured,
  putJsonToR2,
  R2GuardrailError,
} from "@/lib/r2";
import { ReelManifestSchema } from "@/lib/timelineSchema";

async function triggerGitHubActions(jobId: string, manifestKey: string) {
  const rawOwner = process.env.GH_OWNER?.trim();
  const rawRepo = process.env.GH_REPO?.trim();
  const pat = process.env.GH_PAT?.trim();
  if (!rawOwner || !rawRepo || !pat) {
    throw new Error(
      "GitHub Actions dispatch requires GH_OWNER, GH_REPO, and GH_PAT env vars."
    );
  }
  const owner = rawOwner.replace(/^https?:\/\/github\.com\//i, "").replace(/\/+$/, "");
  const repo = rawRepo
    .replace(/^https?:\/\/github\.com\/[^/]+\//i, "")
    .replace(/\.git$/i, "")
    .replace(/\/+$/, "");

  const res = await fetch(
    `https://api.github.com/repos/${owner}/${repo}/actions/workflows/render-reel.yml/dispatches`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${pat}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
      },
      body: JSON.stringify({
        ref: "main",
        inputs: {
          job_id: jobId,
          manifest_key: manifestKey,
        },
      }),
    }
  );
  if (!res.ok) {
    const errBody = await res.text();
    if (res.status === 404) {
      throw new Error(
        `GitHub Actions 404 on ${owner}/${repo} (render-reel.yml). Check: (1) Enable Actions in GitHub -> Settings -> Actions -> General, (2) Verify render-reel.yml appears under the Actions tab, and (3) Ensure GH_PAT has Actions: Read & write + Contents: Read on ${owner}/${repo}. Raw: ${errBody}`
      );
    }
    throw new Error(`GitHub Actions error (${res.status}): ${errBody}`);
  }
}

async function triggerHfSpace(jobId: string, manifestKey: string) {
  const { HF_SPACE_URL, HF_WORKER_SECRET } = process.env;
  if (!HF_SPACE_URL) {
    throw new Error("HF_SPACE_URL is not configured for Hugging Face Spaces execution.");
  }
  const res = await fetch(`${HF_SPACE_URL.replace(/\/$/, "")}/render`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-worker-secret": HF_WORKER_SECRET || "",
    },
    body: JSON.stringify({ jobId, manifestKey }),
  });
  if (!res.ok) {
    throw new Error(`HF Space error (${res.status}): ${await res.text()}`);
  }
}

export async function POST(req: Request) {
  const authed = await isAdminAuthenticated();
  if (!authed) {
    return NextResponse.json({ error: "Admin login required" }, { status: 401 });
  }
  if (!isR2Configured()) {
    return NextResponse.json(
      { error: "Cloudflare R2 env vars are required before cloud dispatch." },
      { status: 400 }
    );
  }

  try {
    // Reserve ~25 MB headroom for rendered 1080x1920 MP4 output before triggering workers
    await assertR2WriteAllowed(25_000_000);

    const parsed = ReelManifestSchema.parse(await req.json());
    const nowIso = new Date().toISOString();
    const voiceLabel =
      parsed.settings.voiceProfile === "hindi_kokoro"
        ? `Hindi · Kokoro (${parsed.settings.kokoroHindiVoice})`
        : `Kannada · ${parsed.settings.kannadaEngine}`;

    const manifest = {
      ...parsed,
      usage: {
        textModelUsed: parsed.usage?.textModelUsed || parsed.settings.textModel,
        imageModelsUsed: parsed.usage?.imageModelsUsed || [],
        imageProvidersUsed:
          parsed.usage?.imageProvidersUsed &&
          parsed.usage.imageProvidersUsed.length > 0
            ? parsed.usage.imageProvidersUsed
            : [parsed.settings.imageProvider],
        voiceEngineUsed: voiceLabel,
        videoEngineUsed: parsed.settings.videoEngine,
        freeTierOnly:
          typeof parsed.usage?.freeTierOnly === "boolean"
            ? parsed.usage.freeTierOnly
            : parsed.settings.freeKeyOnlyMode,
        scriptCalls: parsed.usage?.scriptCalls ?? 1,
        imageApiCalls: parsed.usage?.imageApiCalls ?? 0,
        flowManualUploads: parsed.usage?.flowManualUploads ?? 0,
        renderRuns: (parsed.usage?.renderRuns ?? 0) + 1,
        lastRenderedAt: nowIso,
        usedGoogleSearchGrounding:
          parsed.usage?.usedGoogleSearchGrounding ?? false,
      },
    };

    const manifestKey = `jobs/${manifest.jobId}/manifest.json`;
    const statusKey = `jobs/${manifest.jobId}/status.json`;

    await putJsonToR2(manifestKey, manifest);
    await putJsonToR2(statusKey, {
      jobId: manifest.jobId,
      stage: "queued",
      progress: 8,
      engine: manifest.settings.videoEngine,
      voiceProfile: manifest.settings.voiceProfile,
      executionTarget: manifest.settings.executionTarget,
      updatedAt: nowIso,
    });

    // Keep jobs/index.json updated so dispatched renders always appear in Projects History
    const existing =
      (await getJsonFromR2<Array<Record<string, unknown>>>("jobs/index.json")) ||
      [];
    const updatedIndex = [
      {
        jobId: manifest.jobId,
        topicTitle: manifest.topicTitle,
        createdAt: manifest.createdAt,
        voiceProfile: manifest.settings.voiceProfile,
        videoEngine: manifest.settings.videoEngine,
        sceneCount: manifest.scenes.length,
        imageCount: Object.keys(manifest.assetKeys?.imagenStills || {}).length,
      },
      ...existing.filter((j) => j.jobId !== manifest.jobId),
    ].slice(0, 50);
    await putJsonToR2("jobs/index.json", updatedIndex).catch(() => {});

    const target = manifest.settings.executionTarget;
    const dispatchedTo: string[] = [];

    if (target === "gh_actions" || target === "parallel_both") {
      await triggerGitHubActions(manifest.jobId, manifestKey);
      dispatchedTo.push("gh_actions");
    }

    if (target === "hf_space") {
      await triggerHfSpace(manifest.jobId, manifestKey);
      dispatchedTo.push("hf_space");
    } else if (target === "parallel_both" && process.env.HF_SPACE_URL) {
      // Secondary parallel worker: if configured, fan out alternate language variant
      const altProfile =
        manifest.settings.voiceProfile === "hindi_kokoro"
          ? "kannada_indic"
          : "hindi_kokoro";
      const altJobId = `${manifest.jobId}_alt`;
      const altKey = `jobs/${altJobId}/manifest.json`;
      await putJsonToR2(altKey, {
        ...manifest,
        jobId: altJobId,
        settings: { ...manifest.settings, voiceProfile: altProfile },
      });
      await triggerHfSpace(altJobId, altKey);
      dispatchedTo.push(`hf_space:${altJobId}`);
    }

    return NextResponse.json({
      ok: true,
      jobId: manifest.jobId,
      dispatchedTo,
      manifestKey,
      manifest,
    });
  } catch (err) {
    if (err instanceof R2GuardrailError) {
      return NextResponse.json(
        { error: err.message, guardrailBlocked: true, r2Usage: err.usage },
        { status: 507 }
      );
    }
    const msg = err instanceof Error ? err.message : "Dispatch failed";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
