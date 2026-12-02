"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Clapperboard,
  Copy,
  Download,
  Filter,
  Flame,
  Image as ImageIcon,
  Loader2,
  Lock,
  LogOut,
  MapPin,
  Music,
  RefreshCw,
  Rocket,
  Search,
  Settings,
  Sparkles,
  Upload,
} from "lucide-react";
import { AdminSettings, DEFAULT_ADMIN_SETTINGS } from "@/lib/adminSettings";
import {
  CURATED_IMAGE_MODELS,
  CURATED_TEXT_MODELS,
  ModelOption,
} from "@/lib/geminiModels";
import {
  INDIAN_STATES,
  REEL_CATEGORIES,
  TIME_WINDOWS,
  VIRAL_ANGLES,
} from "@/lib/indiaCatalog";
import { ReelManifest } from "@/lib/timelineSchema";

interface FilteredStory {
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

interface TrendsResponse {
  stories: FilteredStory[];
  igYtDemand: {
    viralFormats: string[];
    recommendedHookStyles: string[];
    suggestedBpmRange: string;
    grounded: boolean;
  };
}

export default function StudioPage() {
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [authConfigured, setAuthConfigured] = useState(true);
  const [passcode, setPasscode] = useState("");
  const [authError, setAuthError] = useState("");

  const [settings, setSettings] = useState<AdminSettings>(DEFAULT_ADMIN_SETTINGS);
  const [textModels, setTextModels] = useState<ModelOption[]>(CURATED_TEXT_MODELS);
  const [imageModels, setImageModels] = useState<ModelOption[]>(CURATED_IMAGE_MODELS);
  const [selectedTextModel, setSelectedTextModel] = useState(
    DEFAULT_ADMIN_SETTINGS.textModel
  );
  const [selectedImageModel, setSelectedImageModel] = useState(
    DEFAULT_ADMIN_SETTINGS.imageModel
  );
  const [modelSource, setModelSource] = useState("curated");

  // Multi-layer India Discovery Filters
  const [selectedState, setSelectedState] = useState("national");
  const [selectedCats, setSelectedCats] = useState<string[]>([
    "breaking_policy",
    "tech_ai",
    "finance_markets",
  ]);
  const [feedLang, setFeedLang] = useState<"en" | "hi" | "kn" | "all">("en");
  const [timeWindow, setTimeWindow] = useState<"6h" | "24h" | "7d">("24h");
  const [viralAngle, setViralAngle] = useState("all");
  const [keyword, setKeyword] = useState("");
  const [useAiRank, setUseAiRank] = useState(true);

  const [trends, setTrends] = useState<TrendsResponse | null>(null);
  const [loadingTrends, setLoadingTrends] = useState(false);

  // Studio / Audio / Render State
  const [topic, setTopic] = useState("");
  const [selectedHookNote, setSelectedHookNote] = useState("");
  const [audioMode, setAudioMode] = useState<
    "synth_thriller_bed" | "r2_cc0" | "custom_r2_mp3" | "ig_native_bpm_sync"
  >("synth_thriller_bed");
  const [targetBpm, setTargetBpm] = useState(128);
  const [igAudioTitle, setIgAudioTitle] = useState("");
  const [customBgmKey, setCustomBgmKey] = useState("");

  const [manifest, setManifest] = useState<ReelManifest | null>(null);
  const [imagenPreviews, setImagenPreviews] = useState<Record<string, string>>({});
  const [busyMsg, setBusyMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const [renderStatus, setRenderStatus] = useState<{
    jobId: string;
    stage: string;
    progress: number;
    message: string;
    downloadUrl: string | null;
    videoReady: boolean;
  } | null>(null);

  const loadTrends = useCallback(
    async (overrideModel?: string) => {
      setLoadingTrends(true);
      setErrorMsg("");
      try {
        const params = new URLSearchParams({
          state: selectedState,
          categories: selectedCats.join(","),
          lang: feedLang,
          timeWindow,
          angle: viralAngle,
          q: keyword,
          aiRank: useAiRank ? "1" : "0",
          textModel: overrideModel || selectedTextModel,
        });
        const res = await fetch(`/api/trends?${params.toString()}`);
        if (res.status === 401) {
          setAuthed(false);
          return;
        }
        if (!res.ok) {
          const d = await res.json();
          throw new Error(d.error || "Failed to load filtered stories");
        }
        setTrends(await res.json());
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : "Failed to load stories");
      } finally {
        setLoadingTrends(false);
      }
    },
    [selectedState, selectedCats, feedLang, timeWindow, viralAngle, keyword, useAiRank, selectedTextModel]
  );

  async function bootstrapAuthedSession() {
    let activeModel = selectedTextModel;
    const [sRes, mRes] = await Promise.all([
      fetch("/api/settings"),
      fetch("/api/models"),
    ]);
    if (sRes.ok) {
      const d = await sRes.json();
      if (d.settings) {
        setSettings(d.settings);
        if (d.settings.textModel) {
          activeModel = d.settings.textModel;
          setSelectedTextModel(d.settings.textModel);
        }
        if (d.settings.imageModel) setSelectedImageModel(d.settings.imageModel);
      }
    }
    if (mRes.ok) {
      const md = await mRes.json();
      if (md.textModels?.length) setTextModels(md.textModels);
      if (md.imageModels?.length) setImageModels(md.imageModels);
      setModelSource(md.source || "curated");
    }
    await loadTrends(activeModel);
  }

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((d) => {
        setAuthed(Boolean(d.authenticated));
        setAuthConfigured(Boolean(d.configured));
        if (d.authenticated) {
          void bootstrapAuthedSession();
        }
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!renderStatus || renderStatus.videoReady) return;
    const timer = setInterval(async () => {
      const res = await fetch(`/api/status/${renderStatus.jobId}`);
      if (res.ok) {
        setRenderStatus(await res.json());
      }
    }, 4500);
    return () => clearInterval(timer);
  }, [renderStatus]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setAuthError("");
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ passcode }),
    });
    if (res.ok) {
      setAuthed(true);
      setPasscode("");
      await bootstrapAuthedSession();
    } else {
      const data = await res.json();
      setAuthError(data.error || "Authentication failed");
    }
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setAuthed(false);
    setTrends(null);
    setManifest(null);
  }

  function toggleCategory(catId: string) {
    setSelectedCats((prev) => {
      if (prev.includes(catId)) {
        return prev.length > 1 ? prev.filter((c) => c !== catId) : prev;
      }
      return [...prev, catId];
    });
  }

  async function handleGenerateScript() {
    if (!topic.trim()) return;
    setErrorMsg("");
    setBusyMsg("Gemini Grounding + 6 Cinematic Skills crafting storyboard...");
    try {
      const stateLabel =
        INDIAN_STATES.find((s) => s.id === selectedState)?.label || "India";
      const igYtContext = [
        `State Focus: ${stateLabel}`,
        selectedHookNote ? `Recommended Hook: ${selectedHookNote}` : "",
        trends
          ? `Formats: ${trends.igYtDemand.viralFormats.join(" | ")}`
          : "",
      ]
        .filter(Boolean)
        .join(". ");

      const res = await fetch("/api/script", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic,
          igYtContext,
          audioMode,
          targetBpm,
          igAudioTitle,
          trackKey: customBgmKey || undefined,
          textModel: selectedTextModel,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Script error");
      setManifest(data.manifest);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to generate script");
    } finally {
      setBusyMsg("");
    }
  }

  async function handleGenerateImagen(sceneId: string, prompt: string) {
    if (!manifest) return;
    setErrorMsg("");
    setBusyMsg(`Generating hyperrealistic 9:16 still for ${sceneId}...`);
    try {
      const res = await fetch("/api/imagen", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jobId: manifest.jobId,
          sceneId,
          prompt,
          imageModel: selectedImageModel,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Imagen error");
      setImagenPreviews((prev) => ({ ...prev, [sceneId]: data.previewDataUrl }));
      setManifest({
        ...manifest,
        assetKeys: {
          ...manifest.assetKeys,
          imagenStills: {
            ...manifest.assetKeys.imagenStills,
            [sceneId]: data.r2Key,
          },
        },
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Imagen error");
    } finally {
      setBusyMsg("");
    }
  }

  async function handleUploadToR2(
    file: File,
    kind: "flow_clip" | "custom_bgm",
    sceneId?: string
  ) {
    const jobId = manifest?.jobId || `draft_${Date.now()}`;
    setBusyMsg(`Uploading ${file.name} to Cloudflare R2...`);
    try {
      const res = await fetch("/api/upload-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jobId,
          filename: file.name,
          contentType: file.type || "application/octet-stream",
          kind,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Upload URL failed");
      const putRes = await fetch(data.uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": file.type || "application/octet-stream" },
        body: file,
      });
      if (!putRes.ok) throw new Error("R2 direct upload failed");

      if (kind === "custom_bgm") {
        setCustomBgmKey(data.key);
        if (manifest) {
          setManifest({
            ...manifest,
            audio: { ...manifest.audio, mode: "custom_r2_mp3", trackKey: data.key },
          });
        }
      } else if (kind === "flow_clip" && sceneId && manifest) {
        setManifest({
          ...manifest,
          assetKeys: {
            ...manifest.assetKeys,
            flowClips: { ...manifest.assetKeys.flowClips, [sceneId]: data.key },
          },
        });
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Upload error");
    } finally {
      setBusyMsg("");
    }
  }

  async function handleDispatchRender() {
    if (!manifest) return;
    setErrorMsg("");
    setBusyMsg("Dispatching to Cloud Render Worker (Combo 2)...");
    try {
      const res = await fetch("/api/dispatch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...manifest, settings }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Dispatch failed");
      setRenderStatus({
        jobId: data.jobId,
        stage: "queued",
        progress: 10,
        message: `Dispatched to ${data.dispatchedTo.join(" + ")}`,
        downloadUrl: null,
        videoReady: false,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Dispatch failed");
    } finally {
      setBusyMsg("");
    }
  }

  if (authed === null) {
    return (
      <div className="min-h-screen flex items-center justify-center text-slate-400 text-sm">
        Verifying session...
      </div>
    );
  }

  // Strict Full-App Gate — Zero unauthenticated access to Trends, Studio, or Generation
  if (!authed) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <form
          onSubmit={handleLogin}
          className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900/85 backdrop-blur-xl p-7 space-y-5 shadow-2xl"
        >
          <div className="flex items-center gap-3">
            <div className="h-11 w-11 rounded-xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center text-indigo-300">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-extrabold tracking-tight">
                Reel Factory Private Studio
              </h1>
              <p className="text-xs text-slate-400">
                Authentication required to browse feeds and generate videos.
              </p>
            </div>
          </div>

          {!authConfigured && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-300">
              Server auth env vars are missing. Configure <code>ADMIN_PASSCODE</code> and{" "}
              <code>AUTH_SECRET</code> (16+ characters) in Vercel before signing in.
            </div>
          )}

          <input
            type="password"
            value={passcode}
            onChange={(e) => setPasscode(e.target.value)}
            placeholder="Enter access passcode"
            autoComplete="current-password"
            className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3.5 py-2.5 text-sm focus:outline-none focus:border-indigo-500"
            required
          />
          {authError && <p className="text-xs text-rose-400">{authError}</p>}

          <button
            type="submit"
            disabled={!authConfigured}
            className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-sm font-bold text-white transition disabled:opacity-40"
          >
            Unlock Studio
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto p-4 sm:p-6 space-y-6">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-800 bg-slate-900/75 backdrop-blur-xl p-5">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1.5">
            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
              Engine: {settings.videoEngine.toUpperCase()}
            </span>
            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
              Voice:{" "}
              {settings.voiceProfile === "hindi_kokoro"
                ? `Hindi (${settings.kokoroHindiVoice})`
                : `Kannada (${settings.kannadaEngine})`}
            </span>
            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
              LUT: {settings.cinematic.lutPreset} &middot; {settings.cinematic.targetFps}fps
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight">
            India Cinematic News &rarr; IG &amp; YouTube Reel Studio
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/admin"
            className="px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-700 hover:border-amber-400 text-xs font-bold flex items-center gap-2 transition"
          >
            <Settings className="w-4 h-4 text-amber-400" /> Admin Settings
          </Link>
          <button
            onClick={handleLogout}
            className="px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 hover:border-rose-500/60 text-xs text-slate-300 flex items-center gap-1.5"
          >
            <LogOut className="w-3.5 h-3.5" /> Logout
          </button>
        </div>
      </header>

      {errorMsg && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-300">
          {errorMsg}
        </div>
      )}
      {busyMsg && (
        <div className="rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-4 py-3 text-xs text-cyan-200 flex items-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin" /> {busyMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* LEFT: Multi-Layer Indian State + Category Discovery Engine */}
        <section className="lg:col-span-5 rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold flex items-center gap-2">
              <Filter className="w-4 h-4 text-amber-400" /> Multi-Layer India Discovery
            </h2>
            <button
              onClick={() => void loadTrends()}
              disabled={loadingTrends}
              className="text-xs px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold flex items-center gap-1.5 disabled:opacity-50"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${loadingTrends ? "animate-spin" : ""}`}
              />
              Apply Filters
            </button>
          </div>

          {/* Layer 1: State / Geo + Time Window + Language */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="text-[11px] text-slate-400 mb-1 flex items-center gap-1">
                <MapPin className="w-3 h-3 text-amber-400" /> Indian State / Scope
              </label>
              <select
                value={selectedState}
                onChange={(e) => setSelectedState(e.target.value)}
                className="w-full rounded-xl bg-slate-950 border border-slate-800 px-2.5 py-2 text-xs"
              >
                {INDIAN_STATES.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[11px] text-slate-400 mb-1 block">
                Feed Language &amp; Time Window
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                <select
                  value={feedLang}
                  onChange={(e) => setFeedLang(e.target.value as typeof feedLang)}
                  className="rounded-xl bg-slate-950 border border-slate-800 px-2 py-2 text-xs"
                >
                  <option value="en">English</option>
                  <option value="hi">Hindi</option>
                  <option value="kn">Kannada</option>
                  <option value="all">All 3</option>
                </select>
                <select
                  value={timeWindow}
                  onChange={(e) => setTimeWindow(e.target.value as typeof timeWindow)}
                  className="rounded-xl bg-slate-950 border border-slate-800 px-2 py-2 text-xs"
                >
                  {TIME_WINDOWS.map((tw) => (
                    <option key={tw.id} value={tw.id}>
                      {tw.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Layer 2: Multi-Category Chips */}
          <div>
            <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1.5">
              <span>Categories (Multi-Select)</span>
              <span>{selectedCats.length} selected</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {REEL_CATEGORIES.map((cat) => {
                const active = selectedCats.includes(cat.id);
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => toggleCategory(cat.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition ${
                      active
                        ? "bg-indigo-600/80 border-indigo-400 text-white"
                        : "bg-slate-950 border-slate-800 text-slate-400 hover:text-white"
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Layer 3: Viral Angle + Keyword + Gemini Ranking */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <select
              value={viralAngle}
              onChange={(e) => setViralAngle(e.target.value)}
              className="rounded-xl bg-slate-950 border border-slate-800 px-2.5 py-2 text-xs"
            >
              {VIRAL_ANGLES.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label}
                </option>
              ))}
            </select>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2.5" />
              <input
                type="text"
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder="Keyword filter (e.g. UPI, metro)..."
                className="w-full rounded-xl bg-slate-950 border border-slate-800 pl-8 pr-2.5 py-2 text-xs"
              />
            </div>
          </div>

          <label className="flex items-center justify-between text-[11.5px] text-slate-300 bg-slate-950/60 border border-slate-800 rounded-xl px-3 py-2 cursor-pointer">
            <span>Score with Gemini IG/YT Viral Demand Grounding</span>
            <input
              type="checkbox"
              checked={useAiRank}
              onChange={(e) => setUseAiRank(e.target.checked)}
              className="accent-emerald-500"
            />
          </label>

          {/* Ranked Story Cards */}
          <div className="space-y-2.5 max-h-[430px] overflow-y-auto pr-1">
            {(trends?.stories || []).length === 0 && !loadingTrends && (
              <div className="text-xs text-slate-400 text-center py-6 border border-dashed border-slate-800 rounded-xl">
                No stories matched those exact filters. Widen timeframe or select more categories and click <strong>Apply Filters</strong>.
              </div>
            )}
            {(trends?.stories || []).map((st) => (
              <button
                key={st.id}
                onClick={() => {
                  setTopic(st.title);
                  setSelectedHookNote(st.hookIdea || "");
                }}
                className="w-full text-left rounded-xl border border-slate-800 bg-slate-950/80 hover:border-amber-400 p-3 transition space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-wide text-indigo-300">
                    {st.source} &middot; {st.stateLabel}
                  </span>
                  <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 flex items-center gap-1 shrink-0">
                    <Flame className="w-3 h-3 text-amber-400" /> {st.viralityScore}
                  </span>
                </div>
                <div className="text-xs font-semibold text-white leading-snug">
                  {st.title}
                </div>
                {st.hookIdea && (
                  <div className="text-[11px] text-amber-200/90">
                    Hook: {st.hookIdea}
                  </div>
                )}
                <div className="flex flex-wrap gap-1 pt-0.5">
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-900 text-slate-400 border border-slate-800">
                    {st.viralAngle}
                  </span>
                  {st.categoryIds.slice(0, 2).map((cid) => (
                    <span
                      key={cid}
                      className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-500/10 text-indigo-300"
                    >
                      {REEL_CATEGORIES.find((c) => c.id === cid)?.label || cid}
                    </span>
                  ))}
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* RIGHT: Reel Builder & Render Dispatch */}
        <section className="lg:col-span-7 space-y-5">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-4">
            <h2 className="text-base font-bold flex items-center gap-2">
              <Clapperboard className="w-4 h-4 text-indigo-400" /> 1. Topic &amp; Beat-Sync Audio
            </h2>

            <textarea
              rows={2}
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="Pick any filtered Indian state/category story on the left or write your custom prompt..."
              className="w-full rounded-xl bg-slate-950 border border-slate-800 p-3 text-sm focus:outline-none focus:border-indigo-500"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs text-slate-400">
                    Script Model
                  </label>
                  <span className="text-[10px] text-emerald-400 font-semibold">
                    {modelSource === "live_api" ? "Live from Key" : "Valid Defaults"}
                  </span>
                </div>
                <select
                  value={selectedTextModel}
                  onChange={(e) => setSelectedTextModel(e.target.value)}
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs"
                >
                  {textModels.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Image Generation Model
                </label>
                <select
                  value={selectedImageModel}
                  onChange={(e) => setSelectedImageModel(e.target.value)}
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs"
                >
                  {imageModels.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1 flex items-center gap-1">
                  <Music className="w-3.5 h-3.5" /> Audio Mode
                </label>
                <select
                  value={audioMode}
                  onChange={(e) =>
                    setAudioMode(e.target.value as typeof audioMode)
                  }
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs"
                >
                  <option value="synth_thriller_bed">
                    Built-in Dramatic Thriller Beat
                  </option>
                  <option value="ig_native_bpm_sync">
                    IG Native Audio Sync (Voice+SFX BPM)
                  </option>
                  <option value="custom_r2_mp3">Upload Custom MP3 to R2</option>
                </select>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Target Beat BPM
                </label>
                <input
                  type="number"
                  min={70}
                  max={175}
                  value={targetBpm}
                  onChange={(e) => setTargetBpm(Number(e.target.value))}
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs"
                />
              </div>

              {audioMode === "custom_r2_mp3" ? (
                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    Upload MP3/WAV
                  </label>
                  <input
                    type="file"
                    accept="audio/*"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleUploadToR2(f, "custom_bgm");
                    }}
                    className="text-xs text-slate-300 file:mr-2 file:py-1.5 file:px-2.5 file:rounded-lg file:border-0 file:bg-indigo-600 file:text-white"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    IG Audio Reference (Optional)
                  </label>
                  <input
                    type="text"
                    value={igAudioTitle}
                    onChange={(e) => setIgAudioTitle(e.target.value)}
                    placeholder="e.g. Trending Phonk 128 BPM"
                    className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs"
                  />
                </div>
              )}
            </div>

            <button
              onClick={handleGenerateScript}
              disabled={!topic.trim() || Boolean(busyMsg)}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-amber-600 hover:opacity-95 text-sm font-bold text-white flex items-center justify-center gap-2 disabled:opacity-40"
            >
              <Sparkles className="w-4 h-4" />
              Generate Cinematic Script &amp; Storyboard
            </button>
          </div>

          {manifest && (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold">
                    2. Storyboard &amp; Hero Media ({manifest.scenes.length} Scenes)
                  </h2>
                  <p className="text-xs text-emerald-300">
                    IG Hook: {manifest.igHookAngle}
                  </p>
                </div>
                <button
                  onClick={handleDispatchRender}
                  disabled={Boolean(busyMsg)}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-extrabold text-white flex items-center gap-1.5"
                >
                  <Rocket className="w-4 h-4" /> Dispatch Cloud Render
                </button>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Voiceover Script (Editable before render)
                </label>
                <textarea
                  rows={4}
                  value={manifest.voice.fullScript}
                  onChange={(e) =>
                    setManifest({
                      ...manifest,
                      voice: { ...manifest.voice, fullScript: e.target.value },
                    })
                  }
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 p-3 text-xs text-slate-200"
                />
              </div>

              <div className="space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
                {manifest.scenes.map((sc) => (
                  <div
                    key={sc.id}
                    className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-indigo-300">
                        {sc.id} &middot; {sc.visualType} ({sc.targetDurationSec}s)
                      </span>
                      <span className="text-[11px] text-amber-300">
                        {sc.cameraMove} &middot; SFX: {sc.sfxCue}
                      </span>
                    </div>
                    <div className="text-xs font-semibold text-white">
                      {sc.headline}
                    </div>

                    {sc.imagenPrompt && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          onClick={() =>
                            handleGenerateImagen(sc.id, sc.imagenPrompt!)
                          }
                          className="px-2.5 py-1 rounded-lg bg-indigo-600/80 hover:bg-indigo-500 text-[11px] font-semibold flex items-center gap-1"
                        >
                          <ImageIcon className="w-3 h-3" /> Generate Imagen Still
                        </button>
                        {imagenPreviews[sc.id] && (
                          <span className="text-[11px] text-emerald-400">
                            Still ready &amp; staged!
                          </span>
                        )}
                      </div>
                    )}

                    {sc.flowPrompt && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          onClick={() =>
                            navigator.clipboard.writeText(sc.flowPrompt!)
                          }
                          className="px-2.5 py-1 rounded-lg bg-amber-600/30 border border-amber-500/40 text-amber-200 text-[11px] font-semibold flex items-center gap-1"
                        >
                          <Copy className="w-3 h-3" /> Copy Google Flow Prompt
                        </button>
                        <label className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold cursor-pointer flex items-center gap-1">
                          <Upload className="w-3 h-3" /> Upload Flow MP4
                          <input
                            type="file"
                            accept="video/mp4,video/*"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) handleUploadToR2(f, "flow_clip", sc.id);
                            }}
                          />
                        </label>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {renderStatus && (
            <div className="rounded-2xl border border-emerald-500/40 bg-slate-900/90 p-5 space-y-3">
              <div className="flex items-center justify-between text-sm font-bold">
                <span>Cloud Render Status: {renderStatus.stage.toUpperCase()}</span>
                <span className="text-emerald-400 tabular-nums">
                  {renderStatus.progress}%
                </span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-slate-950 border border-slate-800 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-indigo-500 to-emerald-400 transition-all"
                  style={{ width: `${renderStatus.progress}%` }}
                />
              </div>
              <p className="text-xs text-slate-400">{renderStatus.message}</p>

              {renderStatus.videoReady && renderStatus.downloadUrl && (
                <div className="space-y-3 pt-2">
                  <video
                    src={renderStatus.downloadUrl}
                    controls
                    className="w-full max-w-[300px] rounded-xl border border-slate-700 mx-auto"
                  />
                  <a
                    href={renderStatus.downloadUrl}
                    download={`${renderStatus.jobId}.mp4`}
                    className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-sm font-extrabold text-white flex items-center justify-center gap-2"
                  >
                    <Download className="w-4 h-4" /> Download Final 9:16 Reel MP4
                  </a>
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
