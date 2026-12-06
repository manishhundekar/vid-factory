import {
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import {
  AdminSettings,
  AdminSettingsSchema,
  DEFAULT_ADMIN_SETTINGS,
} from "./adminSettings";
import { isLocalRenderEnabled, readLocalJson } from "./localRender";

const SETTINGS_KEY = "config/admin-settings.json";

// Cloudflare R2 Free Tier: 10 GB storage/month (decimal GB), 1M Class A ops, 10M Class B ops, $0 egress.
// We enforce a hard safety stop at 9.0 GB (90%) so background video renders never cross 10 GB.
export const R2_FREE_STORAGE_LIMIT_BYTES = 10_000_000_000; // 10.0 GB
export const R2_SOFT_WARN_BYTES = 7_500_000_000; // 7.5 GB (75%)
export const R2_HARD_GUARD_BYTES = 9_000_000_000; // 9.0 GB (90%)

const R2_USAGE_CACHE_TTL_MS = 30_000;
const SAFE_JOB_ID_REGEX = /^[a-zA-Z0-9_-]{3,80}$/;

export type R2AssetKind =
  | "manifest"
  | "status"
  | "still"
  | "flow_clip"
  | "audio"
  | "render"
  | "other";

export interface R2ProjectFile {
  key: string;
  size: number;
  kind: R2AssetKind;
  lastModified: string | null;
}

export interface R2ProjectStorage {
  jobId: string;
  totalBytes: number;
  renderBytes: number;
  stillsBytes: number;
  flowClipsBytes: number;
  audioBytes: number;
  manifestBytes: number;
  hasManifest: boolean;
  hasRenderedMp4: boolean;
  renderKey: string | null;
  stillsCount: number;
  flowClipsCount: number;
  audioCount: number;
  fileCount: number;
  lastModified: string | null;
  files: R2ProjectFile[];
}

export interface R2UsageSummary {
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
  byJob: Record<string, R2ProjectStorage>;
  scannedAt: string;
  fromMemoryCache: boolean;
}

export class R2GuardrailError extends Error {
  public readonly statusCode = 507;
  public readonly usage: R2UsageSummary;

  constructor(message: string, usage: R2UsageSummary) {
    super(message);
    this.name = "R2GuardrailError";
    this.usage = usage;
  }
}

let cachedUsage: { data: R2UsageSummary; expiresAt: number } | null = null;

export function invalidateR2UsageCache(): void {
  cachedUsage = null;
}

export function formatBytesCompact(bytes: number): string {
  if (bytes <= 0) return "0 B";
  if (bytes < 1000) return `${bytes} B`;
  if (bytes < 1_000_000) return `${(bytes / 1000).toFixed(1)} KB`;
  if (bytes < 1_000_000_000) return `${(bytes / 1_000_000).toFixed(2)} MB`;
  return `${(bytes / 1_000_000_000).toFixed(2)} GB`;
}

export function isR2Configured(): boolean {
  // In local machine mode (LOCAL_RENDER=true), strictly use local disk storage and never touch R2.
  if (isLocalRenderEnabled()) {
    return false;
  }
  return Boolean(
    process.env.R2_ACCOUNT_ID &&
      process.env.R2_BUCKET &&
      process.env.R2_ACCESS_KEY_ID &&
      process.env.R2_SECRET_ACCESS_KEY
  );
}

export function getR2Client(): S3Client {
  if (!isR2Configured()) {
    throw new Error(
      "Cloudflare R2 is not configured. Set R2_ACCOUNT_ID, R2_BUCKET, R2_ACCESS_KEY_ID, and R2_SECRET_ACCESS_KEY."
    );
  }
  return new S3Client({
    region: "auto",
    endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: process.env.R2_ACCESS_KEY_ID!,
      secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
    },
  });
}

export async function getAdminSettings(): Promise<{
  settings: AdminSettings;
  persistedInR2: boolean;
}> {
  if (!isR2Configured()) {
    const localSaved = await readLocalJson<AdminSettings>(SETTINGS_KEY);
    if (localSaved) {
      try {
        return {
          settings: AdminSettingsSchema.parse(localSaved),
          persistedInR2: false,
        };
      } catch {
        // fallback to defaults if corrupt
      }
    }
    return { settings: DEFAULT_ADMIN_SETTINGS, persistedInR2: false };
  }
  try {
    const client = getR2Client();
    const res = await client.send(
      new GetObjectCommand({
        Bucket: process.env.R2_BUCKET!,
        Key: SETTINGS_KEY,
      })
    );
    const raw = await res.Body?.transformToString();
    if (!raw) {
      return { settings: DEFAULT_ADMIN_SETTINGS, persistedInR2: true };
    }
    const parsed = AdminSettingsSchema.parse(JSON.parse(raw));
    return { settings: parsed, persistedInR2: true };
  } catch {
    return { settings: DEFAULT_ADMIN_SETTINGS, persistedInR2: false };
  }
}

