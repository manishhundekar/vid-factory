"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  Database,
  Download,
  Film,
  FolderOpen,
  HardDrive,
  Loader2,
  Play,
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

interface ProjectsHistoryViewProps {
  projects: ProjectHistoryItem[];
  r2Usage: R2UsageClientSummary | null;
  r2Configured: boolean;
  loading: boolean;
  activeJobId?: string;
  onRefresh: (forceRefresh?: boolean) => void;
  onOpenProject: (jobId: string) => void;
  onDeleteProject: (jobId: string, storageSource: "r2" | "local") => Promise<void>;
  onPruneMp4: (jobId: string) => Promise<void>;
  onClearTrendsCache: () => Promise<void>;
  onPruneOldestMp4s: (keepLatest: number) => Promise<void>;
  onCreateNew: () => void;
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
  loading,
  activeJobId,
  onRefresh,
  onOpenProject,
  onDeleteProject,
  onPruneMp4,
  onClearTrendsCache,
  onPruneOldestMp4s,
  onCreateNew,
}: ProjectsHistoryViewProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "all" | "ready" | "draft" | "active"
  >("all");
  const [styleFilter, setStyleFilter] = useState<string>("all");
  const [sortBy, setSortBy] = useState<"newest" | "largest">("newest");

  const [busyActionId, setBusyActionId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [previewProject, setPreviewProject] =
    useState<ProjectHistoryItem | null>(null);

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
    let totalCachedStills = 0;
    let totalCachedFlow = 0;
    for (const p of projects) {
      if (p.status === "ready") ready += 1;
      else if (p.status === "draft") drafts += 1;
      else if (p.status === "rendering" || p.status === "queued") active += 1;
      totalCachedStills += p.cache.stillsCachedCount;
      totalCachedFlow += p.cache.flowClipsCachedCount;
    }
    return { ready, drafts, active, totalCachedStills, totalCachedFlow };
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

  const percentUsed = r2Usage?.percentUsed ?? 0;
  const guardStatus = r2Usage?.guardStatus ?? "healthy";

  const barColor =
    guardStatus === "blocked"
      ? "bg-red-500"
      : guardStatus === "warning"
      ? "bg-tungsten"
      : "bg-emerald-500";

  return (
    <div className="max-w-[1440px] mx-auto px-5 py-6 space-y-6">
      {/* Header Row */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/[0.07] pb-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-tungsten">
            Projects &amp; Storage Control
          </p>
          <h1 className="font-display text-2xl font-bold tracking-tight text-white mt-0.5">
            Video History, Model Usage &amp; R2 Free-Tier Guardrails
          </h1>
          <p className="text-xs text-[#a1a7b3] mt-1">
            Inspect every video render, see exact Gemini / TTS / visual models
            used, reopen cached assets at 0 tokens, and stay safely under
            Cloudflare R2&apos;s 10 GB free cap.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => onRefresh(true)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-panel border border-white/15 hover:border-white/30 text-xs font-medium text-[#d1d5db] transition-colors disabled:opacity-50"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`}
            />
            Scan R2 Storage
          </button>
          <button
            type="button"
            onClick={onCreateNew}
            className="px-3.5 py-2 rounded-md bg-tungsten hover:bg-tungsten-hover text-xs font-display font-bold text-tungsten-ink transition-colors"
          >
            New Video Project
          </button>
        </div>
      </div>

      {/* Section 1: Cloudflare R2 Free-Tier Guardrail Control Panel */}
      <section className="rounded-lg bg-panel border border-white/[0.08] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold text-white">
              <HardDrive className="w-4 h-4 text-tungsten" />
              <span>Cloudflare R2 Free-Tier Guardrail</span>
              <span className="text-white/20">·</span>
              {!r2Configured ? (
                <span className="text-[#a1a7b3] font-normal">
                  Local Browser Mode (R2 env vars not connected yet)
                </span>
              ) : guardStatus === "blocked" ? (
                <span className="inline-flex items-center gap-1 text-red-400">
                  <ShieldAlert className="w-3.5 h-3.5" />
                  Guardrail Triggered — New Uploads &amp; Renders Paused at 9.0
                  GB
                </span>
              ) : guardStatus === "warning" ? (
                <span className="inline-flex items-center gap-1 text-tungsten">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Approaching Free Limit (&gt;75% of 10 GB)
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-emerald-400">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Safe · Within 10 GB Free Tier
                </span>
              )}
            </div>
            <p className="text-[11.5px] text-[#8b92a1]">
              Free cap: <span className="font-mono text-[#d1d5db]">10.00 GB</span>{" "}
              storage/mo ·{" "}
              <span className="font-mono text-[#d1d5db]">1M</span> Class A
              writes/mo ·{" "}
              <span className="font-mono text-[#d1d5db]">10M</span> Class B
              reads/mo · <span className="font-mono text-emerald-400">$0</span>{" "}
              egress. Hard write block activates at{" "}
              <span className="font-mono text-white">9.00 GB</span> (1 GB safety
              buffer).
            </p>
          </div>

          <div className="text-right">
            <div className="font-mono tabular-nums text-lg font-bold text-white">
              {r2Configured && r2Usage
                ? `${formatBytes(r2Usage.totalBytes)} / 10.00 GB`
                : "0 B / 10.00 GB"}
            </div>
            <div className="font-mono tabular-nums text-[11px] text-[#8b92a1]">
              {r2Configured && r2Usage
                ? `${percentUsed.toFixed(2)}% used · ${formatBytes(
                    r2Usage.remainingBeforeGuardBytes
                  )} until 9.0 GB stop · ${r2Usage.totalObjects} objects`
                : `${projects.length} local projects tracked`}
            </div>
          </div>
        </div>

        {/* Storage Meter with 75% Warn & 90% Hard Stop Markers */}
        <div className="space-y-1.5">
          <div className="relative h-2.5 w-full rounded bg-canvas overflow-hidden border border-white/[0.06]">
            <div
              className={`h-full transition-all duration-300 ${barColor}`}
              style={{
                width: `${Math.max(
                  percentUsed > 0 ? 1 : 0,
                  Math.min(100, percentUsed)
                )}%`,
              }}
            />
            {/* 75% Soft Warning Marker */}
            <div
              className="absolute top-0 bottom-0 w-px bg-tungsten/80"
              style={{ left: "75%" }}
              title="75% Warning Threshold (7.5 GB)"
            />
            {/* 90% Hard Guardrail Stop Marker */}
            <div
              className="absolute top-0 bottom-0 w-px bg-red-500"
              style={{ left: "90%" }}
              title="90% Hard Upload Guardrail (9.0 GB)"
            />
          </div>
          <div className="flex items-center justify-between text-[10.5px] font-mono tabular-nums text-[#7c8392]">
            <span>0 GB</span>
            <span className="text-tungsten/80">7.5 GB Warn</span>
            <span className="text-red-400">9.0 GB Auto-Stop</span>
            <span>10.0 GB Free Cap</span>
          </div>
        </div>

        {/* Storage Breakdown + One-Click Guardrail Actions */}
        <div className="pt-3 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
            <div>
              <span className="text-[#8b92a1]">Rendered MP4s: </span>
              <span className="font-mono tabular-nums font-semibold text-white">
                {formatBytes(r2Usage?.breakdown.rendersBytes || 0)}
              </span>
            </div>
            <div>
              <span className="text-[#8b92a1]">Reusable Stills &amp; Scripts: </span>
              <span className="font-mono tabular-nums font-semibold text-white">
                {formatBytes(r2Usage?.breakdown.jobsAssetsBytes || 0)}
              </span>
            </div>
            <div>
              <span className="text-[#8b92a1]">Trends Cache: </span>
              <span className="font-mono tabular-nums font-semibold text-white">
                {formatBytes(r2Usage?.breakdown.cacheBytes || 0)}
              </span>
              {r2Usage && r2Usage.cacheObjectCount > 0 && (
                <span className="text-[#6b7280] font-mono ml-1">
                  ({r2Usage.cacheObjectCount})
                </span>
              )}
            </div>
            <div>
              <span className="text-[#8b92a1]">Characters: </span>
              <span className="font-mono tabular-nums font-semibold text-white">
                {formatBytes(r2Usage?.breakdown.charactersBytes || 0)}
              </span>
            </div>
          </div>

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
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-surface border border-white/10 hover:border-white/25 text-[11.5px] font-medium text-[#d1d5db] disabled:opacity-40 transition-colors"
              >
                {busyActionId === "clear_cache" ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Database className="w-3 h-3 text-[#9ca3af]" />
                )}
                Clear Trends Cache
              </button>

              <button
                type="button"
                disabled={busyActionId !== null || counts.ready <= 5}
                onClick={() =>
                  void runAction("prune_oldest", () => onPruneOldestMp4s(5))
                }
                title="Deletes final MP4 files older than the 5 most recent renders while keeping every script, still, and Flow clip cached for 0-token reuse."
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-surface border border-white/10 hover:border-tungsten/60 text-[11.5px] font-medium text-[#d1d5db] disabled:opacity-40 transition-colors"
              >
                {busyActionId === "prune_oldest" ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Scissors className="w-3 h-3 text-tungsten" />
                )}
                Prune Old MP4s (Keep 5 + All Drafts)
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Section 2: Compact Summary & Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {(
            [
              ["all", `All (${projects.length})`],
              ["ready", `Rendered MP4 (${counts.ready})`],
              ["draft", `Reusable Drafts (${counts.drafts})`],
              ["active", `Rendering (${counts.active})`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setStatusFilter(id)}
              className={`px-3 py-1.5 rounded-md border text-xs font-medium transition-colors ${
                statusFilter === id
                  ? "bg-surface border-tungsten/70 text-white"
                  : "bg-panel border-white/[0.08] text-[#9ca3af] hover:text-white"
              }`}
            >
              {label}
            </button>
          ))}
          <span className="ml-2 text-[11.5px] text-[#7c8392] hidden md:inline">
            Cached reuse pool:{" "}
            <span className="font-mono tabular-nums text-[#d1d5db]">
              {counts.totalCachedStills}
            </span>{" "}
            stills ·{" "}
            <span className="font-mono tabular-nums text-[#d1d5db]">
              {counts.totalCachedFlow}
            </span>{" "}
            Flow clips
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#7c8392] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search title, job ID, model..."
              className="pl-8 pr-3 py-1.5 w-56 rounded-md bg-panel border border-white/10 text-xs text-white placeholder:text-[#6b7280] focus:outline-none focus:border-tungsten"
            />
          </div>

          <select
            value={styleFilter}
            onChange={(e) => setStyleFilter(e.target.value)}
            className="px-2.5 py-1.5 rounded-md bg-panel border border-white/10 text-xs text-[#d1d5db] focus:outline-none focus:border-tungsten"
          >
            <option value="all">All Styles</option>
            {VIDEO_STYLE_PRESETS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as "newest" | "largest")}
            className="px-2.5 py-1.5 rounded-md bg-panel border border-white/10 text-xs text-[#d1d5db] focus:outline-none focus:border-tungsten"
          >
            <option value="newest">Newest First</option>
            <option value="largest">Largest Storage First</option>
          </select>
        </div>
      </div>

      {/* Section 3: Project History List */}
      {loading && projects.length === 0 ? (
        <div className="rounded-lg bg-panel border border-white/[0.08] py-16 flex flex-col items-center justify-center gap-2 text-xs text-[#9ca3af]">
          <Loader2 className="w-5 h-5 animate-spin text-tungsten" />
          <span>Scanning Cloudflare R2 project history and cached assets...</span>
        </div>
      ) : filteredProjects.length === 0 ? (
        <div className="rounded-lg bg-panel border border-white/[0.08] py-14 px-6 text-center space-y-3">
          <Film className="w-7 h-7 text-[#6b7280] mx-auto" />
          <div className="space-y-1">
            <h2 className="font-display text-base font-semibold text-white">
              {projects.length === 0
                ? "No Video Projects Saved Yet"
                : "No Projects Match Current Filters"}
            </h2>
            <p className="text-xs text-[#8b92a1] max-w-md mx-auto">
              {projects.length === 0
                ? "Generate your first storyboard in Director Studio. Every script, scene still, Flow clip, model choice, and final MP4 will appear here with 0-token reuse tracking."
                : "Try clearing the search query or switching status/style filters."}
            </p>
          </div>
          {projects.length === 0 && (
            <button
              type="button"
              onClick={onCreateNew}
              className="px-4 py-2 rounded-md bg-tungsten hover:bg-tungsten-hover text-xs font-display font-bold text-tungsten-ink transition-colors"
            >
              Create First Video
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {filteredProjects.map((project) => {
            const styleMeta = getStylePreset(project.stylePreset);
            const isCurrent = activeJobId === project.jobId;
            const isConfirmingDelete = confirmDeleteId === project.jobId;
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
                ? `Rendering ${project.progress}%`
                : project.status === "queued"
                ? "Queued on Worker"
                : "Draft Cached";

            const visualPipelineLabel =
              project.usage.imageModels.length > 0
                ? project.usage.imageModels.join(", ")
                : project.usage.imageProviders
                    .map(describeImageProvider)
                    .join(" + ");

            return (
              <article
                key={project.jobId}
                className={`rounded-lg bg-panel border transition-colors ${
                  isCurrent
                    ? "border-tungsten/60"
                    : "border-white/[0.08] hover:border-white/15"
                }`}
              >
                {/* Row Top Header */}
                <div className="p-4 flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <h3 className="font-display text-[15px] font-bold text-white leading-snug">
                        {project.topicTitle}
                      </h3>
                      {isCurrent && (
                        <span className="text-[11px] font-mono text-tungsten">
                          · Open in Director
                        </span>
                      )}
                    </div>

                    {/* Unboxed Metadata Line */}
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px] text-[#8b92a1]">
                      <span className={`font-semibold ${statusColor}`}>
                        {statusLabel}
                      </span>
                      <span className="text-white/20">·</span>
                      <span className="text-[#d1d5db]">{styleMeta.label}</span>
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
                      <span className="text-white/20">·</span>
                      <span className="font-mono text-[#6b7280]">
                        {project.jobId}
                      </span>
                      {project.cache.storageSource === "local" && (
                        <>
                          <span className="text-white/20">·</span>
                          <span className="text-[#6b7280]">Local Draft</span>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Row Actions */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onOpenProject(project.jobId)}
                      disabled={isRowBusy}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-surface border border-white/15 hover:border-tungsten text-xs font-semibold text-white transition-colors"
                    >
                      <FolderOpen className="w-3.5 h-3.5 text-tungsten" />
                      Open in Director
                    </button>

                    {project.downloadUrl && (
                      <>
                        <button
                          type="button"
                          onClick={() => setPreviewProject(project)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-emerald-500/15 border border-emerald-500/35 hover:bg-emerald-500/25 text-xs font-semibold text-emerald-300 transition-colors"
                        >
                          <Play className="w-3.5 h-3.5" />
                          Watch
                        </button>
                        <a
                          href={project.downloadUrl}
                          download={`${project.jobId}.mp4`}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-panel border border-white/15 hover:border-white/30 text-xs font-medium text-[#d1d5db] transition-colors"
                        >
                          <Download className="w-3.5 h-3.5" />
                          MP4
                        </a>
                      </>
                    )}

                    {project.cache.renderedMp4Cached &&
                      project.cache.storageSource === "r2" && (
                        <button
                          type="button"
                          disabled={isRowBusy}
                          onClick={() =>
                            void runAction(`prune_${project.jobId}`, () =>
                              onPruneMp4(project.jobId)
                            )
                          }
                          title="Delete only the heavy MP4 render to save R2 space while keeping your storyboard and scene stills cached for 0-token re-renders."
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-panel border border-white/10 hover:border-tungsten/60 text-xs text-[#a1a7b3] hover:text-white transition-colors"
                        >
                          {busyActionId === `prune_${project.jobId}` ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Scissors className="w-3.5 h-3.5" />
                          )}
                          Prune MP4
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
                          className="px-2.5 py-1.5 rounded-md bg-red-600 hover:bg-red-500 text-xs font-semibold text-white transition-colors"
                        >
                          {busyActionId === `del_${project.jobId}`
                            ? "Deleting..."
                            : "Confirm Delete"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1.5 rounded-md bg-surface text-xs text-[#9ca3af] hover:text-white"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isRowBusy}
                        onClick={() => setConfirmDeleteId(project.jobId)}
                        title="Delete project and reclaim all storage"
                        className="p-1.5 rounded-md text-[#7c8392] hover:text-red-400 hover:bg-red-500/10 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Hairline Divided Telemetry Grid: Models Used + Reusable Cache */}
                <div className="border-t border-white/[0.06] px-4 py-3 grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
                  {/* Left 6 cols: Models & API Usage */}
                  <div className="lg:col-span-6 space-y-2">
                    <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.1em] text-[#7c8392] font-semibold">
                      <span>Models &amp; Pipeline Usage</span>
                      <span
                        className={
                          project.usage.freeTierOnly
                            ? "text-emerald-400 normal-case tracking-normal font-medium"
                            : "text-tungsten normal-case tracking-normal font-medium"
                        }
                      >
                        {project.usage.freeTierOnly
                          ? "Free-Tier Key Guard"
                          : "Paid / Billing Unlocked"}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-[11.5px]">
                      <div>
                        <span className="text-[#7c8392]">Script LLM: </span>
                        <span className="font-mono text-white">
                          {project.usage.textModel}
                        </span>
                        <span className="text-[#6b7280] font-mono tabular-nums ml-1">
                          ({project.usage.scriptCalls}x)
                        </span>
                      </div>

                      <div>
                        <span className="text-[#7c8392]">Visuals: </span>
                        <span className="text-[#e5e7eb]">
                          {visualPipelineLabel}
                        </span>
                        {project.usage.imageApiCalls > 0 && (
                          <span className="text-[#6b7280] font-mono tabular-nums ml-1">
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
                        <span className="text-[#7c8392]">Render: </span>
                        <span className="text-[#d1d5db]">
                          {project.usage.videoEngine}
                        </span>
                        <span className="text-[#6b7280] font-mono tabular-nums ml-1">
                          · {project.usage.lutPreset} · {project.usage.targetFps}
                          fps
                          {project.usage.renderRuns > 0
                            ? ` · ${project.usage.renderRuns} run${
                                project.usage.renderRuns > 1 ? "s" : ""
                              }`
                            : ""}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Right 6 cols: Cached for 0-Token Reusability */}
                  <div className="lg:col-span-6 lg:border-l lg:border-white/[0.06] lg:pl-4 space-y-2">
                    <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.1em] text-[#7c8392] font-semibold">
                      <span>Cached for 0-Token Reuse</span>
                      <span className="font-mono tabular-nums text-[#9ca3af] normal-case tracking-normal font-normal">
                        {project.cache.fileCount} files ·{" "}
                        {formatBytes(project.cache.totalBytes)}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-3 gap-y-1.5 text-[11.5px]">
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
                          {project.cache.manifestBytes > 0 && (
                            <span className="font-mono text-[#7c8392]">
                              ({formatBytes(project.cache.manifestBytes)})
                            </span>
                          )}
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
                          Stills{" "}
                          <span className="font-mono tabular-nums text-white">
                            {project.cache.stillsCachedCount}/
                            {project.cache.stillsNeededCount}
                          </span>
                          {project.cache.stillsBytes > 0 && (
                            <span className="font-mono text-[#7c8392] ml-1">
                              ({formatBytes(project.cache.stillsBytes)})
                            </span>
                          )}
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
                          Flow Clips{" "}
                          <span className="font-mono tabular-nums text-white">
                            {project.cache.flowClipsCachedCount}
                          </span>
                          {project.cache.flowClipsBytes > 0 && (
                            <span className="font-mono text-[#7c8392] ml-1">
                              ({formatBytes(project.cache.flowClipsBytes)})
                            </span>
                          )}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <Check
                          className={`w-3.5 h-3.5 shrink-0 ${
                            project.cache.customAudioCached
                              ? "text-emerald-400"
                              : "text-white/15"
                          }`}
                        />
                        <span className="text-[#d1d5db] truncate">
                          {project.cache.customAudioCached
                            ? `Audio (${formatBytes(project.cache.audioBytes)})`
                            : `Audio: ${project.cache.audioMode.replace(/_/g, " ")}`}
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
                            ? `MP4 (${formatBytes(project.cache.renderedMp4Bytes)})`
                            : project.usage.renderRuns > 0
                            ? "MP4 pruned (draft saved)"
                            : "MP4 not rendered"}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <Check
                          className={`w-3.5 h-3.5 shrink-0 ${
                            project.cache.charactersCount > 0
                              ? "text-emerald-400"
                              : "text-white/15"
                          }`}
                        />
                        <span className="text-[#d1d5db] truncate">
                          Cast:{" "}
                          <span className="font-mono tabular-nums">
                            {project.cache.charactersCount}
                          </span>
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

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

      {/* Inline 9:16 Video Preview Modal (Zero window.open) */}
      {previewProject && previewProject.downloadUrl && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-lg bg-panel border border-white/15 overflow-hidden shadow-2xl">
            <div className="px-4 py-3 border-b border-white/[0.08] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="font-display text-sm font-bold text-white truncate">
                  {previewProject.topicTitle}
                </h3>
                <p className="text-[11px] font-mono text-[#8b92a1]">
                  {previewProject.jobId} ·{" "}
                  {formatBytes(previewProject.cache.renderedMp4Bytes)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewProject(null)}
                className="p-1.5 rounded-md text-[#9ca3af] hover:text-white hover:bg-surface"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-black flex items-center justify-center p-3">
              <video
                src={previewProject.downloadUrl}
                controls
                playsInline
                autoPlay
                className="max-h-[68vh] w-auto rounded aspect-[9/16] bg-black"
              />
            </div>

            <div className="px-4 py-3 border-t border-white/[0.08] flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => {
                  const id = previewProject.jobId;
                  setPreviewProject(null);
                  onOpenProject(id);
                }}
                className="px-3 py-1.5 rounded-md bg-surface border border-white/15 hover:border-tungsten text-xs font-semibold text-white"
              >
                Reopen in Director
              </button>
              <a
                href={previewProject.downloadUrl}
                download={`${previewProject.jobId}.mp4`}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-tungsten hover:bg-tungsten-hover text-xs font-display font-bold text-tungsten-ink"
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
