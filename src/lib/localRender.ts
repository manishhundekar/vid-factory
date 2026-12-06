import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { spawn } from "node:child_process";

export const SAFE_JOB_ID_REGEX = /^[a-zA-Z0-9_-]{3,80}$/;
export const SAFE_FILENAME_REGEX = /^[a-zA-Z0-9._-]{1,120}$/;

export const LOCAL_STUDIO_ROOT = path.resolve(process.cwd(), ".local-studio");

export function isLocalRenderEnabled(): boolean {
  return process.env.LOCAL_RENDER?.trim().toLowerCase() === "true";
}

export function assertSafeJobId(jobId: string): string {
  const cleaned = String(jobId || "").trim();
  if (!SAFE_JOB_ID_REGEX.test(cleaned)) {
    throw new Error("Invalid project jobId format.");
  }
  return cleaned;
}

export function sanitizeFilename(filename: string, fallback = "asset.bin"): string {
  const base = path.basename(String(filename || fallback)).replace(
    /[^a-zA-Z0-9._-]/g,
    "_"
  );
  const trimmed = base.replace(/^\.+/, "").slice(0, 100);
  return trimmed && SAFE_FILENAME_REGEX.test(trimmed) ? trimmed : fallback;
}

/**
 * Resolve a path strictly confined within LOCAL_STUDIO_ROOT to prevent path traversal.
 */
export function resolveLocalStudioPath(...segments: string[]): string {
  const resolved = path.resolve(LOCAL_STUDIO_ROOT, ...segments);
  const rootWithSep = LOCAL_STUDIO_ROOT.endsWith(path.sep)
    ? LOCAL_STUDIO_ROOT
    : LOCAL_STUDIO_ROOT + path.sep;
  if (resolved !== LOCAL_STUDIO_ROOT && !resolved.startsWith(rootWithSep)) {
    throw new Error("Path outside local studio workspace is forbidden.");
  }
  return resolved;
}

/**
 * Convert an R2-style storage key (e.g. "jobs/abc/manifest.json" or "renders/abc.mp4")
 * to a safely confined local filesystem path under .local-studio.
 */
export function keyToLocalPath(key: string): string {
  const normalized = String(key || "")
    .replace(/^\/+/, "")
    .replace(/\\/g, "/");
  if (!normalized || normalized.includes("..")) {
    throw new Error("Invalid storage key.");
  }
  const parts = normalized.split("/").filter(Boolean);
  return resolveLocalStudioPath(...parts);
}

export async function ensureLocalDir(dirPath: string): Promise<void> {
  const resolved = path.resolve(dirPath);
  const rootWithSep = LOCAL_STUDIO_ROOT + path.sep;
  if (resolved !== LOCAL_STUDIO_ROOT && !resolved.startsWith(rootWithSep)) {
    throw new Error("Directory outside local studio workspace is forbidden.");
  }
  await fsp.mkdir(resolved, { recursive: true });
}

export async function writeLocalJson(key: string, data: unknown): Promise<string> {
  const target = keyToLocalPath(key);
  await ensureLocalDir(path.dirname(target));
  await fsp.writeFile(target, JSON.stringify(data, null, 2), "utf-8");
  return target;
}

export async function readLocalJson<T>(key: string): Promise<T | null> {
  try {
    const target = keyToLocalPath(key);
    const raw = await fsp.readFile(target, "utf-8");
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export async function writeLocalBuffer(key: string, buf: Buffer): Promise<string> {
  const target = keyToLocalPath(key);
  await ensureLocalDir(path.dirname(target));
  await fsp.writeFile(target, buf);
  return target;
}

export async function localFileExists(key: string): Promise<boolean> {
  try {
    const target = keyToLocalPath(key);
    const stat = await fsp.stat(target);
    return stat.isFile();
  } catch {
    return false;
  }
}

export async function deleteLocalJob(
  jobId: string,
  options: { keepDraft?: boolean } = {}
): Promise<{ deletedCount: number; freedBytes: number }> {
  const safeId = assertSafeJobId(jobId);
  let deletedCount = 0;
  let freedBytes = 0;

  const mp4Path = keyToLocalPath(`renders/${safeId}.mp4`);
  try {
    const st = await fsp.stat(mp4Path);
    if (st.isFile()) {
      freedBytes += st.size;
      await fsp.unlink(mp4Path);
      deletedCount += 1;
    }
  } catch {
    // not present
  }

  if (!options.keepDraft) {
    const jobDir = resolveLocalStudioPath("jobs", safeId);
    try {
      const files = await fsp.readdir(jobDir);
      for (const f of files) {
        const fp = resolveLocalStudioPath("jobs", safeId, f);
        try {
          const st = await fsp.stat(fp);
          if (st.isFile()) {
            freedBytes += st.size;
            deletedCount += 1;
          }
        } catch {
          // ignore
        }
      }
      await fsp.rm(jobDir, { recursive: true, force: true });
    } catch {
      // not present
    }
  }

  return { deletedCount, freedBytes };
}

export async function listLocalJobIds(): Promise<string[]> {
  const ids = new Set<string>();
  try {
    const jobsDir = resolveLocalStudioPath("jobs");
    const entries = await fsp.readdir(jobsDir, { withFileTypes: true });
    for (const e of entries) {
      if (e.isDirectory() && SAFE_JOB_ID_REGEX.test(e.name)) {
        ids.add(e.name);
      }
    }
  } catch {
    // ignore
  }
  try {
    const rendersDir = resolveLocalStudioPath("renders");
    const entries = await fsp.readdir(rendersDir, { withFileTypes: true });
    for (const e of entries) {
      if (e.isFile() && e.name.endsWith(".mp4")) {
        const id = e.name.slice(0, -4);
        if (SAFE_JOB_ID_REGEX.test(id)) ids.add(id);
      }
    }
  } catch {
    // ignore
  }
  return Array.from(ids);
}

/**
 * Trigger the local render worker (replacing GitHub Actions) in a detached background process.
 * Uses spawn with an argument array (shell: false) and strict jobId validation.
 */
export async function triggerLocalRenderWorker(
  jobId: string,
  manifestKey: string
): Promise<{ pid?: number; logPath: string }> {
  const safeId = assertSafeJobId(jobId);
  const workerDir = path.resolve(process.cwd(), "worker");
  const scriptPath = path.resolve(workerDir, "run_local.mjs");

  if (!fs.existsSync(scriptPath)) {
    throw new Error(
      "Local worker script worker/run_local.mjs was not found in this workspace."
    );
  }

  const logPath = resolveLocalStudioPath("jobs", safeId, "render.log");
  await ensureLocalDir(path.dirname(logPath));
  const logFd = fs.openSync(logPath, "a");

  const child = spawn(process.execPath, [scriptPath], {
    cwd: workerDir,
    detached: true,
    shell: false,
    windowsHide: true,
    stdio: ["ignore", logFd, logFd],
    env: {
      ...process.env,
      LOCAL_RENDER: "true",
      LOCAL_STUDIO_DIR: LOCAL_STUDIO_ROOT,
      JOB_ID: safeId,
      MANIFEST_KEY: manifestKey,
    },
  });

  child.on("error", async (err) => {
    await writeLocalJson(`jobs/${safeId}/status.json`, {
      jobId: safeId,
      stage: "failed",
      progress: 0,
      message: `Local render failed to start: ${err.message}`,
      error: err.message,
      updatedAt: new Date().toISOString(),
    }).catch(() => {});
  });

  child.unref();
  fs.closeSync(logFd);

  return { pid: child.pid, logPath };
}