export async function saveAdminSettings(
  input: AdminSettings
): Promise<AdminSettings> {
  const validated = AdminSettingsSchema.parse({
    ...input,
    zeroExtraAccountMode: true,
    updatedAt: new Date().toISOString(),
  });
  const client = getR2Client();
  await client.send(
    new PutObjectCommand({
      Bucket: process.env.R2_BUCKET!,
      Key: SETTINGS_KEY,
      Body: JSON.stringify(validated, null, 2),
      ContentType: "application/json",
    })
  );
  invalidateR2UsageCache();
  return validated;
}

export async function putJsonToR2(key: string, data: unknown): Promise<void> {
  const client = getR2Client();
  await client.send(
    new PutObjectCommand({
      Bucket: process.env.R2_BUCKET!,
      Key: key,
      Body: JSON.stringify(data, null, 2),
      ContentType: "application/json",
    })
  );
  invalidateR2UsageCache();
}

export async function putBufferToR2(
  key: string,
  buffer: Buffer,
  contentType: string
): Promise<void> {
  const client = getR2Client();
  await client.send(
    new PutObjectCommand({
      Bucket: process.env.R2_BUCKET!,
      Key: key,
      Body: buffer,
      ContentType: contentType,
    })
  );
  invalidateR2UsageCache();
}

export async function getJsonFromR2<T>(key: string): Promise<T | null> {
  if (!isR2Configured()) return null;
  try {
    const client = getR2Client();
    const res = await client.send(
      new GetObjectCommand({
        Bucket: process.env.R2_BUCKET!,
        Key: key,
      })
    );
    const text = await res.Body?.transformToString();
    return text ? (JSON.parse(text) as T) : null;
  } catch {
    return null;
  }
}

export async function objectExistsInR2(key: string): Promise<boolean> {
  if (!isR2Configured()) return false;
  try {
    const client = getR2Client();
    await client.send(
      new HeadObjectCommand({
        Bucket: process.env.R2_BUCKET!,
        Key: key,
      })
    );
    return true;
  } catch {
    return false;
  }
}

export async function createPresignedPutUrl(
  key: string,
  contentType: string
): Promise<string> {
  const client = getR2Client();
  invalidateR2UsageCache();
  return getSignedUrl(
    client,
    new PutObjectCommand({
      Bucket: process.env.R2_BUCKET!,
      Key: key,
      ContentType: contentType,
    }),
    { expiresIn: 900 }
  );
}

export async function createPresignedGetUrl(key: string): Promise<string> {
  if (process.env.R2_PUBLIC_URL) {
    return `${process.env.R2_PUBLIC_URL.replace(/\/$/, "")}/${key}`;
  }
  const client = getR2Client();
  return getSignedUrl(
    client,
    new GetObjectCommand({
      Bucket: process.env.R2_BUCKET!,
      Key: key,
    }),
    { expiresIn: 3600 }
  );
}

function emptyProjectStorage(jobId: string): R2ProjectStorage {
  return {
    jobId,
    totalBytes: 0,
    renderBytes: 0,
    stillsBytes: 0,
    flowClipsBytes: 0,
    audioBytes: 0,
    manifestBytes: 0,
    hasManifest: false,
    hasRenderedMp4: false,
    renderKey: null,
    stillsCount: 0,
    flowClipsCount: 0,
    audioCount: 0,
    fileCount: 0,
    lastModified: null,
    files: [],
  };
}

function classifyJobFile(filename: string): R2AssetKind {
  if (filename === "manifest.json") return "manifest";
  if (filename === "status.json") return "status";
  if (filename.startsWith("imagen_")) return "still";
  if (filename.startsWith("flow_")) return "flow_clip";
  if (filename.startsWith("audio_")) return "audio";
  return "other";
}

export function createUnconfiguredUsageSummary(): R2UsageSummary {
  return {
    configured: false,
    totalBytes: 0,
    totalObjects: 0,
    limitBytes: R2_FREE_STORAGE_LIMIT_BYTES,
    softWarnBytes: R2_SOFT_WARN_BYTES,
    hardGuardBytes: R2_HARD_GUARD_BYTES,
    percentUsed: 0,
    guardStatus: "healthy",
    remainingFreeBytes: R2_FREE_STORAGE_LIMIT_BYTES,
    remainingBeforeGuardBytes: R2_HARD_GUARD_BYTES,
    breakdown: {
      rendersBytes: 0,
      jobsAssetsBytes: 0,
      cacheBytes: 0,
      charactersBytes: 0,
      configBytes: 0,
      otherBytes: 0,
    },
    cacheObjectCount: 0,
    byJob: {},
    scannedAt: new Date().toISOString(),
    fromMemoryCache: false,
  };
}

