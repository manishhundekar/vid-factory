"use client";

import { useEffect, useState } from "react";
import { Check, Film, Image as ImageIcon, Loader2, Search, X } from "lucide-react";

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
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [items, setItems] = useState<RealMediaItem[]>([]);
  const [pexelsConfigured, setPexelsConfigured] = useState(false);

  async function runSearch(searchTerm: string) {
    const q = searchTerm.trim();
    if (q.length < 2) return;
    setLoading(true);
    setError("");
    try {
      const res = await fetch(
        `/api/news-media?q=${encodeURIComponent(q)}&kind=${kind}`
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to search real media");
      }
      setItems(Array.isArray(data.items) ? data.items : []);
      setPexelsConfigured(Boolean(data.pexelsConfigured));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Media search error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!open) return;
    setQuery(initialQuery);
    if (initialQuery.trim().length >= 2) {
      void runSearch(initialQuery);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, kind, initialQuery]);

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
          Real {kind === "video" ? "Footage" : "News Photos"} (Auto-Credited)
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close real media picker"
          className="p-1 rounded text-[#9ca3af] hover:text-white"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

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
                ? "Search real footage (e.g. rocket launch, Mumbai rain)"
                : "Search real photo (e.g. Virat Kohli, ISRO, RBI)"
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

      {error && <div className="text-[11px] text-red-300">{error}</div>}

      {loading && (
        <div className="py-5 flex items-center justify-center gap-2 text-[11px] text-[#a1a7b3]">
          <Loader2 className="w-3.5 h-3.5 animate-spin text-tungsten" />
          Searching real editorial sources...
        </div>
      )}

      {!loading && items.length === 0 && !error && (
        <div className="py-4 text-center text-[11px] text-[#8b92a1]">
          No {kind === "video" ? "clips" : "photos"} found for &ldquo;{query}
          &rdquo;. Try simpler English entity keywords (e.g. person, city, or
          event name).
          {kind === "video" && !pexelsConfigured && (
            <span className="block mt-1 text-[#6b7280]">
              Tip: Add free PEXELS_API_KEY in .env for more vertical HD video
              clips.
            </span>
          )}
        </div>
      )}

      {!loading && items.length > 0 && (
        <div className="grid grid-cols-2 gap-2 max-h-[260px] overflow-y-auto pr-0.5">
          {items.map((item) => {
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
