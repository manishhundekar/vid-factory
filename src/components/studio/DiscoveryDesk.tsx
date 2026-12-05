"use client";

import { Flame, RefreshCw, Search, SlidersHorizontal } from "lucide-react";
import { VideoStylePreset } from "@/lib/creativeCatalog";
import {
  INDIAN_STATES,
  REEL_CATEGORIES,
  TIME_WINDOWS,
  VIRAL_ANGLES,
} from "@/lib/indiaCatalog";

export type DiscoverMode = "top_trends" | "regional_news";

export interface FilteredStory {
  id: string;
  title: string;
  trendKeyword?: string;
  approxTraffic?: string;
  trafficNumeric?: number;
  trendRank?: number;
  isLiveTrend?: boolean;
  relatedHeadlines?: string[];
  source: string;
  pubDate?: string;
  link?: string;
  stateLabel: string;
  categoryIds: string[];
  language: string;
  viralityScore: number;
  viralAngle: string;
  hookIdea?: string;
}

export interface TrendsResponse {
  mode?: DiscoverMode;
  liveTrendsCount?: number;
  cachedAt?: string;
  stories: FilteredStory[];
  igYtDemand: {
    viralFormats: string[];
    recommendedHookStyles: string[];
    suggestedBpmRange: string;
    grounded: boolean;
  };
}

interface DiscoveryDeskProps {
  discoverMode: DiscoverMode;
  onDiscoverModeChange: (mode: DiscoverMode) => void;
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

function formatAge(pubDate?: string): string {
  if (!pubDate) return "";
  const ms = Date.now() - new Date(pubDate).getTime();
  if (Number.isNaN(ms) || ms < 0) return "Just now";
  const mins = Math.floor(ms / 60000);
  if (mins < 60) return `${Math.max(1, mins)}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export function DiscoveryDesk({
  discoverMode,
  onDiscoverModeChange,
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
  const stories = trends?.stories || [];

  return (
    <div className="max-w-[1280px] mx-auto px-3.5 sm:px-6 py-5 sm:py-6 space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-4 border-b border-white/[0.07]">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-white">
            {discoverMode === "top_trends"
              ? "Top Trends Right Now (India)"
              : "Regional & Beat Discovery"}
          </h1>
          <p className="text-xs text-[#a1a7b3] mt-1">
            {discoverMode === "top_trends"
              ? "Exact live breakout searches ranked by real search traffic so you jump on viral topics first."
              : "Filter state-specific stories, languages, and content beats across India."}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onStartOriginalStory}
            className="flex-1 sm:flex-none px-3 py-2 rounded-md border border-white/15 bg-surface hover:bg-elevated text-xs font-semibold text-white transition-colors whitespace-nowrap"
          >
            Write Own Script
          </button>
          <button
            type="button"
            onClick={onApplyFilters}
            disabled={loadingTrends}
            className="flex-1 sm:flex-none px-3.5 py-2 rounded-md bg-tungsten hover:bg-tungsten-hover text-xs font-display font-bold text-tungsten-ink flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 whitespace-nowrap"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${loadingTrends ? "animate-spin" : ""}`}
            />
            {loadingTrends ? "Refreshing..." : "Refresh Live"}
          </button>
        </div>
      </div>

