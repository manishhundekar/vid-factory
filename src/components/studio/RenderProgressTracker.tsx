"use client";

import { Check, Download, Loader2, Play, XCircle } from "lucide-react";

const PIPELINE_STEPS = [
  { id: "queued", label: "Queued", minProgress: 0 },
  { id: "voice", label: "Voice & Script", minProgress: 18 },
  { id: "compose", label: "Visuals & Motion", minProgress: 42 },
  { id: "grade", label: "Cinema Grade", minProgress: 72 },
  { id: "ready", label: "MP4 Ready", minProgress: 100 },
] as const;

interface RenderProgressTrackerProps {
  jobId: string;
  title?: string;
  stage: string;
  progress: number;
  message?: string | null;
  videoReady: boolean;
  downloadUrl: string | null;
  compact?: boolean;
  onWatch?: () => void;
}

function getActiveStepIndex(
  stage: string,
  progress: number,
  videoReady: boolean
): number {
  if (videoReady || stage === "ready" || progress >= 100) return 4;
  const s = stage.toLowerCase();
  if (s.includes("grade") || s.includes("audio") || s.includes("upload") || progress >= 72) {
    return 3;
  }
  if (
    s.includes("render") ||
    s.includes("frame") ||
    s.includes("remotion") ||
    s.includes("hyper") ||
    s.includes("visual") ||
    progress >= 42
  ) {
    return 2;
  }
  if (s.includes("voice") || s.includes("tts") || s.includes("kokoro") || s.includes("caption") || progress >= 18) {
    return 1;
  }
  return 0;
}

export function RenderProgressTracker({
  jobId,
  title,
  stage,
  progress,
  message,
  videoReady,
  downloadUrl,
  compact = false,
  onWatch,
}: RenderProgressTrackerProps) {
  const isFailed = stage === "failed";
  const activeIdx = getActiveStepIndex(stage, progress, videoReady);
  const clamped = Math.max(0, Math.min(100, Math.round(progress)));
  const downloadHref = downloadUrl
    ? `${downloadUrl}${downloadUrl.includes("?") ? "&" : "?"}download=1`
    : null;

  return (
    <div
      className={`rounded-lg border ${
        isFailed
          ? "border-red-500/35 bg-red-500/[0.06]"
          : videoReady
          ? "border-emerald-500/35 bg-emerald-500/[0.05]"
          : "border-tungsten/35 bg-panel"
      } ${compact ? "p-3 space-y-2.5" : "p-4 space-y-3"}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 flex items-center gap-2">
          {isFailed ? (
            <XCircle className="w-4 h-4 text-red-400 shrink-0" />
          ) : videoReady ? (
            <Check className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <Loader2 className="w-4 h-4 text-tungsten animate-spin shrink-0" />
          )}
          <div className="min-w-0">
            <div className="text-xs font-semibold text-white truncate">
              {title || jobId}
            </div>
            <div className="text-[11px] text-[#9ca3af] truncate">
              {message ||
                (videoReady
                  ? "9:16 master ready to play & download"
                  : `Stage: ${stage}`)}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!videoReady && !isFailed && (
            <span className="font-mono tabular-nums text-xs font-bold text-tungsten">
              {clamped}%
            </span>
          )}
          {videoReady && downloadUrl && (
            <>
              {onWatch && (
                <button
                  type="button"
                  onClick={onWatch}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white transition-colors"
                >
                  <Play className="w-3 h-3" /> Watch
                </button>
              )}
              {downloadHref && (
                <a
                  href={downloadHref}
                  download={`${jobId}.mp4`}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-surface border border-white/15 hover:border-white/35 text-xs font-medium text-white transition-colors"
                >
                  <Download className="w-3 h-3" /> Download
                </a>
              )}
            </>
          )}
        </div>
      </div>

      {/* Progress Bar */}
      <div className="h-1.5 w-full rounded-full bg-canvas overflow-hidden">
        <div
          className={`h-full transition-all duration-500 ${
            isFailed
              ? "bg-red-500"
              : videoReady
              ? "bg-emerald-500"
              : "bg-tungsten"
          }`}
          style={{ width: `${Math.max(videoReady ? 100 : 6, clamped)}%` }}
        />
      </div>

      {/* 5-Stage Pipeline Stepper (Responsive) */}
      <div className="grid grid-cols-5 gap-1">
        {PIPELINE_STEPS.map((step, idx) => {
          const done = !isFailed && (videoReady || idx < activeIdx);
          const current = !isFailed && !videoReady && idx === activeIdx;
          return (
            <div key={step.id} className="min-w-0 text-center sm:text-left">
              <div
                className={`text-[10px] sm:text-[11px] font-medium truncate ${
                  done
                    ? "text-emerald-400"
                    : current
                    ? "text-tungsten font-semibold"
                    : "text-[#6b7280]"
                }`}
              >
                {done ? "✓ " : current ? "• " : ""}
                {step.label}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
