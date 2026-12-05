"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, LogOut, Save } from "lucide-react";
import { PasscodeGate } from "@/components/studio/PasscodeGate";
import { AdminSettings, DEFAULT_ADMIN_SETTINGS } from "@/lib/adminSettings";
import { VIDEO_STYLE_PRESETS } from "@/lib/creativeCatalog";
import {
  CURATED_IMAGE_MODELS,
  CURATED_TEXT_MODELS,
  isFreeTierModel,
  ModelOption,
} from "@/lib/geminiModels";
import { CINEMATIC_AND_VIRAL_SKILLS } from "@/lib/skills";

const LUT_PRESETS: Array<{
  id: AdminSettings["cinematic"]["lutPreset"];
  label: string;
  swatch: string;
}> = [
  {
    id: "teal_orange_thriller",
    label: "Teal & Amber Thriller",
    swatch: "linear-gradient(135deg,#0e7490,#e5a00d)",
  },
  {
    id: "noir_breaking",
    label: "Crimson Breaking Noir",
    swatch: "linear-gradient(135deg,#18181b,#dc2626)",
  },
  {
    id: "golden_documentary",
    label: "Hyperrealistic Golden Doc",
    swatch: "linear-gradient(135deg,#451a03,#f59e0b)",
  },
  {
    id: "clean_tech",
    label: "Natural Human / Clean Tech",
    swatch: "linear-gradient(135deg,#0f172a,#38bdf8)",
  },
  {
    id: "vibrant_cartoon",
    label: "Vibrant Cartoon Pop",
    swatch: "linear-gradient(135deg,#2563eb,#fb923c)",
  },
];

