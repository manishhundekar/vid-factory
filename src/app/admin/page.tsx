"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  Cpu,
  Film,
  Lock,
  LogOut,
  Save,
  Sliders,
  Sparkles,
} from "lucide-react";
import { AdminSettings, DEFAULT_ADMIN_SETTINGS } from "@/lib/adminSettings";
import {
  CURATED_IMAGE_MODELS,
  CURATED_TEXT_MODELS,
  ModelOption,
} from "@/lib/geminiModels";
import { CINEMATIC_AND_VIRAL_SKILLS } from "@/lib/skills";

export default function AdminPage() {
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [configured, setConfigured] = useState(true);
  const [passcode, setPasscode] = useState("");
  const [authError, setAuthError] = useState("");
  const [settings, setSettings] = useState<AdminSettings>(DEFAULT_ADMIN_SETTINGS);
  const [r2Configured, setR2Configured] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState("");
  const [textModels, setTextModels] = useState<ModelOption[]>(CURATED_TEXT_MODELS);
  const [imageModels, setImageModels] = useState<ModelOption[]>(CURATED_IMAGE_MODELS);
  const [modelSource, setModelSource] = useState<string>("curated");

  async function loadAdminSettings() {
    const [res, modRes] = await Promise.all([
      fetch("/api/settings"),
      fetch("/api/models"),
    ]);
    if (res.ok) {
      const setData = await res.json();
      if (setData.settings) setSettings(setData.settings);
      setR2Configured(Boolean(setData.r2Configured));
    }
    if (modRes.ok) {
      const modData = await modRes.json();
      if (modData.textModels?.length) setTextModels(modData.textModels);
      if (modData.imageModels?.length) setImageModels(modData.imageModels);
      setModelSource(modData.source || "curated");
    }
  }

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((authData) => {
        setAuthed(Boolean(authData.authenticated));
        setConfigured(Boolean(authData.configured));
        if (authData.authenticated) {
          loadAdminSettings();
        }
      });
  }, []);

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
      await loadAdminSettings();
    } else {
      const data = await res.json();
      setAuthError(data.error || "Invalid passcode");
    }
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setAuthed(false);
  }

  async function handleSave() {
    setSaving(true);
    setSaveMsg("");
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });
      const data = await res.json();
      if (!res.ok) {
        setSaveMsg(`Error: ${data.error}`);
      } else if (data.warning) {
        setSaveMsg(data.warning);
      } else {
        setSettings(data.settings);
        setSaveMsg("Saved to Cloudflare R2 (config/admin-settings.json).");
      }
    } finally {
      setSaving(false);
    }
  }

  if (authed === null) {
    return (
      <div className="min-h-screen flex items-center justify-center text-slate-400">
        Loading Admin Control Plane...
      </div>
    );
  }

  if (!authed) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <form
          onSubmit={handleLogin}
          className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900/80 backdrop-blur-xl p-6 space-y-4 shadow-2xl"
        >
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center text-indigo-300">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold">Reel Factory Admin Login</h1>
              <p className="text-xs text-slate-400">
                Sign in with your configured access passcode.
              </p>
            </div>
          </div>

          {!configured && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-300">
              Set <code>ADMIN_PASSCODE</code> and <code>AUTH_SECRET</code> (16+ chars) in environment variables first.
            </div>
          )}

          <input
            type="password"
            value={passcode}
            onChange={(e) => setPasscode(e.target.value)}
            placeholder="Admin passcode"
            className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3.5 py-2.5 text-sm focus:outline-none focus:border-indigo-500"
            required
          />
          {authError && <p className="text-xs text-rose-400">{authError}</p>}

          <div className="flex items-center justify-between gap-3">
            <Link
              href="/"
              className="text-xs text-slate-400 hover:text-slate-200 flex items-center gap-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back to Studio
            </Link>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-sm font-semibold text-white transition"
            >
              Unlock Admin
            </button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto p-4 sm:p-6 space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-amber-400 font-semibold uppercase tracking-wider">
            <Sliders className="w-3.5 h-3.5" /> Admin Control Plane
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight">
            Engine, Voice, Cinematic &amp; Parallel Worker Settings
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/"
            className="px-3.5 py-2 rounded-xl border border-slate-700 bg-slate-900 text-xs font-semibold hover:border-indigo-500 flex items-center gap-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Studio Dashboard
          </Link>
          <button
            onClick={handleSave}
            disabled={saving}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white flex items-center gap-1.5 disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? "Saving..." : "Save to R2"}
          </button>
          <button
            onClick={handleLogout}
            className="px-3 py-2 rounded-xl border border-slate-800 bg-slate-950 text-xs text-slate-400 hover:text-rose-300 flex items-center gap-1"
          >
            <LogOut className="w-3.5 h-3.5" /> Logout
          </button>
        </div>
      </header>

      {saveMsg && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{saveMsg}</span>
        </div>
      )}

      {!r2Configured && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
          Cloudflare R2 env vars are not detected yet. Add <code>R2_ACCOUNT_ID</code>,{" "}
          <code>R2_BUCKET</code>, <code>R2_ACCESS_KEY_ID</code>, and{" "}
          <code>R2_SECRET_ACCESS_KEY</code> in Vercel to persist settings across sessions.
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Core Engine & Language Toggles */}
        <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold flex items-center gap-2">
              <Cpu className="w-4 h-4 text-indigo-400" /> Core Engine &amp; Voice Toggles
            </h2>
            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
              Always Zero-Extra-Account Mode
            </span>
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-1.5">
              Programmatic Video Render Engine
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(["hyperframes", "remotion"] as const).map((eng) => (
                <button
                  key={eng}
                  type="button"
                  onClick={() => setSettings({ ...settings, videoEngine: eng })}
                  className={`py-2.5 px-3 rounded-xl text-xs font-bold border transition ${
                    settings.videoEngine === eng
                      ? "bg-indigo-600 border-indigo-400 text-white"
                      : "bg-slate-950 border-slate-800 text-slate-400 hover:text-white"
                  }`}
                >
                  {eng === "hyperframes"
                    ? "HyperFrames (Apache 2.0)"
                    : "Remotion (React/TSX)"}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-1.5">
              Voice &amp; Language Selection (Hindi + Kannada Only)
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(["hindi_kokoro", "kannada_indic"] as const).map((vp) => (
                <button
                  key={vp}
                  type="button"
                  onClick={() => setSettings({ ...settings, voiceProfile: vp })}
                  className={`py-2.5 px-3 rounded-xl text-xs font-bold border transition ${
                    settings.voiceProfile === vp
                      ? "bg-amber-600 border-amber-400 text-white"
                      : "bg-slate-950 border-slate-800 text-slate-400 hover:text-white"
                  }`}
                >
                  {vp === "hindi_kokoro"
                    ? "Hindi (Kokoro-82M)"
                    : "Kannada (Open Indic TTS)"}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-slate-400 mt-1.5">
              Note: Kokoro-82M natively supports Hindi (not Kannada). Selecting Kannada
              automatically uses open-source Meta MMS-TTS Kannada or AI4Bharat Indic Parler-TTS.
            </p>
          </div>

          {settings.voiceProfile === "hindi_kokoro" ? (
            <div>
              <label className="block text-xs text-slate-400 mb-1.5">
                Kokoro Hindi Voice Preset
              </label>
              <select
                value={settings.kokoroHindiVoice}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    kokoroHindiVoice: e.target.value as AdminSettings["kokoroHindiVoice"],
                  })
                }
                className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs"
              >
                <option value="hm_omega">hm_omega — Hindi Male (Dramatic News Anchor)</option>
                <option value="hm_psi">hm_psi — Hindi Male (Deep Narrator)</option>
                <option value="hf_alpha">hf_alpha — Hindi Female (Crisp Alpha)</option>
                <option value="hf_beta">hf_beta — Hindi Female (Expressive Beta)</option>
              </select>
            </div>
          ) : (
            <div>
              <label className="block text-xs text-slate-400 mb-1.5">
                Kannada Open-Source Engine
              </label>
              <select
                value={settings.kannadaEngine}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    kannadaEngine: e.target.value as AdminSettings["kannadaEngine"],
                  })
                }
                className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs"
              >
                <option value="mms_tts_kan">
                  facebook/mms-tts-kan (Fast CPU on GitHub Actions)
                </option>
                <option value="indic_parler_tts">
                  ai4bharat/indic-parler-tts (Expressive Cinema — Best on HF ZeroGPU)
                </option>
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs text-slate-400 mb-1.5">
              Cloud Execution Target (Future Scope: Parallel HF Spaces)
            </label>
            <select
              value={settings.executionTarget}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  executionTarget: e.target.value as AdminSettings["executionTarget"],
                })
              }
              className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs"
            >
              <option value="gh_actions">
                Primary: GitHub Actions (4 vCPU / 16 GB Ubuntu)
              </option>
              <option value="hf_space">
                Secondary: Hugging Face Spaces (16 GB Docker / ZeroGPU)
              </option>
              <option value="parallel_both">
                Parallel Fan-Out: Dispatch GH Actions + HF Space Together
              </option>
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs text-slate-400">
                  Gemini Script Model
                </label>
                <span className="text-[10px] text-emerald-400 font-semibold">
                  {modelSource === "live_api" ? "Live Key" : "Curated"}
                </span>
              </div>
              <select
                value={settings.textModel}
                onChange={(e) =>
                  setSettings({ ...settings, textModel: e.target.value })
                }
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
                Gemini Image Model
              </label>
              <select
                value={settings.imageModel}
                onChange={(e) =>
                  setSettings({ ...settings, imageModel: e.target.value })
                }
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
        </section>

        {/* Cinematic Director Tweaks */}
        <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-4">
          <h2 className="text-base font-bold flex items-center gap-2">
            <Film className="w-4 h-4 text-amber-400" /> Cinematic, HD &amp; Dramatic Tweaks
          </h2>

          {[
            ["Drama Contrast & Chiaroscuro", "dramaContrast"] as const,
            ["35mm Organic Film Grain", "filmGrain"] as const,
            ["Beat-Drop Camera Shake & Impact", "beatShakeIntensity"] as const,
            ["Cinema Vignette Darkness", "vignetteStrength"] as const,
          ].map(([label, key]) => (
            <div key={key}>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-300">{label}</span>
                <strong className="text-amber-300 tabular-nums">
                  {settings.cinematic[key]}%
                </strong>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={settings.cinematic[key]}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    cinematic: {
                      ...settings.cinematic,
                      [key]: Number(e.target.value),
                    },
                  })
                }
                className="w-full accent-amber-500"
              />
            </div>
          ))}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div>
              <label className="block text-xs text-slate-400 mb-1">
                Color Grade LUT Preset
              </label>
              <select
                value={settings.cinematic.lutPreset}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    cinematic: {
                      ...settings.cinematic,
                      lutPreset: e.target.value as AdminSettings["cinematic"]["lutPreset"],
                    },
                  })
                }
                className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs"
              >
                <option value="teal_orange_thriller">Teal &amp; Amber Thriller</option>
                <option value="noir_breaking">Crimson Breaking Noir</option>
                <option value="golden_documentary">Hyperrealistic Golden Doc</option>
                <option value="clean_tech">Deep Slate Tech Editorial</option>
              </select>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">
                Caption Typography Style
              </label>
              <select
                value={settings.cinematic.captionStyle}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    cinematic: {
                      ...settings.cinematic,
                      captionStyle: e.target.value as AdminSettings["cinematic"]["captionStyle"],
                    },
                  })
                }
                className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs"
              >
                <option value="karaoke_pop">Word-Pop Karaoke Highlight</option>
                <option value="cinematic_subtitle">Cinema Anamorphic Subtitle</option>
                <option value="bold_impact">High-Contrast Breaking Impact</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.cinematic.enableSpeedRamp}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    cinematic: {
                      ...settings.cinematic,
                      enableSpeedRamp: e.target.checked,
                    },
                  })
                }
                className="accent-indigo-500"
              />
              Enable Speed-Ramped Whip Transitions
            </label>

            <div className="flex items-center gap-2 text-xs">
              <span className="text-slate-400">Frame Rate:</span>
              {([30, 60] as const).map((fps) => (
                <button
                  key={fps}
                  type="button"
                  onClick={() =>
                    setSettings({
                      ...settings,
                      cinematic: { ...settings.cinematic, targetFps: fps },
                    })
                  }
                  className={`px-2.5 py-1 rounded-lg border font-bold ${
                    settings.cinematic.targetFps === fps
                      ? "bg-indigo-600 border-indigo-400 text-white"
                      : "bg-slate-950 border-slate-800 text-slate-400"
                  }`}
                >
                  {fps} FPS
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-1">
              Hyperrealistic Cinema Prompt Directive (Injected into Imagen &amp; Flow)
            </label>
            <textarea
              rows={3}
              value={settings.cinematic.realismDirective}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  cinematic: {
                    ...settings.cinematic,
                    realismDirective: e.target.value,
                  },
                })
              }
              className="w-full rounded-xl bg-slate-950 border border-slate-800 p-2.5 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
            />
          </div>
        </section>
      </div>

      {/* Active Skills Showcase */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 space-y-3">
        <h2 className="text-base font-bold flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-emerald-400" /> Active Cinematic &amp; Viral Algorithm Skills
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {CINEMATIC_AND_VIRAL_SKILLS.map((skill) => (
            <div
              key={skill.id}
              className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5 space-y-1.5"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-100">{skill.name}</span>
                <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-300">
                  {skill.layer}
                </span>
              </div>
              <p className="text-[11.5px] text-slate-400">{skill.summary}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
