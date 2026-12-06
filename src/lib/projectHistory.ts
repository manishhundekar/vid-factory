import { VideoStylePreset } from "./creativeCatalog";
import { ReelManifest } from "./timelineSchema";

export interface ProjectUsageSummary {
  textModel: string;
  imageModels: string[];
  imageProviders: string[];
  voiceEngine: string;
  videoEngine: string;
  executionTarget: string;
  lutPreset: string;
  targetFps: number;
  freeTierOnly: boolean;
  scriptCalls: number;
  imageApiCalls: number;
  flowManualUploads: number;
  renderRuns: number;
  usedGoogleSearchGrounding: boolean;
  lastRenderedAt: string | null;
}

export interface ProjectCacheSummary {
  manifestCached: boolean;
  manifestBytes: number;
  stillsCachedCount: number;
  stillsNeededCount: number;
  stillsBytes: number;
  flowClipsCachedCount: number;
  flowClipsBytes: number;
  audioMode: string;
  customAudioCached: boolean;
  audioBytes: number;
  renderedMp4Cached: boolean;
  renderedMp4Bytes: number;
  charactersCount: number;
  totalBytes: number;
  fileCount: number;
  storageSource: "r2" | "local";
}

export interface ProjectHistoryItem {
  jobId: string;
  topicTitle: string;
  createdAt: string;
  updatedAt: string | null;
  stylePreset: VideoStylePreset;
  sceneCount: number;
  status: "ready" | "rendering" | "queued" | "draft" | "failed";
  progress: number;
  statusMessage: string | null;
  downloadUrl: string | null;
  usage: ProjectUsageSummary;
  cache: ProjectCacheSummary;
}

export interface R2UsageClientSummary {
  configured: boolean;
  totalBytes: number;
  totalObjects: number;
  limitBytes: number;
  softWarnBytes: number;
  hardGuardBytes: number;
  percentUsed: number;
  guardStatus: "healthy" | "warning" | "blocked";
  remainingFreeBytes: number;
  remainingBeforeGuardBytes: number;
  breakdown: {
    rendersBytes: number;
    jobsAssetsBytes: number;
    cacheBytes: number;
    charactersBytes: number;
    configBytes: number;
    otherBytes: number;
  };
  cacheObjectCount: number;
  scannedAt: string;
  fromMemoryCache: boolean;
}

export const R2_LIMIT_BYTES_CLIENT = 10_000_000_000;
export const R2_WARN_BYTES_CLIENT = 7_500_000_000;
export const R2_GUARD_BYTES_CLIENT = 9_000_000_000;

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1000) return `${Math.round(bytes)} B`;
  if (bytes < 1_000_000) return `${(bytes / 1000).toFixed(1)} KB`;
  if (bytes < 1_000_000_000) return `${(bytes / 1_000_000).toFixed(2)} MB`;
  return `${(bytes / 1_000_000_000).toFixed(2)} GB`;
}

export function describeVoiceProfile(
  voiceProfile: string,
  kokoroVoice?: string,
  kannadaEngine?: string,
  kokoroEnglishVoice?: string
): string {
  if (voiceProfile === "hindi_kokoro") {
    return kokoroVoice ? `Hindi · Kokoro (${kokoroVoice})` : "Hindi · Kokoro";
  }
  if (voiceProfile === "english_kokoro") {
    return kokoroEnglishVoice
      ? `English · Kokoro (${kokoroEnglishVoice})`
      : "English · Kokoro";
  }
  if (voiceProfile === "kannada_indic") {
    return kannadaEngine
      ? `Kannada · ${kannadaEngine}`
      : "Kannada · Indic TTS";
  }
  return voiceProfile;
}

export function describeImageProvider(provider: string): string {
  switch (provider) {
    case "flow_manual_only":
      return "Flow / Whisk Manual (Free)";
    case "hf_free_worker":
      return "HF Space FLUX / SDXL (Free)";
    case "gemini_paid_api":
      return "Gemini Image API (Paid)";
    default:
      return provider;
  }
}

