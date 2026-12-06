"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Check,
  Film,
  Image as ImageIcon,
  Link2,
  Loader2,
  Search,
  Sparkles,
  X,
} from "lucide-react";

export interface RealMediaItem {
  id: string;
  kind: "photo" | "video";
  title: string;
  mediaUrl: string;
  thumbUrl: string;
  credit: string;
  sourceName: string;
  license: string;
  durationSec?: number;
}

interface RealMediaPickerProps {
  open: boolean;
  kind: "photo" | "video";
  initialQuery: string;
  stagingId: string | null;
  onClose: () => void;
  onSelect: (item: RealMediaItem) => void;
}

export function RealMediaPicker({
  open,
  kind,
  initialQuery,
  stagingId,
  onClose,
  onSelect,
}: RealMediaPickerProps) {
  const [query, setQuery] = useState(initialQuery);
  const [resolvedQuery, setResolvedQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [items, setItems] = useState<RealMediaItem[]>([]);
  const [sourceFilter, setSourceFilter] = useState<string>("All");
  const [pexelsConfigured, setPexelsConfigured] = useState(false);
  const [pixabayConfigured, setPixabayConfigured] = useState(false);

  // Direct URL paste fallback for breaking news media not yet in public archives
  const [showUrlForm, setShowUrlForm] = useState(false);
  const [directUrl, setDirectUrl] = useState("");
  const [directCredit, setDirectCredit] = useState("");

  async function runSearch(searchTerm: string) {
    const q = searchTerm.trim();
    if (q.length < 2) return;
    setLoading(true);
    setError("");
    setSourceFilter("All");
    try {
      const res = await fetch(
        `/api/news-media?q=${encodeURIComponent(q)}&kind=${kind}`
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to search real media");
      }
      setItems(Array.isArray(data.items) ? data.items : []);
      setResolvedQuery(String(data.resolvedQuery || q));
      setPexelsConfigured(Boolean(data.pexelsConfigured));
      setPixabayConfigured(Boolean(data.pixabayConfigured));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Media search error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!open) return;
    setQuery(initialQuery);
    setResolvedQuery("");
    if (initialQuery.trim().length >= 2) {
      void runSearch(initialQuery);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, kind, initialQuery]);

  const sources = useMemo(() => {
    const uniq = Array.from(new Set(items.map((i) => i.sourceName)));
    return uniq.length > 1 ? ["All", ...uniq] : [];
  }, [items]);

  const filteredItems = useMemo(() => {
    if (sourceFilter === "All") return items;
    return items.filter((i) => i.sourceName === sourceFilter);
  }, [items, sourceFilter]);

  function handleStageDirectUrl() {
    const cleanUrl = directUrl.trim();
    if (!cleanUrl.startsWith("https://")) {
      setError("Paste a valid HTTPS direct image or video URL.");
      return;
    }
    setError("");
    onSelect({
      id: `direct_${Date.now()}`,
      kind,
      title: directCredit.trim() || "Direct Editorial Media",
      mediaUrl: cleanUrl,
      thumbUrl: cleanUrl,
      credit:
        directCredit.trim() ||
        (kind === "video" ? "Footage: Editorial Source" : "Photo: Editorial Source"),
      sourceName: "Direct URL",
      license: "User-Provided",
    });
  }

  if (!open) return null;

  return (
    <div className="rounded-lg border border-tungsten/35 bg-surface p-3 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold text-white flex items-center gap-1.5">
          {kind === "video" ? (
            <Film className="w-3.5 h-3.5 text-tungsten" />
          ) : (
            <ImageIcon className="w-3.5 h-3.5 text-tungsten" />
          )}
          Multi-Source {kind === "video" ? "Real Footage" : "Real Photos"}
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowUrlForm((v) => !v)}
            className="px-2 py-0.5 rounded border border-white/10 hover:border-white/25 text-[10px] text-[#c4cad4] flex items-center gap-1"
          >
            <Link2 className="w-3 h-3" />
            {showUrlForm ? "Hide URL" : "Paste URL"}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close real media picker"
            className="p-1 rounded text-[#9ca3af] hover:text-white"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {showUrlForm && (
        <div className="p-2.5 rounded-md bg-inputbg border border-white/10 space-y-2">
          <input
            type="url"
            value={directUrl}
            onChange={(e) => setDirectUrl(e.target.value)}
            placeholder={
              kind === "video"
                ? "https://... direct .mp4 or .webm URL"
                : "https://... direct .jpg, .png, or .webp URL"
            }
            className="w-full rounded bg-surface border border-white/15 px-2.5 py-1.5 text-[11px] text-white placeholder:text-[#6b7280] focus:outline-none focus:border-tungsten"
          />
          <div className="flex gap-1.5">
            <input
              type="text"
              value={directCredit}
              onChange={(e) => setDirectCredit(e.target.value)}
              placeholder="On-screen credit (e.g. Photo: PTI / ANI)"
              className="flex-1 rounded bg-surface border border-white/15 px-2.5 py-1.5 text-[11px] text-white placeholder:text-[#6b7280] focus:outline-none focus:border-tungsten"
            />
            <button
              type="button"
              disabled={Boolean(stagingId)}
              onClick={handleStageDirectUrl}
              className="px-2.5 py-1.5 rounded bg-tungsten hover:bg-tungsten-hover text-[11px] font-display font-bold text-tungsten-ink disabled:opacity-50 whitespace-nowrap"
            >
              Stage URL
            </button>
          </div>
        </div>
      )}

      <div className="flex gap-1.5">
        <div className="relative flex-1">
          <Search className="w-3 h-3 text-[#6b7280] absolute left-2.5 top-2.5" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void runSearch(query);
              }
            }}
            placeholder={
              kind === "video"
                ? "Search footage (e.g. Vidhanasoudha, ISRO rocket, Mumbai rain)"
                : "Search photo (e.g. Vidhanasoudha, Virat Kohli, Parliament)"
            }
            className="w-full rounded-md bg-inputbg border border-white/15 pl-7 pr-2 py-1.5 text-[11px] text-white placeholder:text-[#6b7280] focus:outline-none focus:border-tungsten"
          />
        </div>
        <button
          type="button"
          onClick={() => void runSearch(query)}
          disabled={loading}
          className="px-2.5 py-1.5 rounded-md bg-tungsten hover:bg-tungsten-hover text-[11px] font-display font-bold text-tungsten-ink disabled:opacity-50 whitespace-nowrap"
        >
          {loading ? "..." : "Find"}
        </button>
      </div>

      {resolvedQuery &&
        resolvedQuery.toLowerCase() !== query.trim().toLowerCase() && (
          <div className="text-[10.5px] text-tungsten flex items-center gap-1">
            <Sparkles className="w-3 h-3 shrink-0" />
            Auto-matched search:{" "}
            <span className="font-semibold text-white">{resolvedQuery}</span>
          </div>
        )}

      {sources.length > 0 && !loading && (
        <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
          {sources.map((src) => (
            <button
              key={src}
              type="button"
              onClick={() => setSourceFilter(src)}
              className={`px-2 py-0.5 rounded text-[10px] font-medium whitespace-nowrap transition-colors ${
                sourceFilter === src
                  ? "bg-tungsten/20 text-tungsten border border-tungsten/40"
                  : "bg-inputbg text-[#9ca3af] border border-white/10 hover:text-white"
              }`}
            >
              {src}
            </button>
          ))}
        </div>
      )}

      {error && <div className="text-[11px] text-red-300">{error}</div>}

      {loading && (
        <div className="py-5 flex items-center justify-center gap-2 text-[11px] text-[#a1a7b3]">
          <Loader2 className="w-3.5 h-3.5 animate-spin text-tungsten" />
          Searching Wikipedia, Wikimedia, Openverse, Archive &amp; stock sources...
        </div>
      )}

      {!loading && filteredItems.length === 0 && !error && (
        <div className="py-4 text-center text-[11px] text-[#8b92a1] space-y-1">
          <div>
            No {kind === "video" ? "clips" : "photos"} found for &ldquo;{query}
            &rdquo;. Try broader keywords or use <strong>Paste URL</strong> above.
          </div>
          {!pexelsConfigured && !pixabayConfigured && (
            <div className="text-[10px] text-[#6b7280]">
              Tip: Add free PEXELS_API_KEY or PIXABAY_API_KEY in .env for extra
              HD video &amp; photo results.
            </div>
          )}
        </div>
      )}

      {!loading && filteredItems.length > 0 && (
        <div className="grid grid-cols-2 gap-2 max-h-[260px] overflow-y-auto pr-0.5">
          {filteredItems.map((item) => {
            const busy = stagingId === item.id;
            return (
              <div
                key={item.id}
                className="rounded-md border border-white/[0.08] bg-inputbg overflow-hidden flex flex-col"
              >
                <div className="relative h-24 bg-black/60 flex items-center justify-center overflow-hidden">
                  {item.thumbUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={item.thumbUrl}
                      alt={item.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Film className="w-5 h-5 text-[#6b7280]" />
                  )}
                  <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-black/75 text-[8.5px] font-medium text-[#d1d5db] truncate max-w-[80%]">
                    {item.sourceName}
                  </span>
                  {item.durationSec ? (
                    <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-black/80 font-mono text-[9px] text-white">
                      {Math.round(item.durationSec)}s
                    </span>
                  ) : null}
                </div>
                <div className="p-2 flex-1 flex flex-col justify-between gap-1.5">
                  <div>
                    <div className="text-[10.5px] font-semibold text-white line-clamp-2 leading-snug">
                      {item.title}
                    </div>
                    <div className="text-[9.5px] text-[#8b92a1] truncate mt-0.5">
                      {item.credit}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={Boolean(stagingId)}
                    onClick={() => onSelect(item)}
                    className="w-full py-1 rounded bg-surface border border-white/15 hover:border-tungsten text-[10.5px] font-semibold text-white flex items-center justify-center gap-1 disabled:opacity-40"
                  >
                    {busy ? (
                      <>
                        <Loader2 className="w-3 h-3 animate-spin" /> Staging...
                      </>
                    ) : (
                      <>
                        <Check className="w-3 h-3 text-tungsten" /> Use &amp;
                        Credit
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
