import { NextResponse } from "next/server";
import { z } from "zod";
import { isAdminAuthenticated } from "@/lib/auth";
import { VideoStylePreset } from "@/lib/creativeCatalog";
import {
  describeVoiceProfile,
  ProjectHistoryItem,
  R2UsageClientSummary,
} from "@/lib/projectHistory";
import {
  clearTrendsCacheInR2,
  createPresignedGetUrl,
  createUnconfiguredUsageSummary,
  deleteProjectFromR2,
  getJsonFromR2,
  getR2UsageSummary,
  isR2Configured,
  putJsonToR2,
  R2ProjectStorage,
  R2UsageSummary,
} from "@/lib/r2";
import { ReelManifest, ReelManifestSchema } from "@/lib/timelineSchema";

export const dynamic = "force-dynamic";

export interface SavedJobSummary {
  jobId: string;
  topicTitle: string;
  createdAt: string;
  voiceProfile: string;
  videoEngine: string;
  sceneCount: number;
  imageCount: number;
}

interface JobStatusFile {
  jobId?: string;
  stage?: string;
  progress?: number;
  message?: string;
  error?: string;
  updatedAt?: string;
}

const INDEX_KEY = "jobs/index.json";

function toClientR2Usage(summary: R2UsageSummary): R2UsageClientSummary {
  return {
    configured: summary.configured,
    totalBytes: summary.totalBytes,
    totalObjects: summary.totalObjects,
    limitBytes: summary.limitBytes,
    softWarnBytes: summary.softWarnBytes,
    hardGuardBytes: summary.hardGuardBytes,
    percentUsed: summary.percentUsed,
    guardStatus: summary.guardStatus,
    remainingFreeBytes: summary.remainingFreeBytes,
    remainingBeforeGuardBytes: summary.remainingBeforeGuardBytes,
    breakdown: summary.breakdown,
    cacheObjectCount: summary.cacheObjectCount,
    scannedAt: summary.scannedAt,
    fromMemoryCache: summary.fromMemoryCache,
  };
}