export default function AdminPage() {
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [configured, setConfigured] = useState(true);
  const [passcode, setPasscode] = useState("");
  const [authError, setAuthError] = useState("");
  const [settings, setSettings] = useState<AdminSettings>(
    DEFAULT_ADMIN_SETTINGS
  );
  const [r2Configured, setR2Configured] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState("");
  const [textModels, setTextModels] =
    useState<ModelOption[]>(CURATED_TEXT_MODELS);
  const [imageModels, setImageModels] =
    useState<ModelOption[]>(CURATED_IMAGE_MODELS);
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
          void loadAdminSettings();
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
      <div className="min-h-screen bg-canvas flex items-center justify-center text-[#a1a7b3] text-sm">
        Loading Admin Control Plane...
      </div>
    );
  }

  if (!authed) {
    return (
      <PasscodeGate
        title="Reel Factory Admin Login"
        subtitle="Sign in with your configured access passcode to edit cloud render and API settings."
        buttonLabel="Unlock Admin"
        passcode={passcode}
        onPasscodeChange={setPasscode}
        onSubmit={handleLogin}
        authConfigured={configured}
        authError={authError}
        showBackToStudio
      />
    );
  }

  const displayedTextModels = settings.freeKeyOnlyMode
    ? textModels.filter((m) => m.freeTier || isFreeTierModel(m.id))
    : textModels;
  const effectiveTextModels =
    displayedTextModels.length > 0 ? displayedTextModels : textModels;

  return (
    <div className="min-h-screen bg-canvas text-[#f3f4f6]">
      {/* Consistent 3-Zone Top Bar */}
      <header className="sticky top-0 z-40 h-[54px] px-5 bg-panel/95 backdrop-blur-md border-b border-white/[0.07] flex items-center justify-between gap-8">
        <Link
          href="/"
          className="font-display font-extrabold text-[15px] tracking-tight text-white whitespace-nowrap shrink-0"
        >
          Reel Factory
        </Link>

        <nav className="flex items-center gap-6 overflow-x-auto">
          <Link
            href="/"
            className="h-[54px] flex items-center text-[13px] font-medium text-[#a1a7b3] hover:text-white border-b-2 border-transparent transition-colors whitespace-nowrap shrink-0"
          >
            Studio Workspace
          </Link>
          <span className="h-[54px] flex items-center text-[13px] font-semibold text-white border-b-2 border-tungsten whitespace-nowrap shrink-0">
            Admin Settings
          </span>
        </nav>

        <div className="shrink-0">
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="px-4 py-2 rounded-md bg-tungsten hover:bg-tungsten-hover text-xs font-display font-bold text-tungsten-ink flex items-center gap-1.5 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? "Saving..." : "Save to R2"}
          </button>
        </div>
      </header>

      <main className="max-w-[1280px] mx-auto px-5 sm:px-6 py-6 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4 pb-4 border-b border-white/[0.07]">
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-white">
              Admin Control Plane — Free-Key Guard, Engine &amp; Cinema Grade
            </h1>
            <p className="text-xs sm:text-sm text-[#a1a7b3] mt-1">
              Configure render engine, Hindi/Kannada voices, default visual
              world, Free Google API Key routing, and post-production LUT
              grading.
            </p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 text-xs text-[#a1a7b3] hover:text-white transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" /> Sign Out
          </button>
        </div>

        {saveMsg && (
          <div className="rounded-md border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{saveMsg}</span>
          </div>
        )}

        {!r2Configured && (
          <div className="rounded-md border border-tungsten/40 bg-tungsten/10 px-4 py-3 text-xs text-[#fde68a]">
            Cloudflare R2 env vars are not detected yet. Add{" "}
            <code className="font-mono">R2_ACCOUNT_ID</code>,{" "}
            <code className="font-mono">R2_BUCKET</code>,{" "}
            <code className="font-mono">R2_ACCESS_KEY_ID</code>, and{" "}
            <code className="font-mono">R2_SECRET_ACCESS_KEY</code> to persist
            settings across sessions.
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* LEFT: API Cost Guard, Core Engine & Voices */}
          <section className="rounded-lg border border-white/[0.07] bg-panel p-5 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-white">
                API Cost Guard, Engine &amp; Voice
              </h2>
              <span className="text-[11px] text-emerald-400 font-medium">
                Zero-Extra-Account Mode
              </span>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#a1a7b3] mb-2">
                Google API Key Tier Mode
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() =>
                    setSettings({ ...settings, freeKeyOnlyMode: true })
                  }
                  className={`p-3 rounded-md border text-left transition-colors ${
                    settings.freeKeyOnlyMode
                      ? "bg-tungsten/12 border-tungsten/60 text-white"
                      : "bg-inputbg border-white/[0.07] text-[#a1a7b3] hover:border-white/15"
                  }`}
                >
                  <strong className="block text-xs font-semibold text-white">
                    100% Free Key Guard
                  </strong>
                  <span className="text-[11px] text-[#6b7280]">
                    Only free-tier Gemini models allowed
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setSettings({ ...settings, freeKeyOnlyMode: false })
                  }
                  className={`p-3 rounded-md border text-left transition-colors ${
                    !settings.freeKeyOnlyMode
                      ? "bg-tungsten/12 border-tungsten/60 text-white"
                      : "bg-inputbg border-white/[0.07] text-[#a1a7b3] hover:border-white/15"
                  }`}
                >
                  <strong className="block text-xs font-semibold text-white">
                    Paid Billing Enabled
                  </strong>
                  <span className="text-[11px] text-[#6b7280]">
                    Unlocks Nano Banana / Pro API
                  </span>
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#a1a7b3] mb-1.5">
                Image &amp; Cartoon Generation Provider
              </label>
              <select
                value={settings.imageProvider}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    imageProvider: e.target
                      .value as AdminSettings["imageProvider"],
                  })
                }
                className="w-full rounded-md bg-inputbg border border-white/15 px-3 py-2 text-xs text-white focus:outline-none focus:border-tungsten"
              >
                <option value="flow_manual_only">
                  Google Flow / Whisk Copy-Bridge + Upload (₹0 API Cost)
                </option>
                <option value="hf_free_worker">
                  Hugging Face Space Free Worker — FLUX.1 / Cartoon SDXL (₹0)
                </option>
                <option value="gemini_paid_api">
                  Paid Gemini Image API (Requires Billing-Enabled Key)
                </option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#a1a7b3] mb-2">
                Programmatic Render Engine
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                {(["hyperframes", "remotion"] as const).map((eng) => (
                  <button
                    key={eng}
                    type="button"
                    onClick={() =>
                      setSettings({ ...settings, videoEngine: eng })
                    }
                    className={`p-3 rounded-md border text-left transition-colors ${
                      settings.videoEngine === eng
                        ? "bg-tungsten/12 border-tungsten/60 text-white"
                        : "bg-inputbg border-white/[0.07] text-[#a1a7b3] hover:border-white/15"
                    }`}
                  >
                    <strong className="block text-xs font-semibold text-white">
                      {eng === "hyperframes" ? "HyperFrames" : "Remotion"}
                    </strong>
                    <span className="text-[11px] text-[#6b7280]">
                      {eng === "hyperframes"
                        ? "Apache 2.0 HTML/CSS timeline"
                        : "React/TSX composition engine"}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#a1a7b3] mb-2">
                Voice &amp; Language Profile (Hindi + Kannada)
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                {(["hindi_kokoro", "kannada_indic"] as const).map((vp) => (
                  <button
                    key={vp}
                    type="button"
                    onClick={() =>
                      setSettings({ ...settings, voiceProfile: vp })
                    }
                    className={`p-3 rounded-md border text-left transition-colors ${
                      settings.voiceProfile === vp
                        ? "bg-tungsten/12 border-tungsten/60 text-white"
                        : "bg-inputbg border-white/[0.07] text-[#a1a7b3] hover:border-white/15"
                    }`}
                  >
                    <strong className="block text-xs font-semibold text-white">
                      {vp === "hindi_kokoro"
                        ? "Hindi (Kokoro-82M)"
                        : "Kannada (Open Indic TTS)"}
                    </strong>
                    <span className="text-[11px] text-[#6b7280]">
                      {vp === "hindi_kokoro"
                        ? "Devanagari · 4 voices"
                        : "Meta MMS-TTS / AI4Bharat"}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {settings.voiceProfile === "hindi_kokoro" ? (
              <div>
                <label className="block text-xs font-medium text-[#a1a7b3] mb-1.5">
                  Kokoro Hindi Voice Preset
                </label>
                <select
                  value={settings.kokoroHindiVoice}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      kokoroHindiVoice: e.target
                        .value as AdminSettings["kokoroHindiVoice"],
                    })
                  }
                  className="w-full rounded-md bg-inputbg border border-white/15 px-3 py-2 text-xs text-white focus:outline-none focus:border-tungsten"
                >
                  <option value="hm_omega">
                    hm_omega — Hindi Male (Dramatic News Anchor)
                  </option>
                  <option value="hm_psi">
                    hm_psi — Hindi Male (Deep Narrator)
                  </option>
                  <option value="hf_alpha">
                    hf_alpha — Hindi Female (Crisp Alpha)
                  </option>
                  <option value="hf_beta">
                    hf_beta — Hindi Female (Expressive Beta)
                  </option>
                </select>
              </div>
            ) : (
              <div>
                <label className="block text-xs font-medium text-[#a1a7b3] mb-1.5">
                  Kannada Open-Source Engine
                </label>
                <select
                  value={settings.kannadaEngine}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      kannadaEngine: e.target
                        .value as AdminSettings["kannadaEngine"],
                    })
                  }
                  className="w-full rounded-md bg-inputbg border border-white/15 px-3 py-2 text-xs text-white focus:outline-none focus:border-tungsten"
                >
                  <option value="mms_tts_kan">
                    facebook/mms-tts-kan (Fast CPU on GitHub Actions)
                  </option>
                  <option value="indic_parler_tts">
                    ai4bharat/indic-parler-tts (Expressive Cinema — HF ZeroGPU)
                  </option>
                </select>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#a1a7b3] mb-1.5">
                Cloud Execution Target
              </label>
              <select
                value={settings.executionTarget}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    executionTarget: e.target
                      .value as AdminSettings["executionTarget"],
                  })
                }
                className="w-full rounded-md bg-inputbg border border-white/15 px-3 py-2 text-xs text-white focus:outline-none focus:border-tungsten"
              >
                <option value="gh_actions">
                  Primary: GitHub Actions (4 vCPU / 16 GB Ubuntu)
                </option>
                <option value="hf_space">
                  Secondary: Hugging Face Spaces (16 GB Docker / ZeroGPU)
                </option>
                <option value="parallel_both">
                  Parallel Fan-Out: GH Actions + HF Space Together
                </option>
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-[#a1a7b3]">
                    Default Script Model
                  </label>
                  <span className="text-[10px] font-mono text-emerald-400">
                    {modelSource === "live_api" ? "Live Key" : "Curated"}
                  </span>
                </div>
                <select
                  value={settings.textModel}
                  onChange={(e) =>
                    setSettings({ ...settings, textModel: e.target.value })
                  }
                  className="w-full rounded-md bg-inputbg border border-white/15 px-2.5 py-2 text-xs text-white focus:outline-none focus:border-tungsten"
                >
                  {effectiveTextModels.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#a1a7b3] mb-1">
                  Default Paid Image Model
                </label>
                <select
                  value={settings.imageModel}
                  onChange={(e) =>
                    setSettings({ ...settings, imageModel: e.target.value })
                  }
                  className="w-full rounded-md bg-inputbg border border-white/15 px-2.5 py-2 text-xs text-white focus:outline-none focus:border-tungsten"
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

          {/* RIGHT: Default Visual World & Post-Production Grade */}
          <section className="rounded-lg border border-white/[0.07] bg-panel p-5 space-y-4">
            <h2 className="font-display text-base font-bold text-white">
              Default Visual Style &amp; Cinema Grading
            </h2>

            <div>
              <label className="block text-xs font-medium text-[#a1a7b3] mb-1.5">
                Default Video Style Template
              </label>
              <select
                value={settings.defaultStylePreset}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    defaultStylePreset: e.target
                      .value as AdminSettings["defaultStylePreset"],
                  })
                }
                className="w-full rounded-md bg-inputbg border border-white/15 px-3 py-2 text-xs text-white focus:outline-none focus:border-tungsten"
              >
                {VIDEO_STYLE_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label} — {p.bestFor}
                  </option>
                ))}
              </select>
            </div>

            {(
              [
                ["Drama Contrast & Chiaroscuro", "dramaContrast"],
                ["35mm Organic Film Grain", "filmGrain"],
                ["Beat-Drop Camera Shake & Impact", "beatShakeIntensity"],
                ["Cinema Vignette Darkness", "vignetteStrength"],
              ] as const
            ).map(([label, key]) => (
              <div key={key} className="space-y-1.5">
                <div className="flex justify-between text-xs text-[#a1a7b3]">
                  <span>{label}</span>
                  <strong className="font-mono tabular-nums text-white">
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
                  className="w-full accent-tungsten"
                />
              </div>
            ))}

            <div>
              <label className="block text-xs font-medium text-[#a1a7b3] mb-2">
                Color Grade LUT Preset
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {LUT_PRESETS.map((lut) => (
                  <button
                    key={lut.id}
                    type="button"
                    onClick={() =>
                      setSettings({
                        ...settings,
                        cinematic: {
                          ...settings.cinematic,
                          lutPreset: lut.id,
                        },
                      })
                    }
                    className={`flex items-center gap-2.5 p-2.5 rounded-md border text-xs font-medium text-left transition-colors ${
                      settings.cinematic.lutPreset === lut.id
                        ? "bg-tungsten/12 border-tungsten/60 text-white"
                        : "bg-inputbg border-white/[0.07] text-[#a1a7b3] hover:border-white/15"
                    }`}
                  >
                    <span
                      className="w-7 h-5 rounded shrink-0"
                      style={{ background: lut.swatch }}
                    />
                    <span className="truncate">{lut.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end pt-1">
              <div>
                <label className="block text-xs font-medium text-[#a1a7b3] mb-1.5">
                  Caption Typography Style
                </label>
                <select
                  value={settings.cinematic.captionStyle}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      cinematic: {
                        ...settings.cinematic,
                        captionStyle: e.target
                          .value as AdminSettings["cinematic"]["captionStyle"],
                      },
                    })
                  }
                  className="w-full rounded-md bg-inputbg border border-white/15 px-3 py-2 text-xs text-white focus:outline-none focus:border-tungsten"
                >
                  <option value="karaoke_pop">
                    Word-Pop Karaoke Highlight
                  </option>
                  <option value="cinematic_subtitle">
                    Cinema Anamorphic Subtitle
                  </option>
                  <option value="bold_impact">
                    High-Contrast Breaking Impact
                  </option>
                </select>
              </div>

              <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-2 text-xs text-[#a1a7b3] cursor-pointer whitespace-nowrap">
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
                    className="accent-tungsten"
                  />
                  Whip Ramp
                </label>
                <div className="flex p-0.5 rounded-md bg-inputbg border border-white/15">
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
                      className={`px-2.5 py-1 rounded text-xs font-mono font-semibold transition-colors ${
                        settings.cinematic.targetFps === fps
                          ? "bg-elevated text-white"
                          : "text-[#6b7280] hover:text-white"
                      }`}
                    >
                      {fps}fps
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#a1a7b3] mb-1.5">
                Default Cinema Realism Prompt Directive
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
                className="w-full rounded-md bg-inputbg border border-white/15 p-2.5 text-xs text-white focus:outline-none focus:border-tungsten leading-relaxed"
              />
            </div>
          </section>
        </div>

        {/* Active Pipeline Skills */}
        <section className="rounded-lg border border-white/[0.07] bg-panel p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-base font-bold text-white">
              Active Cinematic &amp; Multi-Style Pipeline Skills
            </h2>
            <span className="text-xs text-[#6b7280]">
              6 modules automatically wired across script, visuals, and worker
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {CINEMATIC_AND_VIRAL_SKILLS.map((skill, idx) => (
              <div
                key={skill.id}
                className="rounded-md border border-white/[0.07] bg-canvas p-4 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-xs font-bold text-white">
                    0{idx + 1}. {skill.name}
                  </span>
                  <span className="text-[11px] font-mono text-[#6b7280]">
                    {skill.layer}
                  </span>
                </div>
                <p className="text-xs text-[#a1a7b3] leading-relaxed">
                  {skill.summary}
                </p>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