export async function getR2UsageSummary(
  forceRefresh = false
): Promise<R2UsageSummary> {
  if (!isR2Configured()) {
    return createUnconfiguredUsageSummary();
  }

  if (!forceRefresh && cachedUsage && Date.now() < cachedUsage.expiresAt) {
    return { ...cachedUsage.data, fromMemoryCache: true };
  }

  const client = getR2Client();
  const bucket = process.env.R2_BUCKET!;
  let continuationToken: string | undefined;

  let totalBytes = 0;
  let totalObjects = 0;
  let rendersBytes = 0;
  let jobsAssetsBytes = 0;
  let cacheBytes = 0;
  let charactersBytes = 0;
  let configBytes = 0;
  let otherBytes = 0;
  let cacheObjectCount = 0;

  const byJob: Record<string, R2ProjectStorage> = {};

  let pageGuard = 0;
  do {
    const res = await client.send(
      new ListObjectsV2Command({
        Bucket: bucket,
        MaxKeys: 1000,
        ContinuationToken: continuationToken,
      })
    );

    for (const item of res.Contents || []) {
      const key = item.Key || "";
      const size = item.Size || 0;
      const lastModified = item.LastModified
        ? item.LastModified.toISOString()
        : null;

      totalBytes += size;
      totalObjects += 1;

      if (key.startsWith("renders/")) {
        rendersBytes += size;
        const match = key.match(/^renders\/([^/]+)\.mp4$/i);
        if (match) {
          const jobId = match[1];
          const entry = byJob[jobId] || (byJob[jobId] = emptyProjectStorage(jobId));
          entry.totalBytes += size;
          entry.renderBytes += size;
          entry.hasRenderedMp4 = true;
          entry.renderKey = key;
          entry.fileCount += 1;
          if (!entry.lastModified || (lastModified && lastModified > entry.lastModified)) {
            entry.lastModified = lastModified;
          }
          entry.files.push({ key, size, kind: "render", lastModified });
        }
      } else if (key.startsWith("jobs/")) {
        jobsAssetsBytes += size;
        const parts = key.split("/");
        if (parts.length >= 3 && parts[1] && parts[1] !== "index.json") {
          const jobId = parts[1];
          const filename = parts.slice(2).join("/");
          const kind = classifyJobFile(filename);
          const entry = byJob[jobId] || (byJob[jobId] = emptyProjectStorage(jobId));
          entry.totalBytes += size;
          entry.fileCount += 1;
          if (kind === "manifest") {
            entry.hasManifest = true;
            entry.manifestBytes += size;
          } else if (kind === "still") {
            entry.stillsCount += 1;
            entry.stillsBytes += size;
          } else if (kind === "flow_clip") {
            entry.flowClipsCount += 1;
            entry.flowClipsBytes += size;
          } else if (kind === "audio") {
            entry.audioCount += 1;
            entry.audioBytes += size;
          }
          if (!entry.lastModified || (lastModified && lastModified > entry.lastModified)) {
            entry.lastModified = lastModified;
          }
          entry.files.push({ key, size, kind, lastModified });
        }
      } else if (key.startsWith("cache/")) {
        cacheBytes += size;
        cacheObjectCount += 1;
      } else if (key.startsWith("characters/")) {
        charactersBytes += size;
      } else if (key.startsWith("config/")) {
        configBytes += size;
      } else {
        otherBytes += size;
      }
    }

    continuationToken = res.IsTruncated ? res.NextContinuationToken : undefined;
    pageGuard += 1;
  } while (continuationToken && pageGuard < 25);

  const percentUsed = Number(
    Math.min(100, (totalBytes / R2_FREE_STORAGE_LIMIT_BYTES) * 100).toFixed(2)
  );
  const guardStatus: "healthy" | "warning" | "blocked" =
    totalBytes >= R2_HARD_GUARD_BYTES
      ? "blocked"
      : totalBytes >= R2_SOFT_WARN_BYTES
      ? "warning"
      : "healthy";

  const summary: R2UsageSummary = {
    configured: true,
    totalBytes,
    totalObjects,
    limitBytes: R2_FREE_STORAGE_LIMIT_BYTES,
    softWarnBytes: R2_SOFT_WARN_BYTES,
    hardGuardBytes: R2_HARD_GUARD_BYTES,
    percentUsed,
    guardStatus,
    remainingFreeBytes: Math.max(0, R2_FREE_STORAGE_LIMIT_BYTES - totalBytes),
    remainingBeforeGuardBytes: Math.max(0, R2_HARD_GUARD_BYTES - totalBytes),
    breakdown: {
      rendersBytes,
      jobsAssetsBytes,
      cacheBytes,
      charactersBytes,
      configBytes,
      otherBytes,
    },
    cacheObjectCount,
    byJob,
    scannedAt: new Date().toISOString(),
    fromMemoryCache: false,
  };

  cachedUsage = {
    data: summary,
    expiresAt: Date.now() + R2_USAGE_CACHE_TTL_MS,
  };

  return summary;
}