async function hydrateProjectItem(
  jobId: string,
  indexed: SavedJobSummary | undefined,
  storage: R2ProjectStorage | undefined
): Promise<ProjectHistoryItem> {
  const [manifest, statusObj, downloadUrl] = await Promise.all([
    storage?.hasManifest || indexed
      ? getJsonFromR2<ReelManifest>(`jobs/${jobId}/manifest.json`)
      : Promise.resolve(null),
    getJsonFromR2<JobStatusFile>(`jobs/${jobId}/status.json`),
    storage?.hasRenderedMp4 && storage.renderKey
      ? createPresignedGetUrl(storage.renderKey).catch(() => null)
      : Promise.resolve(null),
  ]);

  const hasMp4 = Boolean(storage?.hasRenderedMp4);
  const rawStage = statusObj?.stage;
  const status: ProjectHistoryItem["status"] = hasMp4
    ? "ready"
    : rawStage === "failed" || Boolean(statusObj?.error)
    ? "failed"
    : rawStage === "queued"
    ? "queued"
    : rawStage && rawStage !== "ready"
    ? "rendering"
    : "draft";

  const progress = hasMp4
    ? 100
    : typeof statusObj?.progress === "number"
    ? statusObj.progress
    : status === "draft"
    ? 0
    : 10;

  const scenesNeedingVisuals = manifest
    ? manifest.scenes.filter(
        (s) =>
          s.visualType === "imagen_kenburns" ||
          s.visualType === "flow_video" ||
          s.visualType === "character_shot" ||
          Boolean(s.imagenPrompt)
      ).length
    : indexed?.sceneCount || 0;

  const manifestStillsCount = Object.keys(
    manifest?.assetKeys?.imagenStills || {}
  ).length;
  const manifestFlowCount = Object.keys(
    manifest?.assetKeys?.flowClips || {}
  ).length;

  const stillsCachedCount = Math.max(
    storage?.stillsCount || 0,
    manifestStillsCount
  );
  const flowClipsCachedCount = Math.max(
    storage?.flowClipsCount || 0,
    manifestFlowCount
  );

  const voiceEngine =
    manifest?.usage?.voiceEngineUsed ||
    (manifest
      ? describeVoiceProfile(
          manifest.settings.voiceProfile,
          manifest.settings.kokoroHindiVoice,
          manifest.settings.kannadaEngine
        )
      : describeVoiceProfile(indexed?.voiceProfile || "hindi_kokoro"));

  const imageProviders =
    manifest?.usage?.imageProvidersUsed &&
    manifest.usage.imageProvidersUsed.length > 0
      ? manifest.usage.imageProvidersUsed
      : manifest?.settings?.imageProvider
      ? [manifest.settings.imageProvider]
      : ["flow_manual_only"];

  return {
    jobId,
    topicTitle:
      manifest?.topicTitle || indexed?.topicTitle || `Untitled Project (${jobId})`,
    createdAt:
      manifest?.createdAt ||
      indexed?.createdAt ||
      storage?.lastModified ||
      new Date().toISOString(),
    updatedAt: statusObj?.updatedAt || storage?.lastModified || null,
    stylePreset: (manifest?.stylePreset as VideoStylePreset) || "cinema",
    sceneCount: manifest?.scenes.length ?? indexed?.sceneCount ?? 0,
    status,
    progress,
    statusMessage: statusObj?.error || statusObj?.message || null,
    downloadUrl,
    usage: {
      textModel:
        manifest?.usage?.textModelUsed ||
        manifest?.settings?.textModel ||
        "gemini-4-hydrogen",
      imageModels: manifest?.usage?.imageModelsUsed || [],
      imageProviders,
      voiceEngine,
      videoEngine:
        manifest?.usage?.videoEngineUsed ||
        manifest?.settings?.videoEngine ||
        indexed?.videoEngine ||
        "hyperframes",
      executionTarget: manifest?.settings?.executionTarget || "gh_actions",
      lutPreset: manifest?.settings?.cinematic?.lutPreset || "teal_orange",
      targetFps: manifest?.settings?.cinematic?.targetFps || 30,
      freeTierOnly:
        typeof manifest?.usage?.freeTierOnly === "boolean"
          ? manifest.usage.freeTierOnly
          : manifest?.settings?.freeKeyOnlyMode ?? true,
      scriptCalls: manifest?.usage?.scriptCalls ?? (manifest ? 1 : 0),
      imageApiCalls: manifest?.usage?.imageApiCalls ?? 0,
      flowManualUploads:
        manifest?.usage?.flowManualUploads ?? flowClipsCachedCount,
      renderRuns: manifest?.usage?.renderRuns ?? (hasMp4 ? 1 : 0),
      usedGoogleSearchGrounding:
        manifest?.usage?.usedGoogleSearchGrounding ?? false,
      lastRenderedAt:
        manifest?.usage?.lastRenderedAt ||
        (hasMp4 ? statusObj?.updatedAt || storage?.lastModified || null : null),
    },
    cache: {
      manifestCached: Boolean(storage?.hasManifest || manifest),
      manifestBytes: storage?.manifestBytes || 0,
      stillsCachedCount,
      stillsNeededCount: scenesNeedingVisuals,
      stillsBytes: storage?.stillsBytes || 0,
      flowClipsCachedCount,
      flowClipsBytes: storage?.flowClipsBytes || 0,
      audioMode: manifest?.audio?.mode || "synth_thriller_bed",
      customAudioCached: Boolean(
        (storage?.audioCount || 0) > 0 || manifest?.audio?.trackKey
      ),
      audioBytes: storage?.audioBytes || 0,
      renderedMp4Cached: hasMp4,
      renderedMp4Bytes: storage?.renderBytes || 0,
      charactersCount: manifest?.characters?.length || 0,
      totalBytes: storage?.totalBytes || 0,
      fileCount: storage?.fileCount || 0,
      storageSource: "r2",
    },
  };
}

