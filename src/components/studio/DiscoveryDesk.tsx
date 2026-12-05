"use client";

import { RefreshCw, Search } from "lucide-react";
import { VideoStylePreset } from "@/lib/creativeCatalog";
import {
  INDIAN_STATES,
  REEL_CATEGORIES,
  TIME_WINDOWS,
  VIRAL_ANGLES,
} from "@/lib/indiaCatalog";

export interface FilteredStory {
  id: string;
  title: string;
  source: string;
  pubDate?: string;
  stateLabel: string;
  categoryIds: string[];
  language: string;
  viralityScore: number;
  viralAngle: string;
  hookIdea?: string;
}

export interface TrendsResponse {
  stories: FilteredStory[];
  igYtDemand: {
    viralFormats: string[];
    recommendedHookStyles: string[];
    suggestedBpmRange: string;
    grounded: boolean;
  };
}

interface DiscoveryDeskProps {
  selectedState: string;
  onStateChange: (val: string) => void;
  selectedCats: string[];
  onToggleCat: (catId: string) => void;
  feedLang: "en" | "hi" | "kn" | "all";
  onFeedLangChange: (val: "en" | "hi" | "kn" | "all") => void;
  timeWindow: "6h" | "24h" | "7d";
  onTimeWindowChange: (val: "6h" | "24h" | "7d") => void;
  viralAngle: string;
  onViralAngleChange: (val: string) => void;
  keyword: string;
  onKeywordChange: (val: string) => void;
  useAiRank: boolean;
  onUseAiRankChange: (val: boolean) => void;
  loadingTrends: boolean;
  onApplyFilters: () => void;
  trends: TrendsResponse | null;
  onOpenStory: (story: FilteredStory, style?: VideoStylePreset) => void;
  onStartOriginalStory: () => void;
}

