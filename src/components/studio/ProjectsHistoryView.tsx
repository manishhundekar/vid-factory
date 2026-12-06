"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Database,
  Download,
  Film,
  FolderOpen,
  HardDrive,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  Scissors,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import { getStylePreset, VIDEO_STYLE_PRESETS } from "@/lib/creativeCatalog";
import {
  describeImageProvider,
  formatBytes,
  ProjectHistoryItem,
  R2UsageClientSummary,
} from "@/lib/projectHistory";
import { RenderProgressTracker } from "./RenderProgressTracker";

interface ProjectsHistoryViewProps {
  projects: ProjectHistoryItem[];
  r2Usage: R2UsageClientSummary | null;
  r2Configured: boolean;
  localRenderEnabled?: boolean;
  loading: boolean;
  activeJobId?: string;
  onRefresh: (forceRefresh?: boolean) => void;
  onOpenProject: (jobId: string) => void;
  onDeleteProject: (
    jobId: string,
    storageSource: "r2" | "local"
  ) => Promise<void>;
  onPruneMp4: (jobId: string) => Promise<void>;
  onClearTrendsCache: () => Promise<void>;
  onPruneOldestMp4s: (keepLatest: number) => Promise<void>;
  onNewProject: () => void;
}

function formatDateShort(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function ProjectsHistoryView({
  projects,
  r2Usage,
  r2Configured,
  localRenderEnabled = false,
  loading,
  activeJobId,
  onRefresh,
  onOpenProject,
  onDeleteProject,
  onPruneMp4,
  onClearTrendsCache,
  onPruneOldestMp4s,
  onNewProject,
}: ProjectsHistoryViewProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "all" | "ready" | "draft" | "active"
  >("all");
  const [styleFilter, setStyleFilter] = useState<string>("all");
  const [sortBy, setSortBy] = useState<"newest" | "largest">("newest");

  const [showStorageDetails, setShowStorageDetails] = useState(false);
  const [expandedProjectIds, setExpandedProjectIds] = useState<
    Record<string, boolean>
  >({});

  const [busyActionId, setBusyActionId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [previewProject, setPreviewProject] =
    useState<ProjectHistoryItem | null>(null);
  const [videoPlaybackError, setVideoPlaybackError] = useState<string | null>(
    null
  );

  const activeRenders = useMemo(
    () =>
      projects.filter((p) => p.status === "rendering" || p.status === "queued"),
    [projects]
  );

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = projects.filter((p) => {
      if (statusFilter === "ready" && p.status !== "ready") return false;
      if (statusFilter === "draft" && p.status !== "draft") return false;
      if (
        statusFilter === "active" &&
        p.status !== "rendering" &&
        p.status !== "queued"
      ) {
        return false;
      }
      if (styleFilter !== "all" && p.stylePreset !== styleFilter) return false;
      if (
        q &&
        !p.topicTitle.toLowerCase().includes(q) &&
        !p.jobId.toLowerCase().includes(q) &&
        !p.usage.textModel.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === "largest") {
        return b.cache.totalBytes - a.cache.totalBytes;
      }
      return b.createdAt.localeCompare(a.createdAt);
    });
  }, [projects, searchQuery, statusFilter, styleFilter, sortBy]);

  const counts = useMemo(() => {
    let ready = 0;
    let drafts = 0;
    let active = 0;
    for (const p of projects) {
      if (p.status === "ready") ready += 1;
      else if (p.status === "draft") drafts += 1;
      else if (p.status === "rendering" || p.status === "queued") active += 1;
    }
    return { ready, drafts, active };
  }, [projects]);

  async function runAction(id: string, fn: () => Promise<void>) {
    setBusyActionId(id);
    try {
      await fn();
    } finally {
      setBusyActionId(null);
      setConfirmDeleteId(null);
    }
  }

  function toggleExpanded(jobId: string) {
    setExpandedProjectIds((prev) => ({ ...prev, [jobId]: !prev[jobId] }));
  }

  const localStorageStats = useMemo(() => {
    let totalBytes = 0;
    let rendersBytes = 0;
    let assetsBytes = 0;
    let fileCount = 0;
    for (const p of projects) {
      totalBytes += p.cache.totalBytes || 0;
      rendersBytes += p.cache.renderedMp4Bytes || 0;
      assetsBytes +=
        (p.cache.manifestBytes || 0) +
        (p.cache.stillsBytes || 0) +
        (p.cache.flowClipsBytes || 0) +
        (p.cache.audioBytes || 0);
      fileCount += p.cache.fileCount || 0;
    }
    return { totalBytes, rendersBytes, assetsBytes, fileCount };
  }, [projects]);

  const isPureLocalMode = localRenderEnabled && !r2Configured;

  const percentUsed = r2Usage?.percentUsed ?? 0;
  const guardStatus = r2Usage?.guardStatus ?? "healthy";

  const barColor =
    guardStatus === "blocked"
      ? "bg-red-500"
      : guardStatus === "warning"
      ? "bg-tungsten"
      : "bg-emerald-500";

  return (
    <div className="max-w-[1280px] mx-auto px-3.5 sm:px-6 py-5 sm:py-6 space-y-5">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-4 border-b border-white/[0.07]">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-white">
            Projects
          </h1>
          <p className="text-xs text-[#9ca3af] mt-0.5">
            {projects.length} recent{" "}
            {projects.length === 1 ? "project" : "projects"} · reopen cached
            scripts &amp; visuals at 0 tokens
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onRefresh(true)}
            disabled={loading}
            aria-label="Refresh and sync projects"
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md bg-panel border border-white/15 hover:border-tungsten/60 text-xs font-medium text-[#d1d5db] hover:text-white transition-colors disabled:opacity-50 whitespace-nowrap"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`}
            />
            <span>{loading ? "Syncing..." : "Refresh"}</span>
          </button>
          <button
            type="button"
            onClick={onNewProject}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-md bg-tungsten hover:bg-tungsten-hover text-xs font-display font-bold text-tungsten-ink transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            New Project
          </button>
        </div>
      </div>

      {/* Live Video Generation Tracker (when any job is queued/rendering) */}
      {activeRenders.length > 0 && (
        <section className="space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-white">
              Active Video Generation ({activeRenders.length})
            </span>
            <span className="text-[11px] text-[#8b92a1]">
              Auto-updating live
            </span>
          </div>
          <div className="space-y-2.5">
            {activeRenders.map((job) => (
              <RenderProgressTracker
                key={job.jobId}
                jobId={job.jobId}
                title={job.topicTitle}
                stage={job.status}
                progress={job.progress}
                message={job.statusMessage}
                videoReady={false}
                downloadUrl={job.downloadUrl}
              />
            ))}
          </div>
        </section>
      )}

      {/* Storage Bar: Local Machine Storage when LOCAL_RENDER=true, or R2 Free-Tier Guardrail */}
      {isPureLocalMode ? (
        <section className="rounded-lg bg-panel border border-emerald-500/20 p-3.5 sm:p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 text-xs min-w-0">
              <HardDrive className="w-4 h-4 text-emerald-400 shrink-0" />
              <span className="font-semibold text-white whitespace-nowrap">
                Local Machine Storage
              </span>
              <span className="text-white/20">·</span>
              <span className="text-emerald-300/90 truncate">
                Saving projects, media &amp; renders in{" "}
                <span className="font-mono">.local-studio/</span> (R2 &amp; passcode off)
              </span>
            </div>

            <div className="flex items-center justify-between sm:justify-end gap-3">
              <span className="font-mono tabular-nums text-xs font-semibold text-white">
                {formatBytes(localStorageStats.totalBytes)} used
              </span>
              <button
                type="button"
                onClick={() => setShowStorageDetails((v) => !v)}
                className="inline-flex items-center gap-1 text-[11.5px] text-[#9ca3af] hover:text-white transition-colors whitespace-nowrap"
              >
                {showStorageDetails ? "Hide" : "Manage"}
                {showStorageDetails ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>

          {showStorageDetails && (
            <div className="pt-2.5 border-t border-white/[0.06] space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                <div>
                  <div className="text-[11px] text-[#8b92a1]">Rendered MP4s</div>
                  <div className="font-mono tabular-nums font-semibold text-white mt-0.5">
                    {formatBytes(localStorageStats.rendersBytes)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[#8b92a1]">
                    Reusable Assets
                  </div>
                  <div className="font-mono tabular-nums font-semibold text-white mt-0.5">
                    {formatBytes(localStorageStats.assetsBytes)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[#8b92a1]">Local Files</div>
                  <div className="font-mono tabular-nums font-semibold text-emerald-400 mt-0.5">
                    {localStorageStats.fileCount} files
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#8b92a1]">
                <span>
                  Running purely on your machine with{" "}
                  <strong className="text-white font-mono">GEMINI_API_KEY</strong>{" "}
                  only. No Cloudflare R2 bucket or GitHub Actions required.
                </span>
                <button
                  type="button"
                  disabled={busyActionId !== null || counts.ready <= 5}
                  onClick={() =>
                    void runAction("prune_oldest", () => onPruneOldestMp4s(5))
                  }
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-surface border border-white/10 hover:border-tungsten/60 text-[11.5px] font-medium text-[#d1d5db] disabled:opacity-40"
                >
                  {busyActionId === "prune_oldest" ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Scissors className="w-3 h-3 text-tungsten" />
                  )}
                  Prune Old MP4s (Keep 5)
                </button>
              </div>
            </div>
          )}
        </section>
      ) : (
        <section className="rounded-lg bg-panel border border-white/[0.08] p-3.5 sm:p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 text-xs min-w-0">
              <HardDrive className="w-4 h-4 text-tungsten shrink-0" />
              <span className="font-semibold text-white whitespace-nowrap">
                R2 Free Tier
              </span>
              <span className="text-white/20">·</span>
              {!r2Configured ? (
                <span className="text-[#9ca3af] truncate">
                  Local cache mode (R2 not configured)
                </span>
              ) : guardStatus === "blocked" ? (
                <span className="inline-flex items-center gap-1 text-red-400 font-medium truncate">
                  <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                  Uploads paused at 9.0 GB limit
                </span>
              ) : guardStatus === "warning" ? (
                <span className="inline-flex items-center gap-1 text-tungsten font-medium truncate">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  Approaching 10 GB cap
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-emerald-400 truncate">
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                  Safe under 10 GB free cap
                </span>
              )}
            </div>

            <div className="flex items-center justify-between sm:justify-end gap-3">
              <span className="font-mono tabular-nums text-xs font-semibold text-white">
                {r2Configured && r2Usage
                  ? `${formatBytes(r2Usage.totalBytes)} / 10 GB (${percentUsed.toFixed(1)}%)`
                  : "0 B / 10 GB"}
              </span>
              <button
                type="button"
                onClick={() => setShowStorageDetails((v) => !v)}
                className="inline-flex items-center gap-1 text-[11.5px] text-[#9ca3af] hover:text-white transition-colors whitespace-nowrap"
              >
                {showStorageDetails ? "Hide" : "Manage"}
                {showStorageDetails ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>

          {/* Thin Guardrail Bar */}
          <div className="relative h-2 w-full rounded bg-canvas overflow-hidden border border-white/[0.06]">
            <div
              className={`h-full transition-all duration-300 ${barColor}`}
              style={{
                width: `${Math.max(
                  percentUsed > 0 ? 1 : 0,
                  Math.min(100, percentUsed)
                )}%`,
              }}
            />
            <div
              className="absolute top-0 bottom-0 w-px bg-tungsten/80"
              style={{ left: "75%" }}
              title="75% Warning (7.5 GB)"
            />
            <div
              className="absolute top-0 bottom-0 w-px bg-red-500"
              style={{ left: "90%" }}
              title="90% Hard Upload Stop (9.0 GB)"
            />
          </div>

          {showStorageDetails && (
            <div className="pt-2.5 border-t border-white/[0.06] space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                <div>
                  <div className="text-[11px] text-[#8b92a1]">Rendered MP4s</div>
                  <div className="font-mono tabular-nums font-semibold text-white mt-0.5">
                    {formatBytes(r2Usage?.breakdown.rendersBytes || 0)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[#8b92a1]">
                    Reusable Assets
                  </div>
                  <div className="font-mono tabular-nums font-semibold text-white mt-0.5">
                    {formatBytes(r2Usage?.breakdown.jobsAssetsBytes || 0)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[#8b92a1]">Trends Cache</div>
                  <div className="font-mono tabular-nums font-semibold text-white mt-0.5">
                    {formatBytes(r2Usage?.breakdown.cacheBytes || 0)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[#8b92a1]">
                    Headroom to Auto-Stop
                  </div>
                  <div className="font-mono tabular-nums font-semibold text-emerald-400 mt-0.5">
                    {formatBytes(r2Usage?.remainingBeforeGuardBytes || 0)}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#8b92a1]">
                <span>
                  Hard write guardrail stops uploads/renders at{" "}
                  <strong className="text-white font-mono">9.0 GB</strong> to keep
                  a 1 GB safety buffer under R2&apos;s 10 GB free tier.
                </span>
                {r2Configured && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={
                        busyActionId !== null ||
                        (r2Usage?.cacheObjectCount ?? 0) === 0
                      }
                      onClick={() =>
                        void runAction("clear_cache", onClearTrendsCache)
                      }
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-surface border border-white/10 hover:border-white/25 text-[11.5px] font-medium text-[#d1d5db] disabled:opacity-40"
                    >
                      {busyActionId === "clear_cache" ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Database className="w-3 h-3" />
                      )}
                      Clear Cache
                    </button>
                    <button
                      type="button"
                      disabled={busyActionId !== null || counts.ready <= 5}
                      onClick={() =>
                        void runAction("prune_oldest", () =>
                          onPruneOldestMp4s(5)
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-surface border border-white/10 hover:border-tungsten/60 text-[11.5px] font-medium text-[#d1d5db] disabled:opacity-40"
                    >
                      {busyActionId === "prune_oldest" ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Scissors className="w-3 h-3 text-tungsten" />
                      )}
                      Prune Old MP4s (Keep 5)
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Filter & Search Bar (Mobile-First) */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
          {(
            [
              ["all", `All (${projects.length})`],
              ["ready", `Completed (${counts.ready})`],
              ["active", `Generating (${counts.active})`],
              ["draft", `Drafts (${counts.drafts})`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setStatusFilter(id)}
              className={`px-3 py-1.5 rounded-md border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                statusFilter === id
                  ? "bg-surface border-tungsten/70 text-white"
                  : "bg-panel border-white/[0.08] text-[#9ca3af] hover:text-white"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <div className="relative flex-1 sm:w-52">
            <Search className="w-3.5 h-3.5 text-[#7c8392] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search projects..."
              className="pl-8 pr-3 py-1.5 w-full rounded-md bg-panel border border-white/10 text-xs text-white placeholder:text-[#6b7280] focus:outline-none focus:border-tungsten"
            />
          </div>

          <div className="grid grid-cols-2 sm:flex items-center gap-2">
            <select
              value={styleFilter}
              onChange={(e) => setStyleFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-md bg-panel border border-white/10 text-xs text-[#d1d5db] focus:outline-none focus:border-tungsten"
            >
              <option value="all">All Styles</option>
              {VIDEO_STYLE_PRESETS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.shortLabel}
                </option>
              ))}
            </select>

            <select
              value={sortBy}
              onChange={(e) =>
                setSortBy(e.target.value as "newest" | "largest")
              }
              className="px-2.5 py-1.5 rounded-md bg-panel border border-white/10 text-xs text-[#d1d5db] focus:outline-none focus:border-tungsten"
            >
              <option value="newest">Newest</option>
              <option value="largest">Largest</option>
            </select>
          </div>
        </div>
      </div>

      {/* Project List */}
      {loading && projects.length === 0 ? (
        <div className="rounded-lg bg-panel border border-white/[0.08] py-16 flex flex-col items-center justify-center gap-2 text-xs text-[#9ca3af]">
          <Loader2 className="w-5 h-5 animate-spin text-tungsten" />
          <span>Loading your video projects...</span>
        </div>
      ) : filteredProjects.length === 0 ? (
        <div className="rounded-lg bg-panel border border-white/[0.08] py-14 px-6 text-center space-y-3">
          <Film className="w-7 h-7 text-[#6b7280] mx-auto" />
          <div className="space-y-1">
            <h2 className="font-display text-base font-semibold text-white">
              {projects.length === 0
                ? "No projects yet"
                : "No matching projects"}
            </h2>
            <p className="text-xs text-[#8b92a1] max-w-md mx-auto">
              {projects.length === 0
                ? "Create your first video by discovering trending India stories or writing your own script."
                : "Try clearing your search or status filter."}
            </p>
          </div>
          {projects.length === 0 && (
            <button
              type="button"
              onClick={onNewProject}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-tungsten hover:bg-tungsten-hover text-xs font-display font-bold text-tungsten-ink transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              New Project
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {filteredProjects.map((project) => {
            const styleMeta = getStylePreset(project.stylePreset);
            const isCurrent = activeJobId === project.jobId;
            const isConfirmingDelete = confirmDeleteId === project.jobId;
            const isExpanded = Boolean(expandedProjectIds[project.jobId]);
            const isRowBusy =
              busyActionId === `del_${project.jobId}` ||
              busyActionId === `prune_${project.jobId}`;

            const statusColor =
              project.status === "ready"
                ? "text-emerald-400"
                : project.status === "failed"
                ? "text-red-400"
                : project.status === "rendering" || project.status === "queued"
                ? "text-tungsten"
                : "text-[#9ca3af]";

            const statusLabel =
              project.status === "ready"
                ? "MP4 Ready"
                : project.status === "failed"
                ? "Render Failed"
                : project.status === "rendering"
                ? `Generating ${project.progress}%`
                : project.status === "queued"
                ? "Queued"
                : "Draft";

            const visualPipelineLabel =
              project.usage.imageModels.length > 0
                ? project.usage.imageModels.join(", ")
                : project.usage.imageProviders
                    .map(describeImageProvider)
                    .join(" + ");

            const downloadHref = project.downloadUrl
              ? `${project.downloadUrl}${
                  project.downloadUrl.includes("?") ? "&" : "?"
                }download=1`
              : null;

            return (
              <article
                key={project.jobId}
                className={`rounded-lg bg-panel border transition-colors ${
                  isCurrent
                    ? "border-tungsten/60"
                    : "border-white/[0.08] hover:border-white/15"
                }`}
              >
                {/* Primary Card Body */}
                <div className="p-3.5 sm:p-4 space-y-3">
                  <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      <h3 className="font-display text-sm sm:text-[15px] font-bold text-white leading-snug break-words">
                        {project.topicTitle}
                      </h3>

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px] text-[#8b92a1]">
                        <span className={`font-semibold ${statusColor}`}>
                          {statusLabel}
                        </span>
                        <span className="text-white/20">·</span>
                        <span className="text-[#d1d5db]">
                          {styleMeta.shortLabel}
                        </span>
                        <span className="text-white/20">·</span>
                        <span className="font-mono tabular-nums">
                          {project.sceneCount} scenes
                        </span>
                        <span className="text-white/20">·</span>
                        <span className="font-mono tabular-nums text-white">
                          {formatBytes(project.cache.totalBytes)}
                        </span>
                        <span className="text-white/20">·</span>
                        <span className="font-mono tabular-nums">
                          {formatDateShort(project.createdAt)}
                        </span>
                      </div>

                      {/* Concise inline model + cache summary */}
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[#7c8392] pt-0.5">
                        <span className="font-mono text-[#a1a7b3]">
                          {project.usage.textModel}
                        </span>
                        <span>·</span>
                        <span>{project.usage.videoEngine}</span>
                        <span>·</span>
                        <span>
                          Cached:{" "}
                          <strong className="text-[#d1d5db] font-mono tabular-nums">
                            {project.cache.stillsCachedCount}/
                            {project.cache.stillsNeededCount}
                          </strong>{" "}
                          stills
                          {project.cache.flowClipsCachedCount > 0
                            ? `, ${project.cache.flowClipsCachedCount} clips`
                            : ""}
                        </span>
                        <button
                          type="button"
                          onClick={() => toggleExpanded(project.jobId)}
                          className="inline-flex items-center gap-0.5 text-tungsten hover:underline ml-1"
                        >
                          {isExpanded ? "Hide usage" : "Usage & cache"}
                          {isExpanded ? (
                            <ChevronUp className="w-3 h-3" />
                          ) : (
                            <ChevronDown className="w-3 h-3" />
                          )}
                        </button>
                      </div>
                    </div>

                    {/* Action Buttons (Mobile Friendly) */}
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onOpenProject(project.jobId)}
                        disabled={isRowBusy}
                        className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 rounded-md bg-surface border border-white/15 hover:border-tungsten text-xs font-semibold text-white transition-colors"
                      >
                        <FolderOpen className="w-3.5 h-3.5 text-tungsten" />
                        Open
                      </button>

                      {project.downloadUrl && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setVideoPlaybackError(null);
                              setPreviewProject(project);
                            }}
                            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white transition-colors"
                          >
                            <Play className="w-3.5 h-3.5" />
                            Watch
                          </button>
                          {downloadHref && (
                            <a
                              href={downloadHref}
                              download={`${project.jobId}.mp4`}
                              className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 sm:py-1.5 rounded-md bg-panel border border-white/15 hover:border-white/30 text-xs font-medium text-[#d1d5db] transition-colors"
                            >
                              <Download className="w-3.5 h-3.5" />
                              MP4
                            </a>
                          )}
                        </>
                      )}

                      {project.cache.renderedMp4Cached &&
                        (project.cache.storageSource === "r2" ||
                          localRenderEnabled) && (
                          <button
                            type="button"
                            disabled={isRowBusy}
                            onClick={() =>
                              void runAction(`prune_${project.jobId}`, () =>
                                onPruneMp4(project.jobId)
                              )
                            }
                            title="Delete only the heavy MP4 render while keeping storyboard & stills cached."
                            className="inline-flex items-center gap-1 px-2.5 py-2 sm:py-1.5 rounded-md bg-panel border border-white/10 hover:border-tungsten/60 text-xs text-[#a1a7b3] hover:text-white transition-colors"
                          >
                            {busyActionId === `prune_${project.jobId}` ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Scissors className="w-3.5 h-3.5" />
                            )}
                            <span className="hidden sm:inline">Prune MP4</span>
                          </button>
                        )}

                      {isConfirmingDelete ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={isRowBusy}
                            onClick={() =>
                              void runAction(`del_${project.jobId}`, () =>
                                onDeleteProject(
                                  project.jobId,
                                  project.cache.storageSource
                                )
                              )
                            }
                            className="px-2.5 py-2 sm:py-1.5 rounded-md bg-red-600 hover:bg-red-500 text-xs font-semibold text-white"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-2 sm:py-1.5 rounded-md bg-surface text-xs text-[#9ca3af] hover:text-white"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={isRowBusy}
                          onClick={() => setConfirmDeleteId(project.jobId)}
                          aria-label="Delete project"
                          className="p-2 sm:p-1.5 rounded-md text-[#7c8392] hover:text-red-400 hover:bg-red-500/10 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Inline Live Progress Bar when Rendering */}
                  {(project.status === "rendering" ||
                    project.status === "queued") && (
                    <RenderProgressTracker
                      jobId={project.jobId}
                      stage={project.status}
                      progress={project.progress}
                      message={project.statusMessage}
                      videoReady={false}
                      downloadUrl={null}
                      compact
                    />
                  )}
                </div>

                {/* Expandable Models Used + Reusable Cache Details */}
                {isExpanded && (
                  <div className="border-t border-white/[0.06] px-3.5 sm:px-4 py-3 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs bg-canvas/40">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.08em] text-[#7c8392] font-semibold">
                        <span>Models &amp; API Usage</span>
                        <span
                          className={
                            project.usage.freeTierOnly
                              ? "text-emerald-400 normal-case tracking-normal font-medium"
                              : "text-tungsten normal-case tracking-normal font-medium"
                          }
                        >
                          {project.usage.freeTierOnly
                            ? "Free Tier"
                            : "Paid API"}
                        </span>
                      </div>
                      <div className="space-y-1 text-[11.5px]">
                        <div>
                          <span className="text-[#7c8392]">Script LLM: </span>
                          <span className="font-mono text-white">
                            {project.usage.textModel}
                          </span>{" "}
                          <span className="text-[#6b7280] font-mono">
                            ({project.usage.scriptCalls}x)
                          </span>
                        </div>
                        <div>
                          <span className="text-[#7c8392]">Visuals: </span>
                          <span className="text-[#d1d5db]">
                            {visualPipelineLabel}
                          </span>
                          {project.usage.imageApiCalls > 0 && (
                            <span className="text-[#6b7280] font-mono ml-1">
                              ({project.usage.imageApiCalls} API)
                            </span>
                          )}
                        </div>
                        <div>
                          <span className="text-[#7c8392]">Voice TTS: </span>
                          <span className="text-[#d1d5db]">
                            {project.usage.voiceEngine}
                          </span>
                        </div>
                        <div>
                          <span className="text-[#7c8392]">Engine: </span>
                          <span className="text-[#d1d5db]">
                            {project.usage.videoEngine} ·{" "}
                            {project.usage.lutPreset} · {project.usage.targetFps}
                            fps
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-1.5 md:border-l md:border-white/[0.06] md:pl-4">
                      <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.08em] text-[#7c8392] font-semibold">
                        <span>Cached for 0-Token Reuse</span>
                        <span className="font-mono text-[#9ca3af] normal-case tracking-normal font-normal">
                          {project.cache.fileCount} files ·{" "}
                          {formatBytes(project.cache.totalBytes)}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11.5px]">
                        <div className="flex items-center gap-1.5">
                          <Check
                            className={`w-3.5 h-3.5 shrink-0 ${
                              project.cache.manifestCached
                                ? "text-emerald-400"
                                : "text-white/15"
                            }`}
                          />
                          <span className="text-[#d1d5db] truncate">
                            Script JSON{" "}
                            {project.cache.manifestBytes > 0 &&
                              `(${formatBytes(project.cache.manifestBytes)})`}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Check
                            className={`w-3.5 h-3.5 shrink-0 ${
                              project.cache.stillsCachedCount > 0
                                ? "text-emerald-400"
                                : "text-white/15"
                            }`}
                          />
                          <span className="text-[#d1d5db] truncate">
                            Stills {project.cache.stillsCachedCount}/
                            {project.cache.stillsNeededCount}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Check
                            className={`w-3.5 h-3.5 shrink-0 ${
                              project.cache.flowClipsCachedCount > 0
                                ? "text-emerald-400"
                                : "text-white/15"
                            }`}
                          />
                          <span className="text-[#d1d5db] truncate">
                            Flow Clips ({project.cache.flowClipsCachedCount})
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Check
                            className={`w-3.5 h-3.5 shrink-0 ${
                              project.cache.renderedMp4Cached
                                ? "text-emerald-400"
                                : "text-white/15"
                            }`}
                          />
                          <span className="text-[#d1d5db] truncate">
                            {project.cache.renderedMp4Cached
                              ? `MP4 (${formatBytes(
                                  project.cache.renderedMp4Bytes
                                )})`
                              : "MP4 not cached"}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {project.status === "failed" && project.statusMessage && (
                  <div className="border-t border-red-500/25 bg-red-500/[0.06] px-4 py-2 text-[11.5px] text-red-300">
                    Worker error: {project.statusMessage}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Inline 9:16 Video Preview Modal (Same-Origin Streaming Proxy — Mobile Friendly) */}
      {previewProject && previewProject.downloadUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
          onClick={() => setPreviewProject(null)}
        >
          <div
            className="w-full max-w-sm rounded-lg bg-panel border border-white/15 overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-white/[0.08] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="font-display text-sm font-bold text-white truncate">
                  {previewProject.topicTitle}
                </h3>
                <p className="text-[11px] font-mono text-[#8b92a1]">
                  {formatBytes(previewProject.cache.renderedMp4Bytes)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewProject(null)}
                aria-label="Close video preview"
                className="p-1.5 rounded-md text-[#9ca3af] hover:text-white hover:bg-surface"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-black flex flex-col items-center justify-center p-3">
              {videoPlaybackError ? (
                <div className="py-12 px-4 text-center space-y-2 text-xs text-red-300">
                  <p>{videoPlaybackError}</p>
                  <p className="text-[#8b92a1]">
                    Try downloading the MP4 directly below.
                  </p>
                </div>
              ) : (
                <video
                  key={previewProject.downloadUrl}
                  src={previewProject.downloadUrl}
                  controls
                  playsInline
                  preload="metadata"
                  onError={() =>
                    setVideoPlaybackError(
                      "Could not stream video in this browser."
                    )
                  }
                  className="max-h-[65dvh] w-auto rounded aspect-[9/16] bg-black"
                />
              )}
            </div>

            <div className="px-4 py-3 border-t border-white/[0.08] flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  const id = previewProject.jobId;
                  setPreviewProject(null);
                  onOpenProject(id);
                }}
                className="px-3 py-2 rounded-md bg-surface border border-white/15 hover:border-tungsten text-xs font-semibold text-white"
              >
                Open Editor
              </button>
              <a
                href={`${previewProject.downloadUrl}?download=1`}
                download={`${previewProject.jobId}.mp4`}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-tungsten hover:bg-tungsten-hover text-xs font-display font-bold text-tungsten-ink"
              >
                <Download className="w-3.5 h-3.5" />
                Download MP4
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