export async function GET(req: Request) {
  const authed = await isAdminAuthenticated();
  if (!authed) {
    return NextResponse.json(
      { error: "Authentication required" },
      { status: 401 }
    );
  }
  if (!isR2Configured()) {
    return NextResponse.json(
      {
        jobs: [],
        projects: [],
        manifest: null,
        r2Configured: false,
        r2Usage: toClientR2Usage(createUnconfiguredUsageSummary()),
      },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  }

  const { searchParams } = new URL(req.url);
  const jobId = searchParams.get("jobId");
  const includeDetails = searchParams.get("details") === "1";
  const forceRefresh = searchParams.get("refresh") === "1";

  if (jobId) {
    const manifest = await getJsonFromR2<ReelManifest>(
      `jobs/${jobId}/manifest.json`
    );
    return NextResponse.json(
      { manifest },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  }

  const [indexedJobs, usageSummary] = await Promise.all([
    getJsonFromR2<SavedJobSummary[]>(INDEX_KEY).then((r) => r || []),
    getR2UsageSummary(forceRefresh),
  ]);

  if (!includeDetails) {
    return NextResponse.json(
      {
        jobs: indexedJobs,
        r2Configured: true,
        r2Usage: toClientR2Usage(usageSummary),
      },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  }

  // Merge indexed jobs + any R2 job folders / rendered MP4s so nothing hides from R2 billing!
  const indexedMap = new Map<string, SavedJobSummary>();
  for (const j of indexedJobs) {
    indexedMap.set(j.jobId, j);
  }

  const allJobIds = new Set<string>([
    ...indexedJobs.map((j) => j.jobId),
    ...Object.keys(usageSummary.byJob),
  ]);

  // Sort candidates by recency before hydrating manifests (cap at 50 to keep Class B reads modest)
  const sortedIds = Array.from(allJobIds)
    .sort((a, b) => {
      const timeA =
        indexedMap.get(a)?.createdAt || usageSummary.byJob[a]?.lastModified || "";
      const timeB =
        indexedMap.get(b)?.createdAt || usageSummary.byJob[b]?.lastModified || "";
      return timeB.localeCompare(timeA);
    })
    .slice(0, 50);

  const projects: ProjectHistoryItem[] = [];
  const batchSize = 8;
  for (let i = 0; i < sortedIds.length; i += batchSize) {
    const slice = sortedIds.slice(i, i + batchSize);
    const hydrated = await Promise.all(
      slice.map((id) =>
        hydrateProjectItem(id, indexedMap.get(id), usageSummary.byJob[id])
      )
    );
    projects.push(...hydrated);
  }

  projects.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return NextResponse.json(
    {
      jobs: indexedJobs,
      projects,
      r2Configured: true,
      r2Usage: toClientR2Usage(usageSummary),
    },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}

export async function POST(req: Request) {
  const authed = await isAdminAuthenticated();
  if (!authed) {
    return NextResponse.json(
      { error: "Authentication required" },
      { status: 401 }
    );
  }
  if (!isR2Configured()) {
    return NextResponse.json({ saved: false, r2Configured: false });
  }

  try {
    const manifest = ReelManifestSchema.parse(await req.json());
    await putJsonToR2(`jobs/${manifest.jobId}/manifest.json`, manifest);

    const existing = (await getJsonFromR2<SavedJobSummary[]>(INDEX_KEY)) || [];
    const summary: SavedJobSummary = {
      jobId: manifest.jobId,
      topicTitle: manifest.topicTitle,
      createdAt: manifest.createdAt,
      voiceProfile: manifest.settings.voiceProfile,
      videoEngine: manifest.settings.videoEngine,
      sceneCount: manifest.scenes.length,
      imageCount: Object.keys(manifest.assetKeys?.imagenStills || {}).length,
    };

    const updated = [
      summary,
      ...existing.filter((j) => j.jobId !== manifest.jobId),
    ].slice(0, 50);

    await putJsonToR2(INDEX_KEY, updated);
    return NextResponse.json({ saved: true, jobs: updated });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to save draft";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}

const DeleteBodySchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("delete_project"),
    jobId: z.string().min(3).max(80),
  }),
  z.object({
    action: z.literal("prune_mp4"),
    jobId: z.string().min(3).max(80),
  }),
  z.object({
    action: z.literal("clear_cache"),
  }),
  z.object({
    action: z.literal("prune_oldest_mp4s"),
    keepLatest: z.number().int().min(0).max(50).default(5),
  }),
]);

export async function DELETE(req: Request) {
  const authed = await isAdminAuthenticated();
  if (!authed) {
    return NextResponse.json(
      { error: "Authentication required" },
      { status: 401 }
    );
  }
  if (!isR2Configured()) {
    return NextResponse.json(
      { error: "Cloudflare R2 is not configured." },
      { status: 400 }
    );
  }

  try {
    const body = DeleteBodySchema.parse(await req.json());
    let deletedCount = 0;
    let freedBytes = 0;

    if (body.action === "delete_project") {
      const res = await deleteProjectFromR2(body.jobId, { keepDraft: false });
      deletedCount = res.deletedCount;
      freedBytes = res.freedBytes;
    } else if (body.action === "prune_mp4") {
      const res = await deleteProjectFromR2(body.jobId, { keepDraft: true });
      deletedCount = res.deletedCount;
      freedBytes = res.freedBytes;
    } else if (body.action === "clear_cache") {
      const res = await clearTrendsCacheInR2();
      deletedCount = res.deletedCount;
      freedBytes = res.freedBytes;
    } else if (body.action === "prune_oldest_mp4s") {
      const usage = await getR2UsageSummary(true);
      const withMp4 = Object.values(usage.byJob)
        .filter((j) => j.hasRenderedMp4)
        .sort((a, b) =>
          (b.lastModified || "").localeCompare(a.lastModified || "")
        );
      const toPrune = withMp4.slice(body.keepLatest);
      for (const proj of toPrune) {
        const res = await deleteProjectFromR2(proj.jobId, { keepDraft: true });
        deletedCount += res.deletedCount;
        freedBytes += res.freedBytes;
      }
    }

    const updatedUsage = await getR2UsageSummary(true);
    return NextResponse.json({
      ok: true,
      deletedCount,
      freedBytes,
      r2Usage: toClientR2Usage(updatedUsage),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Cleanup action failed";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
