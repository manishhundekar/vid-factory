"use client";

import { ArrowRight, Compass, PenLine, X } from "lucide-react";

interface NewProjectModalProps {
  open: boolean;
  onClose: () => void;
  onChooseDiscover: () => void;
  onChooseOwnScript: () => void;
}

export function NewProjectModal({
  open,
  onClose,
  onChooseDiscover,
  onChooseOwnScript,
}: NewProjectModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg rounded-t-xl sm:rounded-lg bg-panel border-t sm:border border-white/15 p-5 sm:p-6 space-y-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-bold text-white">
              Start a New Video Project
            </h2>
            <p className="text-xs text-[#9ca3af] mt-1">
              Choose how you want to kick off your next 9:16 video.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-md text-[#9ca3af] hover:text-white hover:bg-surface transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onChooseDiscover}
            className="group text-left rounded-lg bg-canvas border border-white/10 hover:border-tungsten/70 p-4 space-y-3 transition-colors"
          >
            <div className="w-9 h-9 rounded-md bg-tungsten/15 border border-tungsten/30 flex items-center justify-center text-tungsten">
              <Compass className="w-4 h-4" />
            </div>
            <div className="space-y-1">
              <div className="font-display text-sm font-bold text-white flex items-center justify-between gap-2">
                <span>Discover Stories</span>
                <ArrowRight className="w-3.5 h-3.5 text-[#6b7280] group-hover:text-tungsten transition-colors" />
              </div>
              <p className="text-xs text-[#9ca3af] leading-relaxed">
                Browse live India &amp; state news feeds, pick a trending topic,
                and turn it into a storyboard.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={onChooseOwnScript}
            className="group text-left rounded-lg bg-canvas border border-white/10 hover:border-tungsten/70 p-4 space-y-3 transition-colors"
          >
            <div className="w-9 h-9 rounded-md bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <PenLine className="w-4 h-4" />
            </div>
            <div className="space-y-1">
              <div className="font-display text-sm font-bold text-white flex items-center justify-between gap-2">
                <span>Own Script / Idea</span>
                <ArrowRight className="w-3.5 h-3.5 text-[#6b7280] group-hover:text-tungsten transition-colors" />
              </div>
              <p className="text-xs text-[#9ca3af] leading-relaxed">
                Write your own prompt, story, or narration directly in the
                Director editor.
              </p>
            </div>
          </button>
        </div>

        <p className="text-[11px] text-[#6b7280]">
          Default video templates, characters, and free-tier API settings can be
          customized anytime in <strong className="text-[#9ca3af]">Settings</strong>.
        </p>
      </div>
    </div>
  );
}