      {/* Mode Switcher + Quick Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="grid grid-cols-2 sm:inline-flex p-1 rounded-md bg-panel border border-white/[0.08]">
          <button
            type="button"
            onClick={() => onDiscoverModeChange("top_trends")}
            className={`px-3.5 py-2 rounded text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
              discoverMode === "top_trends"
                ? "bg-tungsten text-tungsten-ink font-display font-bold"
                : "text-[#a1a7b3] hover:text-white"
            }`}
          >
            <Flame className="w-3.5 h-3.5" />
            Live Top Trends
          </button>
          <button
            type="button"
            onClick={() => onDiscoverModeChange("regional_news")}
            className={`px-3.5 py-2 rounded text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
              discoverMode === "regional_news"
                ? "bg-elevated text-white font-display font-bold"
                : "text-[#a1a7b3] hover:text-white"
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            State &amp; Beat Filter
          </button>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1 md:max-w-[460px]">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-[#6b7280] absolute left-2.5 top-2.5" />
            <input
              type="text"
              value={keyword}
              onChange={(e) => onKeywordChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") onApplyFilters();
              }}
              placeholder={
                discoverMode === "top_trends"
                  ? "Filter live trends (cricket, gold, movie...)"
                  : "Keyword (UPI, metro, ISRO...)"
              }
              className="w-full rounded-md bg-inputbg border border-white/15 pl-8 pr-3 py-2 text-xs text-white placeholder:text-[#6b7280] focus:outline-none focus:border-tungsten"
            />
          </div>

          <label className="flex items-center gap-2 text-xs text-[#a1a7b3] hover:text-white cursor-pointer select-none shrink-0">
            <input
              type="checkbox"
              checked={useAiRank}
              onChange={(e) => onUseAiRankChange(e.target.checked)}
              className="accent-tungsten rounded"
            />
            <span className="whitespace-nowrap">AI Hook Rank</span>
          </label>
        </div>
      </div>

      {/* Regional & Beat Filters (only visible in State & Beat Filter mode) */}
      {discoverMode === "regional_news" && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end bg-panel border border-white/[0.07] rounded-lg p-3.5 sm:p-4">
            <div>
              <label className="block text-xs font-medium text-[#a1a7b3] mb-1.5">
                State / Scope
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
                Language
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
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            <span className="text-xs text-[#6b7280] mr-1 shrink-0">
              Beats ({selectedCats.length}):
            </span>
            {REEL_CATEGORIES.map((cat) => {
              const active = selectedCats.includes(cat.id);
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => onToggleCat(cat.id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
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
        </div>
      )}

      {/* Mobile Cards (< md) */}
      <div className="space-y-2.5 md:hidden">
        {loadingTrends && stories.length === 0 && (
          <div className="rounded-lg border border-white/[0.07] bg-panel py-10 text-center text-xs text-[#a1a7b3]">
            Fetching live breakout trends in India...
          </div>
        )}
        {!loadingTrends && stories.length === 0 && (
          <div className="rounded-lg border border-white/[0.07] bg-panel py-10 px-4 text-center text-xs text-[#a1a7b3]">
            No matching trends found. Clear your keyword or tap{" "}
            <strong className="text-white">Refresh Live</strong>.
          </div>
        )}
        {stories.map((st, idx) => {
          const rank = st.trendRank || idx + 1;
          const age = formatAge(st.pubDate);
          const headlineContext =
            st.trendKeyword && st.title !== st.trendKeyword ? st.title : "";

          return (
            <article
              key={st.id}
              className="rounded-lg border border-white/[0.08] bg-panel p-3.5 space-y-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-[11px] font-mono tabular-nums mb-1">
                    <span className="text-[#9ca3af] font-bold">#{rank}</span>
                    {st.approxTraffic ? (
                      <span className="text-tungsten font-bold">
                        {st.approxTraffic} searches
                      </span>
                    ) : (
                      <span className="text-tungsten font-semibold">
                        Score {st.viralityScore}
                      </span>
                    )}
                    {age && <span className="text-[#6b7280]">· {age}</span>}
                  </div>
                  <h3 className="font-display font-bold text-[15px] text-white leading-snug">
                    {st.trendKeyword || st.title}
                  </h3>
                </div>
              </div>

              {headlineContext && (
                <p className="text-xs text-[#d1d5db] leading-relaxed">
                  {headlineContext}
                </p>
              )}

              {st.hookIdea && (
                <p className="text-[11.5px] text-[#9ca3af] leading-relaxed border-l-2 border-tungsten/50 pl-2.5">
                  {st.hookIdea}
                </p>
              )}

              <div className="text-[11px] text-[#7c8392]">
                {st.source} · {st.stateLabel}
              </div>

              <div className="grid grid-cols-3 gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => onOpenStory(st, "cinema")}
                  className="py-2 rounded bg-tungsten hover:bg-tungsten-hover text-[11px] font-display font-bold text-tungsten-ink"
                >
                  Cinema
                </button>
                <button
                  type="button"
                  onClick={() => onOpenStory(st, "realistic_human")}
                  className="py-2 rounded bg-surface border border-white/10 hover:border-tungsten/60 text-[11px] font-semibold text-white"
                >
                  Human
                </button>
                <button
                  type="button"
                  onClick={() => onOpenStory(st, "cartoon_3d")}
                  className="py-2 rounded bg-surface border border-white/10 hover:border-tungsten/60 text-[11px] font-semibold text-white"
                >
                  3D Cartoon
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {/* Desktop Ranked Trends Table (md+) */}
      <div className="hidden md:block rounded-lg border border-white/[0.07] bg-panel overflow-x-auto">
        <table className="w-full min-w-[780px] text-left border-collapse">
          <thead>
            <tr className="bg-surface border-b border-white/[0.07] text-[11.5px] font-semibold text-[#6b7280]">
              <th className="py-3 px-4 w-[56px]">Rank</th>
              <th className="py-3 px-4 w-[48%]">
                Trending Topic &amp; Why It&apos;s Blowing Up
              </th>
              <th className="py-3 px-4">Search Volume</th>
              <th className="py-3 px-4">Source</th>
              <th className="py-3 px-4 text-right">Make Video</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.06] text-xs">
            {loadingTrends && stories.length === 0 && (
              <tr>
                <td colSpan={5} className="py-10 text-center text-[#a1a7b3]">
                  Fetching live breakout trends in India...
                </td>
              </tr>
            )}
            {!loadingTrends && stories.length === 0 && (
              <tr>
                <td colSpan={5} className="py-10 text-center text-[#a1a7b3]">
                  No trends matched that filter. Clear the keyword or click{" "}
                  <strong className="text-white">Refresh Live</strong>.
                </td>
              </tr>
            )}
            {stories.map((st, idx) => {
              const rank = st.trendRank || idx + 1;
              const age = formatAge(st.pubDate);
              const headlineContext =
                st.trendKeyword && st.title !== st.trendKeyword ? st.title : "";

              return (
                <tr
                  key={st.id}
                  className="hover:bg-surface/70 transition-colors"
                >
                  <td className="py-3.5 px-4 font-mono tabular-nums font-bold text-[#9ca3af] align-top">
                    #{rank}
                  </td>
                  <td className="py-3.5 px-4 align-top">
                    <button
                      type="button"
                      onClick={() => onOpenStory(st)}
                      className="text-left group block w-full"
                    >
                      <div className="font-display font-bold text-[14px] text-white group-hover:text-tungsten transition-colors leading-snug">
                        {st.trendKeyword || st.title}
                      </div>
                      {headlineContext && (
                        <div className="text-xs text-[#d1d5db] mt-1 leading-snug">
                          {headlineContext}
                        </div>
                      )}
                      {st.hookIdea && (
                        <div className="text-[11.5px] text-[#8b92a1] mt-1">
                          Angle: {st.hookIdea}
                        </div>
                      )}
                    </button>
                  </td>
                  <td className="py-3.5 px-4 align-top whitespace-nowrap">
                    {st.approxTraffic ? (
                      <div>
                        <div className="font-mono tabular-nums font-bold text-tungsten text-[13px]">
                          {st.approxTraffic}
                        </div>
                        <div className="text-[11px] text-[#7c8392]">
                          {age || "Live surge"}
                        </div>
                      </div>
                    ) : (
                      <div>
                        <div className="font-mono tabular-nums font-semibold text-tungsten">
                          {st.viralityScore}/100
                        </div>
                        <div className="text-[11px] text-[#7c8392]">
                          {age || st.viralAngle}
                        </div>
                      </div>
                    )}
                  </td>
                  <td className="py-3.5 px-4 text-[#a1a7b3] align-top whitespace-nowrap">
                    <div>{st.source}</div>
                    <div className="text-[11px] text-[#6b7280]">
                      {st.stateLabel}
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-right align-top">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onOpenStory(st, "cinema")}
                        className="px-2.5 py-1.5 rounded bg-tungsten hover:bg-tungsten-hover text-[11px] font-display font-bold text-tungsten-ink transition-colors whitespace-nowrap"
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
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