export function buildLocalProjectHistoryItem(
  manifest: ReelManifest,
  renderStatus?: {
    jobId: string;
    stage: string;
    progress: number;
    message?: string;
    downloadUrl: string | null;
    videoReady: boolean;
  } | null
): ProjectHistoryItem {
  const stillsKeys = Object.keys(manifest.assetKeys?.imagenStills || {});
  const flowKeys = Object.keys(manifest.assetKeys?.flowClips || {});
  const scenesNeedingVisuals = manifest.scenes.filter(
    (s) =>
      s.visualType === "imagen_kenburns" ||
      s.visualType === "flow_video" ||
      s.visualType === "character_shot" ||
      Boolean(s.imagenPrompt)
  ).length;

  const isMatchingRender =
    renderStatus && renderStatus.jobId === manifest.jobId;
  const status: ProjectHistoryItem["status"] = isMatchingRender
    ? renderStatus.videoReady
      ? "ready"
      : renderStatus.stage === "failed"
      ? "failed"
      : renderStatus.stage === "queued"
      ? "queued"
      : "rendering"
    : "draft";

  const manifestApproxBytes = new TextEncoder().encode(
    JSON.stringify(manifest)
  ).length;

  const voiceLabel =
    manifest.usage?.voiceEngineUsed ||
    describeVoiceProfile(
      manifest.settings.voiceProfile,
      manifest.settings.kokoroHindiVoice,
      manifest.settings.kannadaEngine
    );

  const providers =
    manifest.usage?.imageProvidersUsed &&
    manifest.usage.imageProvidersUsed.length > 0
      ? manifest.usage.imageProvidersUsed
      : [manifest.settings.imageProvider];

  return {
    jobId: manifest.jobId,
    topicTitle: manifest.topicTitle,
    createdAt: manifest.createdAt,
    updatedAt: manifest.usage?.lastRenderedAt || manifest.createdAt,
    stylePreset: manifest.stylePreset || "cinema",
    sceneCount: manifest.scenes.length,
    status,
    progress: isMatchingRender ? renderStatus.progress : 0,
    statusMessage: isMatchingRender ? renderStatus.message || null : null,
    downloadUrl: isMatchingRender ? renderStatus.downloadUrl : null,
    usage: {
      textModel:
        manifest.usage?.textModelUsed || manifest.settings.textModel || "gemini-4-hydrogen",
      imageModels: manifest.usage?.imageModelsUsed || [],
      imageProviders: providers,
      voiceEngine: voiceLabel,
      videoEngine:
        manifest.usage?.videoEngineUsed || manifest.settings.videoEngine,
      executionTarget: manifest.settings.executionTarget,
      lutPreset: manifest.settings.cinematic.lutPreset,
      targetFps: manifest.settings.cinematic.targetFps,
      freeTierOnly:
        typeof manifest.usage?.freeTierOnly === "boolean"
          ? manifest.usage.freeTierOnly
          : manifest.settings.freeKeyOnlyMode,
      scriptCalls: manifest.usage?.scriptCalls ?? 1,
      imageApiCalls: manifest.usage?.imageApiCalls ?? 0,
      flowManualUploads:
        manifest.usage?.flowManualUploads ?? flowKeys.length,
      renderRuns: manifest.usage?.renderRuns ?? (isMatchingRender ? 1 : 0),
      usedGoogleSearchGrounding:
        manifest.usage?.usedGoogleSearchGrounding ?? false,
      lastRenderedAt: manifest.usage?.lastRenderedAt || null,
    },
    cache: {
      manifestCached: true,
      manifestBytes: manifestApproxBytes,
      stillsCachedCount: stillsKeys.length,
      stillsNeededCount: scenesNeedingVisuals,
      stillsBytes: 0,
      flowClipsCachedCount: flowKeys.length,
      flowClipsBytes: 0,
      audioMode: manifest.audio.mode,
      customAudioCached: Boolean(manifest.audio.trackKey),
      audioBytes: 0,
      renderedMp4Cached: Boolean(isMatchingRender && renderStatus.videoReady),
      renderedMp4Bytes: 0,
      charactersCount: manifest.characters?.length || 0,
      totalBytes: manifestApproxBytes,
      fileCount: 1 + stillsKeys.length + flowKeys.length,
      storageSource: "local",
    },
  };
}
