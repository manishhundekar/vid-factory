"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Clapperboard,
  Copy,
  Download,
  Flame,
  Image as ImageIcon,
  Loader2,
  Music,
  RefreshCw,
  Rocket,
  Settings,
  Sparkles,
  Upload,
} from "lucide-react";
import { AdminSettings, DEFAULT_ADMIN_SETTINGS } from "@/lib/adminSettings";
import { ReelManifest } from "@/lib/timelineSchema";

interface TrendItem {
  source: string;
  title: string;
  traffic?: string;
}

interface TrendsResponse {
  googleTrendsIN: TrendItem[];
  newsEN: TrendItem[];
  newsHI: TrendItem[];
  newsKN: TrendItem[];
  igYtDemand: {
    viralFormats: string[];
    hotTopics: string[];
    recommendedHookStyles: string[];
    suggestedBpmRange: string;
    grounded: boolean;
  };
}

export default function StudioPage() {
  const [settings, setSettings] = useState<AdminSettings>(DEFAULT_ADMIN_SETTINGS);
  const [authed, setAuthed] = useState(false);
  const [trends, setTrends] = useState<TrendsResponse | null>(null);
  const [loadingTrends, setLoadingTrends] = useState(false);

  const [topic, setTopic] = useState("");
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

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((d) => setAuthed(Boolean(d.authenticated)));
    fetch("/api/settings")
      .then((r) => r.json())
      .then((d) => {
        if (d.settings) setSettings(d.settings);
      });
    loadTrends();
  }, []);

  useEffect(() => {
    if (!renderStatus || renderStatus.videoReady) return;
    const timer = setInterval(async () => {
      const res = await fetch(`/api/status/${renderStatus.jobId}`);
      if (res.ok) {
        const data = await res.json();
        setRenderStatus(data);
      }
    }, 4500);
    return () => clearInterval(timer);
  }, [renderStatus]);

  async function loadTrends() {
    setLoadingTrends(true);
    try {
      const res = await fetch("/api/trends");
      if (res.ok) {
        setTrends(await res.json());
      }
    } finally {
      setLoadingTrends(false);
    }
  }

  async function handleGenerateScript() {
    if (!topic.trim()) return;
    setErrorMsg("");
    setBusyMsg("Gemini Grounding + 6 Cinematic Skills crafting storyboard...");
    try {
      const igYtContext = trends
        ? `Formats: ${trends.igYtDemand.viralFormats.join(" | ")}. Hooks: ${trends.igYtDemand.recommendedHookStyles.join(" | ")}`
        : "";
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
        body: JSON.stringify({ jobId: manifest.jobId, sceneId, prompt }),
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

        <Link
          href="/admin"
          className="px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-700 hover:border-amber-400 text-xs font-bold flex items-center gap-2 transition"
        >
          <Settings className="w-4 h-4 text-amber-400" />
          {authed ? "Admin Settings & Skills" : "Admin Login"}
        </Link>
      </header>

      {!authed && (
        <div className="rounded-xl border border-indigo-500/30 bg-indigo-500/10 px-4 py-3 text-xs text-indigo-200 flex items-center justify-between flex-wrap gap-2">
          <span>
            Viewing public trends radar. Sign in via <strong>Admin Login</strong> to
            generate scripts, toggle engines/languages, and dispatch cloud renders.
          </span>
          <Link
            href="/admin"
            className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white font-semibold"
          >
            Login Now
          </Link>
        </div>
      )}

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
        {/* LEFT: Trends Radar */}
        <section className="lg:col-span-5 rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold flex items-center gap-2">
              <Flame className="w-4 h-4 text-amber-400" /> India + IG/YT Viral Radar
            </h2>
            <button
              onClick={loadTrends}
              disabled={loadingTrends}
              className="text-xs px-2.5 py-1 rounded-lg border border-slate-700 hover:border-indigo-400 flex items-center gap-1"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${loadingTrends ? "animate-spin" : ""}`}
              />
              Refresh
            </button>
          </div>

          {trends?.igYtDemand && (
            <div className="rounded-xl border border-indigo-500/30 bg-indigo-950/30 p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-indigo-300">
                  IG &amp; YT Viral Demand ({trends.igYtDemand.suggestedBpmRange})
                </span>
                <span className="text-[10px] text-emerald-400 font-semibold">
                  {trends.igYtDemand.grounded ? "Gemini Grounded" : "Zero-Account RSS"}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {trends.igYtDemand.hotTopics.map((ht, i) => (
                  <button
                    key={i}
                    onClick={() => setTopic(ht)}
                    className="text-left text-[11.5px] px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 hover:border-amber-400 text-slate-200"
                  >
                    {ht}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
            {(trends?.googleTrendsIN || []).map((t, idx) => (
              <button
                key={idx}
                onClick={() => setTopic(t.title)}
                className="w-full text-left rounded-xl border border-slate-800 bg-slate-950/70 hover:border-indigo-500 p-3 transition flex items-center justify-between gap-2"
              >
                <span className="text-xs font-medium text-slate-200">{t.title}</span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 shrink-0">
                  {t.traffic || "IN Trend"}
                </span>
              </button>
            ))}
            {(trends?.newsEN || []).slice(0, 6).map((n, idx) => (
              <button
                key={`n-${idx}`}
                onClick={() => setTopic(n.title)}
                className="w-full text-left rounded-xl border border-slate-800 bg-slate-950/40 hover:border-indigo-500 p-2.5 transition"
              >
                <span className="text-[11.5px] text-slate-300">{n.title}</span>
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
              placeholder="Select a trending topic on the left or type any Indian news / IG Reel idea..."
              className="w-full rounded-xl bg-slate-950 border border-slate-800 p-3 text-sm focus:outline-none focus:border-indigo-500"
            />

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
              disabled={!authed || !topic.trim() || Boolean(busyMsg)}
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