export function DiscoveryDesk({
  selectedState,
  onStateChange,
  selectedCats,
  onToggleCat,
  feedLang,
  onFeedLangChange,
  timeWindow,
  onTimeWindowChange,
  viralAngle,
  onViralAngleChange,
  keyword,
  onKeywordChange,
  useAiRank,
  onUseAiRankChange,
  loadingTrends,
  onApplyFilters,
  trends,
  onOpenStory,
  onStartOriginalStory,
}: DiscoveryDeskProps) {
  return (
    <div className="max-w-[1440px] mx-auto px-5 sm:px-6 py-6 space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-4 border-b border-white/[0.07]">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-white">
            India Story Discovery Desk
          </h1>
          <p className="text-xs sm:text-sm text-[#a1a7b3] mt-1">
            Filter regional stories across 17 states and 8 beats, or skip news
            entirely and build an original realistic or cartoon video from
            scratch.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onStartOriginalStory}
            className="px-3.5 py-2 rounded-md border border-white/15 bg-surface hover:bg-elevated text-xs font-semibold text-white transition-colors whitespace-nowrap"
          >
            Skip News · Start Original Story
          </button>
          <button
            type="button"
            onClick={onApplyFilters}
            disabled={loadingTrends}
            className="px-4 py-2 rounded-md bg-tungsten hover:bg-tungsten-hover text-xs font-display font-bold text-tungsten-ink flex items-center gap-1.5 transition-colors disabled:opacity-50 whitespace-nowrap"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${loadingTrends ? "animate-spin" : ""}`}
            />
            {loadingTrends ? "Fetching..." : "Apply Filters"}
          </button>
        </div>
      </div>

      {/* Horizontal Filter Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end bg-panel border border-white/[0.07] rounded-lg p-4">
        <div>
          <label className="block text-xs font-medium text-[#a1a7b3] mb-1.5">
            Indian State / Scope
          </label>
          <select
            value={selectedState}
            onChange={(e) => onStateChange(e.target.value)}
            className="w-full rounded-md bg-inputbg border border-white/15 px-2.5 py-2 text-xs text-white focus:outline-none focus:border-tungsten"
          >
            {INDIAN_STATES.map((st) => (
              <option key={st.id} value={st.id}>
                {st.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-[#a1a7b3] mb-1.5">
            Feed Language
          </label>
          <select
            value={feedLang}
            onChange={(e) =>
              onFeedLangChange(e.target.value as typeof feedLang)
            }
            className="w-full rounded-md bg-inputbg border border-white/15 px-2.5 py-2 text-xs text-white focus:outline-none focus:border-tungsten"
          >
            <option value="en">English</option>
            <option value="hi">Hindi</option>
            <option value="kn">Kannada</option>
            <option value="all">All 3 Languages</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-[#a1a7b3] mb-1.5">
            Time Window
          </label>
          <div className="flex p-0.5 rounded-md bg-inputbg border border-white/15">
            {TIME_WINDOWS.map((tw) => (
              <button
                key={tw.id}
                type="button"
                onClick={() => onTimeWindowChange(tw.id)}
                className={`flex-1 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  timeWindow === tw.id
                    ? "bg-elevated text-white font-semibold"
                    : "text-[#a1a7b3] hover:text-white"
                }`}
              >
                {tw.id}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-[#a1a7b3] mb-1.5">
            Viral Angle
          </label>
          <select
            value={viralAngle}
            onChange={(e) => onViralAngleChange(e.target.value)}
            className="w-full rounded-md bg-inputbg border border-white/15 px-2.5 py-2 text-xs text-white focus:outline-none focus:border-tungsten"
          >
            {VIRAL_ANGLES.map((a) => (
              <option key={a.id} value={a.id}>
                {a.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-[#a1a7b3] mb-1.5">
            Keyword Filter
          </label>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#6b7280] absolute left-2.5 top-2.5" />
            <input
              type="text"
              value={keyword}
              onChange={(e) => onKeywordChange(e.target.value)}
              placeholder="UPI, metro, ISRO..."
              className="w-full rounded-md bg-inputbg border border-white/15 pl-8 pr-2.5 py-2 text-xs text-white placeholder:text-[#6b7280] focus:outline-none focus:border-tungsten"
            />
          </div>
        </div>

        <label className="flex items-center gap-2 h-[34px] text-xs text-[#a1a7b3] hover:text-white cursor-pointer select-none">
          <input
            type="checkbox"
            checked={useAiRank}
            onChange={(e) => onUseAiRankChange(e.target.checked)}
            className="accent-tungsten rounded"
          />
          <span className="whitespace-nowrap">Gemini Viral Rank</span>
        </label>
      </div>

      {/* Category Filter Buttons */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-xs text-[#6b7280] mr-1">
          Categories ({selectedCats.length}):
        </span>
        {REEL_CATEGORIES.map((cat) => {
          const active = selectedCats.includes(cat.id);
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => onToggleCat(cat.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium border transition-colors whitespace-nowrap ${
                active
                  ? "bg-tungsten/15 border-tungsten/50 text-white font-semibold"
                  : "bg-panel border-white/[0.07] text-[#a1a7b3] hover:text-white hover:border-white/15"
              }`}
            >
              {cat.label}
            </button>
          );
        })}
      </div>

      {/* Demand Insight Strip (Unboxed Typography) */}
      {trends?.igYtDemand && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-lg bg-panel border border-white/[0.07] text-xs text-[#a1a7b3]">
          <div className="flex flex-wrap items-center gap-2">
            <strong className="text-white font-semibold">
              IG &amp; YouTube Demand:
            </strong>
            <span>{trends.igYtDemand.viralFormats.join(" · ")}</span>
          </div>
          <span className="font-mono tabular-nums text-tungsten font-medium">
            Suggested Tempo: {trends.igYtDemand.suggestedBpmRange}
          </span>
        </div>
      )}

      {/* High-Density Editorial Story Table */}
      <div className="rounded-lg border border-white/[0.07] bg-panel overflow-x-auto">
        <table className="w-full min-w-[760px] text-left border-collapse">
          <thead>
            <tr className="bg-surface border-b border-white/[0.07] text-[11.5px] font-semibold text-[#6b7280]">
              <th className="py-3 px-4 w-[46%]">Story &amp; Suggested Hook</th>
              <th className="py-3 px-4">Source &amp; Region</th>
              <th className="py-3 px-4">Angle &amp; Beat</th>
              <th className="py-3 px-4 text-right">Score</th>
              <th className="py-3 px-4 text-right">Launch in Director</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.06] text-xs">
            {loadingTrends && (trends?.stories || []).length === 0 && (
              <tr>
                <td
                  colSpan={5}
                  className="py-10 text-center text-[#a1a7b3]"
                >
                  Loading regional feeds across India...
                </td>
              </tr>
            )}
            {!loadingTrends && (trends?.stories || []).length === 0 && (
              <tr>
                <td
                  colSpan={5}
                  className="py-10 text-center text-[#a1a7b3]"
                >
                  No stories matched those exact filters. Widen timeframe or
                  select more categories and click{" "}
                  <strong className="text-white">Apply Filters</strong>.
                </td>
              </tr>
            )}
            {(trends?.stories || []).map((st) => (
              <tr
                key={st.id}
                className="hover:bg-surface/70 transition-colors"
              >
                <td className="py-3.5 px-4">
                  <button
                    type="button"
                    onClick={() => onOpenStory(st)}
                    className="text-left group"
                  >
                    <div className="font-display font-semibold text-[13.5px] text-white group-hover:text-tungsten transition-colors leading-snug">
                      {st.title}
                    </div>
                    {st.hookIdea && (
                      <div className="text-xs text-[#a1a7b3] mt-1">
                        Hook: {st.hookIdea}
                      </div>
                    )}
                  </button>
                </td>
                <td className="py-3.5 px-4 text-[#a1a7b3] whitespace-nowrap">
                  {st.source} · {st.stateLabel}
                </td>
                <td className="py-3.5 px-4 text-[#a1a7b3]">
                  {st.viralAngle}
                  {st.categoryIds[0]
                    ? ` · ${
                        REEL_CATEGORIES.find((c) => c.id === st.categoryIds[0])
                          ?.label || st.categoryIds[0]
                      }`
                    : ""}
                </td>
                <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-tungsten">
                  {st.viralityScore}
                </td>
                <td className="py-3.5 px-4 text-right">
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onOpenStory(st, "cinema")}
                      className="px-2.5 py-1.5 rounded bg-surface border border-white/10 hover:border-tungsten/60 text-[11px] font-medium text-white transition-colors whitespace-nowrap"
                    >
                      Cinema
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenStory(st, "realistic_human")}
                      className="px-2.5 py-1.5 rounded bg-surface border border-white/10 hover:border-tungsten/60 text-[11px] font-medium text-white transition-colors whitespace-nowrap"
                    >
                      Human
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenStory(st, "cartoon_3d")}
                      className="px-2.5 py-1.5 rounded bg-surface border border-white/10 hover:border-tungsten/60 text-[11px] font-medium text-white transition-colors whitespace-nowrap"
                    >
                      3D Cartoon
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