export async function assertR2WriteAllowed(
  incomingBytes = 0
): Promise<R2UsageSummary | null> {
  if (!isR2Configured()) return null;
  const usage = await getR2UsageSummary(false);
  if (usage.totalBytes + incomingBytes >= R2_HARD_GUARD_BYTES) {
    throw new R2GuardrailError(
      `R2 Free-Tier Guardrail Active (${formatBytesCompact(usage.totalBytes)} / 10.00 GB used, hard stop at 9.00 GB). Open the Projects tab to prune rendered MP4s or delete old projects so you stay within Cloudflare R2's 10 GB free limit.`,
      usage
    );
  }
  return usage;
}

export async function deleteR2Keys(keys: string[]): Promise<number> {
  if (!isR2Configured() || keys.length === 0) return 0;

  // Strict allowlist: never allow deleting config/* or arbitrary keys
  const safeKeys = keys.filter(
    (k) =>
      (k.startsWith("jobs/") && k !== "jobs/index.json") ||
      k.startsWith("renders/") ||
      k.startsWith("cache/")
  );

  if (safeKeys.length === 0) return 0;

  const client = getR2Client();
  const bucket = process.env.R2_BUCKET!;
  let deleted = 0;

  for (let i = 0; i < safeKeys.length; i += 1000) {
    const chunk = safeKeys.slice(i, i + 1000);
    await client.send(
      new DeleteObjectsCommand({
        Bucket: bucket,
        Delete: {
          Objects: chunk.map((Key) => ({ Key })),
          Quiet: true,
        },
      })
    );
    deleted += chunk.length;
  }

  invalidateR2UsageCache();
  return deleted;
}

export async function deleteProjectFromR2(
  jobId: string,
  options: { keepDraft?: boolean } = {}
): Promise<{ deletedCount: number; freedBytes: number }> {
  if (!SAFE_JOB_ID_REGEX.test(jobId)) {
    throw new Error("Invalid project jobId format.");
  }
  if (!isR2Configured()) {
    return { deletedCount: 0, freedBytes: 0 };
  }

  const usage = await getR2UsageSummary(true);
  const projectStorage = usage.byJob[jobId];
  const keysToDelete: string[] = [];
  let freedBytes = 0;

  if (options.keepDraft) {
    // Reclaim bulk storage by removing only the rendered MP4, keeping script + stills reusable!
    const mp4Key = `renders/${jobId}.mp4`;
    const mp4File = projectStorage?.files.find((f) => f.key === mp4Key);
    if (mp4File) {
      keysToDelete.push(mp4File.key);
      freedBytes = mp4File.size;
    } else if (await objectExistsInR2(mp4Key)) {
      keysToDelete.push(mp4Key);
    }
  } else {
    if (projectStorage) {
      for (const f of projectStorage.files) {
        keysToDelete.push(f.key);
        freedBytes += f.size;
      }
    } else {
      // Fallback: check canonical keys directly
      const candidates = [
        `jobs/${jobId}/manifest.json`,
        `jobs/${jobId}/status.json`,
        `renders/${jobId}.mp4`,
      ];
      for (const key of candidates) {
        if (await objectExistsInR2(key)) keysToDelete.push(key);
      }
    }
  }

  const deletedCount = await deleteR2Keys(keysToDelete);

  // If full deletion, also remove from jobs/index.json
  if (!options.keepDraft) {
    const existing =
      (await getJsonFromR2<Array<{ jobId: string }>>("jobs/index.json")) || [];
    const filtered = existing.filter((item) => item.jobId !== jobId);
    if (filtered.length !== existing.length) {
      await putJsonToR2("jobs/index.json", filtered);
    }
  }

  return { deletedCount, freedBytes };
}

export async function clearTrendsCacheInR2(): Promise<{
  deletedCount: number;
  freedBytes: number;
}> {
  if (!isR2Configured()) return { deletedCount: 0, freedBytes: 0 };

  const client = getR2Client();
  const bucket = process.env.R2_BUCKET!;
  const keys: string[] = [];
  let freedBytes = 0;
  let continuationToken: string | undefined;

  do {
    const res = await client.send(
      new ListObjectsV2Command({
        Bucket: bucket,
        Prefix: "cache/",
        MaxKeys: 1000,
        ContinuationToken: continuationToken,
      })
    );
    for (const item of res.Contents || []) {
      if (item.Key) {
        keys.push(item.Key);
        freedBytes += item.Size || 0;
      }
    }
    continuationToken = res.IsTruncated ? res.NextContinuationToken : undefined;
  } while (continuationToken);

  const deletedCount = await deleteR2Keys(keys);
  return { deletedCount, freedBytes };
}

