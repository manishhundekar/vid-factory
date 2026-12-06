"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  LogOut,
  Plus,
  Save,
  Trash2,
  Upload,
} from "lucide-react";
import { PasscodeGate } from "@/components/studio/PasscodeGate";
import { AdminSettings, DEFAULT_ADMIN_SETTINGS } from "@/lib/adminSettings";
import {
  CharacterProfile,
  DEFAULT_CHARACTERS,
  VIDEO_STYLE_PRESETS,
} from "@/lib/creativeCatalog";
import {
  CURATED_IMAGE_MODELS,
  CURATED_TEXT_MODELS,
  isFreeTierModel,
  ModelOption,
} from "@/lib/geminiModels";
import { CINEMATIC_AND_VIRAL_SKILLS } from "@/lib/skills";

const CHARACTERS_STORAGE_KEY = "reel_studio_characters_v1";
const ACCENT_PALETTE = ["#0e7490", "#d97706", "#be123c", "#15803d", "#4338ca"];

type SettingsTab = "general" | "characters" | "templates";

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
  const [localMode, setLocalMode] = useState(false);
  const [passcode, setPasscode] = useState("");
  const [authError, setAuthError] = useState("");

  const [activeTab, setActiveTab] = useState<SettingsTab>("general");

  const [settings, setSettings] = useState<AdminSettings>(
    DEFAULT_ADMIN_SETTINGS
  );
  const [r2Configured, setR2Configured] = useState(false);
  const [localRenderEnabled, setLocalRenderEnabled] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState("");
  const [textModels, setTextModels] =
    useState<ModelOption[]>(CURATED_TEXT_MODELS);
  const [imageModels, setImageModels] =
    useState<ModelOption[]>(CURATED_IMAGE_MODELS);
  const [modelSource, setModelSource] = useState<string>("curated");

  // Characters State (managed right inside Settings -> Characters)
  const [characters, setCharacters] =
    useState<CharacterProfile[]>(DEFAULT_CHARACTERS);
  const [savingCharacters, setSavingCharacters] = useState(false);
  const [charName, setCharName] = useState("");
  const [charStyle, setCharStyle] =
    useState<CharacterProfile["style"]>("3D Cartoon");
  const [charDna, setCharDna] = useState("");
  const [charVoiceHint, setCharVoiceHint] = useState(
    "Hindi Energetic (hm_omega)"
  );
  const [charMsg, setCharMsg] = useState("");

  async function loadAdminSettings() {
    try {
      const rawChars = localStorage.getItem(CHARACTERS_STORAGE_KEY);
      if (rawChars) {
        const parsed = JSON.parse(rawChars);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setCharacters(parsed);
        }
      }
    } catch {
      // ignore
    }

    const [res, modRes, charRes] = await Promise.all([
      fetch("/api/settings"),
      fetch("/api/models"),
      fetch("/api/characters"),
    ]);
    if (res.ok) {
      const setData = await res.json();
      if (setData.settings) setSettings(setData.settings);
      setR2Configured(Boolean(setData.r2Configured));
      if (typeof setData.localRenderEnabled === "boolean") {
        setLocalRenderEnabled(setData.localRenderEnabled);
      }
    }
    if (modRes.ok) {
      const modData = await modRes.json();
      if (modData.textModels?.length) setTextModels(modData.textModels);
      if (modData.imageModels?.length) setImageModels(modData.imageModels);
      setModelSource(modData.source || "curated");
    }
    if (charRes.ok) {
      const charData = await charRes.json();
      if (
        charData.characters?.length &&
        (charData.persistedInR2 || charData.persistedLocally)
      ) {
        setCharacters(charData.characters);
      }
    }
  }

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((authData) => {
        setAuthed(Boolean(authData.authenticated));
        setConfigured(Boolean(authData.configured));
        if (authData.localMode) {
          setLocalMode(true);
          setLocalRenderEnabled(true);
        }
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

  async function handleSaveSettings() {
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
      } else {
        if (data.settings) setSettings(data.settings);
        if (data.persistedLocally) {
          setSaveMsg("Settings saved to local machine (.local-studio/).");
        } else if (data.warning) {
          setSaveMsg(data.warning);
        } else {
          setSaveMsg("Settings saved to Cloudflare R2.");
        }
      }
    } finally {
      setSaving(false);
    }
  }

  async function persistCharacters(nextChars: CharacterProfile[]) {
    setSavingCharacters(true);
    setCharacters(nextChars);
    try {
      localStorage.setItem(CHARACTERS_STORAGE_KEY, JSON.stringify(nextChars));
    } catch {
      // ignore
    }
    try {
      const res = await fetch("/api/characters", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ characters: nextChars }),
      });
      if (res.ok) {
        const d = await res.json();
        setCharMsg(
          d.persistedInR2
            ? "Character Bible synced to Cloudflare R2."
            : "Character Bible saved to local machine (.local-studio/)."
        );
      }
    } finally {
      setSavingCharacters(false);
    }
  }

  async function handleCreateCharacter(e: React.FormEvent) {
    e.preventDefault();
    if (!charName.trim() || charDna.trim().length < 8) {
      setCharMsg(
        "Enter a character name and at least 8 characters describing their look."
      );
      return;
    }
    const newChar: CharacterProfile = {
      id: `char_${Date.now().toString(36)}`,
      name: charName.trim(),
      style: charStyle,
      dna: charDna.trim(),
      voiceHint: charVoiceHint,
      accentColor: ACCENT_PALETTE[characters.length % ACCENT_PALETTE.length],
      createdAt: new Date().toISOString(),
    };
    await persistCharacters([...characters, newChar]);
    setCharName("");
    setCharDna("");
  }

  async function handleUploadCharacterRef(file: File, charId: string) {
    setCharMsg(`Uploading ${file.name}...`);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("jobId", charId);
      formData.append("kind", "character_ref");
      const res = await fetch("/api/upload", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Reference upload failed");
      const next = characters.map((c) =>
        c.id === charId ? { ...c, refImageKey: data.key } : c
      );
      await persistCharacters(next);
    } catch (err) {
      setCharMsg(err instanceof Error ? err.message : "Reference upload error");
    }
  }

  if (authed === null) {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center text-[#a1a7b3] text-sm">
        Loading Settings...
      </div>
    );
  }

  if (!authed) {
    return (
      <PasscodeGate
        title="Reel Factory Settings"
        subtitle="Sign in with your studio passcode to configure API tier, characters, templates, and render engines."
        buttonLabel="Unlock Settings"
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
      {/* Minimal Mobile-Responsive Top Bar */}
      <header className="sticky top-0 z-40 h-[54px] px-3.5 sm:px-6 bg-panel/95 backdrop-blur-md border-b border-white/[0.07] flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 sm:gap-5 min-w-0">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#a1a7b3] hover:text-white transition-colors whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Projects</span>
          </Link>
          <span className="text-white/15">/</span>
          <span className="font-display font-bold text-sm text-white truncate">
            Settings
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {activeTab !== "characters" && (
            <button
              type="button"
              onClick={handleSaveSettings}
              disabled={saving}
              className="px-3.5 py-2 rounded-md bg-tungsten hover:bg-tungsten-hover text-xs font-display font-bold text-tungsten-ink flex items-center gap-1.5 transition-colors disabled:opacity-50 whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? "Saving..." : "Save"}
            </button>
          )}
          {!localMode && (
            <button
              type="button"
              onClick={handleLogout}
              aria-label="Sign Out"
              className="p-2 rounded-md text-[#a1a7b3] hover:text-white hover:bg-surface transition-colors"
            >
              <LogOut className="w-4 h-4" />
            </button>
          )}
        </div>
      </header>

      {/* Settings Sub-Navigation Tabs (Scrollable on Mobile) */}
      <div className="border-b border-white/[0.07] bg-panel/60 px-3.5 sm:px-6">
        <div className="max-w-[1160px] mx-auto flex items-center gap-5 sm:gap-7 overflow-x-auto">
          {(
            [
              ["general", "API, Free Tier & Engine"],
              ["characters", `Characters (${characters.length})`],
              ["templates", "Scenes & Templates"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`py-3 text-xs sm:text-[13px] border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === id
                  ? "border-tungsten text-white font-semibold"
                  : "border-transparent text-[#9ca3af] hover:text-white font-medium"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <main className="max-w-[1160px] mx-auto px-3.5 sm:px-6 py-5 sm:py-6 space-y-5">
        {saveMsg && (
          <div className="rounded-md border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{saveMsg}</span>
          </div>
        )}

        {localRenderEnabled ? (
          <div className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200">
            Local Machine Mode active — Settings, characters, media, and renders
            are stored locally in{" "}
            <span className="font-mono text-white">.local-studio/</span>.
            Cloudflare R2 and passcode login are disabled; only{" "}
            <span className="font-mono text-white">GEMINI_API_KEY</span> is
            required.
          </div>
        ) : (
          !r2Configured && (
            <div className="rounded-md border border-tungsten/40 bg-tungsten/10 px-4 py-3 text-xs text-[#fde68a]">
              Cloudflare R2 env vars are not set yet. Settings and characters
              will save locally until R2 is connected.
            </div>
          )
        )}

        {/* TAB 1: API, FREE TIER & ENGINE */}
        {activeTab === "general" && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <section className="rounded-lg border border-white/[0.08] bg-panel p-4 sm:p-5 space-y-5">
              <div>
                <h2 className="font-display text-base font-bold text-white">
                  Free Tier Guard &amp; API Routing
                </h2>
                <p className="text-xs text-[#9ca3af] mt-0.5">
                  Control whether only free-tier Google API models are allowed
                  across the entire studio.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() =>
                    setSettings({ ...settings, freeKeyOnlyMode: true })
                  }
                  className={`p-3.5 rounded-md border text-left transition-colors ${
                    settings.freeKeyOnlyMode
                      ? "bg-emerald-500/10 border-emerald-500/60 text-white"
                      : "bg-inputbg border-white/[0.07] text-[#a1a7b3] hover:border-white/15"
                  }`}
                >
                  <strong className="block text-xs font-semibold text-white">
                    100% Free Key Guard (ON)
                  </strong>
                  <span className="text-[11px] text-[#9ca3af] block mt-0.5">
                    Locks free Gemini models &amp; blocks paid image API calls
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setSettings({ ...settings, freeKeyOnlyMode: false })
                  }
                  className={`p-3.5 rounded-md border text-left transition-colors ${
                    !settings.freeKeyOnlyMode
                      ? "bg-tungsten/12 border-tungsten/60 text-white"
                      : "bg-inputbg border-white/[0.07] text-[#a1a7b3] hover:border-white/15"
                  }`}
                >
                  <strong className="block text-xs font-semibold text-white">
                    Paid Billing Unlocked
                  </strong>
                  <span className="text-[11px] text-[#9ca3af] block mt-0.5">
                    Enables Gemini Pro, Search Grounding &amp; Paid Image API
                  </span>
                </button>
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
                  className="w-full rounded-md bg-inputbg border border-white/15 px-3 py-2.5 text-xs text-white focus:outline-none focus:border-tungsten"
                >
                  <option value="flow_manual_only">
                    Google Flow / Whisk Copy-Bridge + Upload (₹0)
                  </option>
                  <option value="hf_free_worker">
                    Hugging Face Space Free Worker — FLUX / SDXL (₹0)
                  </option>
                  <option value="gemini_paid_api">
                    Paid Gemini Image API (Billing-Enabled Key)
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
                    className="w-full rounded-md bg-inputbg border border-white/15 px-2.5 py-2.5 text-xs text-white focus:outline-none focus:border-tungsten"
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
                    className="w-full rounded-md bg-inputbg border border-white/15 px-2.5 py-2.5 text-xs text-white focus:outline-none focus:border-tungsten"
                  >
                    {imageModels.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="pt-3 border-t border-white/[0.06] text-[11.5px] text-[#8b92a1] space-y-1">
                <div className="font-semibold text-[#d1d5db]">
                  Zero-Cost Stack Summary
                </div>
                <p>
                  Scripts use free-tier Gemini (<span className="font-mono">gemini-4-hydrogen</span> /{" "}
                  <span className="font-mono">gemini-3.1-flash-lite</span>), voice uses open-source Kokoro/Indic TTS, renders run on GitHub Actions / HF Spaces, and R2 blocks writes at 9.0 GB to stay within the 10 GB free cap.
                </p>
              </div>
            </section>

            <section className="rounded-lg border border-white/[0.08] bg-panel p-4 sm:p-5 space-y-5">
              <div>
                <h2 className="font-display text-base font-bold text-white">
                  Render Engine, Voice &amp; Worker
                </h2>
                <p className="text-xs text-[#9ca3af] mt-0.5">
                  Configure how your videos are voiced and rendered in the cloud.
                </p>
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
                          ? "HTML/CSS timeline"
                          : "React/TSX engine"}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#a1a7b3] mb-2">
                  Voice &amp; Language Profile
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      ["hindi_kokoro", "Hindi", "Kokoro · 4 voices"],
                      ["english_kokoro", "English", "Kokoro · 6 voices"],
                      ["kannada_indic", "Kannada", "MMS / Indic"],
                    ] as const
                  ).map(([vp, label, desc]) => (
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
                        {label}
                      </strong>
                      <span className="text-[11px] text-[#6b7280]">{desc}</span>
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
                    className="w-full rounded-md bg-inputbg border border-white/15 px-3 py-2.5 text-xs text-white focus:outline-none focus:border-tungsten"
                  >
                    <option value="hm_omega">
                      hm_omega — Hindi Male (Dramatic Anchor)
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
              ) : settings.voiceProfile === "english_kokoro" ? (
                <div>
                  <label className="block text-xs font-medium text-[#a1a7b3] mb-1.5">
                    Kokoro English Voice Preset
                  </label>
                  <select
                    value={settings.kokoroEnglishVoice || "am_adam"}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        kokoroEnglishVoice: e.target
                          .value as AdminSettings["kokoroEnglishVoice"],
                      })
                    }
                    className="w-full rounded-md bg-inputbg border border-white/15 px-3 py-2.5 text-xs text-white focus:outline-none focus:border-tungsten"
                  >
                    <option value="am_adam">
                      am_adam — US Male (Cinema Narrator)
                    </option>
                    <option value="am_michael">
                      am_michael — US Male (Warm Documentary)
                    </option>
                    <option value="af_heart">
                      af_heart — US Female (Expressive Storyteller)
                    </option>
                    <option value="af_bella">
                      af_bella — US Female (Crisp Anchor)
                    </option>
                    <option value="bm_george">
                      bm_george — UK Male (Film Trailer)
                    </option>
                    <option value="bf_emma">
                      bf_emma — UK Female (Editorial)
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
                    className="w-full rounded-md bg-inputbg border border-white/15 px-3 py-2.5 text-xs text-white focus:outline-none focus:border-tungsten"
                  >
                    <option value="mms_tts_kan">
                      facebook/mms-tts-kan (Fast CPU)
                    </option>
                    <option value="indic_parler_tts">
                      ai4bharat/indic-parler-tts (Expressive Cinema)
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
                  className="w-full rounded-md bg-inputbg border border-white/15 px-3 py-2.5 text-xs text-white focus:outline-none focus:border-tungsten"
                >
                  <option value="gh_actions">
                    GitHub Actions (4 vCPU / 16 GB Ubuntu)
                  </option>
                  <option value="hf_space">
                    Hugging Face Spaces (16 GB Docker / ZeroGPU)
                  </option>
                  <option value="parallel_both">
                    Parallel Fan-Out: GH Actions + HF Space
                  </option>
                </select>
              </div>
            </section>
          </div>
        )}

        {/* TAB 2: CHARACTERS */}
        {activeTab === "characters" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <section className="lg:col-span-7 bg-panel border border-white/[0.08] rounded-lg p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-base font-bold text-white">
                  Saved Character Cast Bible
                </h2>
                <span className="text-xs text-[#6b7280] font-mono">
                  {characters.length} characters
                </span>
              </div>

              {characters.length === 0 ? (
                <div className="py-10 text-center text-xs text-[#a1a7b3] border border-dashed border-white/10 rounded-lg">
                  No characters yet. Create a realistic presenter or 3D/2D
                  cartoon character using the form.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {characters.map((ch) => (
                    <div
                      key={ch.id}
                      className="bg-canvas border border-white/[0.08] rounded-lg p-3.5 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div
                              className="w-9 h-9 rounded-md flex items-center justify-center font-display font-extrabold text-xs text-white shrink-0"
                              style={{
                                backgroundColor: ch.accentColor || "#d97706",
                              }}
                            >
                              {ch.name.slice(0, 2).toUpperCase()}
                            </div>
                            <div className="min-w-0">
                              <div className="font-display font-bold text-sm text-white truncate">
                                {ch.name}
                              </div>
                              <div className="text-[11px] text-[#6b7280] truncate">
                                {ch.style} · {ch.voiceHint}
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              void persistCharacters(
                                characters.filter((c) => c.id !== ch.id)
                              )
                            }
                            aria-label={`Delete ${ch.name}`}
                            className="p-1.5 rounded text-[#6b7280] hover:text-red-400 hover:bg-red-500/10"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <p className="text-xs text-[#a1a7b3] leading-relaxed">
                          {ch.dna}
                        </p>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/[0.06] text-[11px]">
                        <span className="text-[#6b7280] truncate">
                          {ch.refImageKey
                            ? `Ref: ${ch.refImageKey.split("/").pop()}`
                            : "No ref image"}
                        </span>
                        <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-surface border border-white/10 hover:border-tungsten/50 text-white font-medium cursor-pointer shrink-0">
                          <Upload className="w-3 h-3" /> Ref PNG
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) void handleUploadCharacterRef(f, ch.id);
                            }}
                          />
                        </label>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <form
              onSubmit={handleCreateCharacter}
              className="lg:col-span-5 bg-panel border border-white/[0.08] rounded-lg p-4 sm:p-5 space-y-4"
            >
              <h2 className="font-display text-base font-bold text-white">
                Add New Character
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#a1a7b3] mb-1.5">
                    Name
                  </label>
                  <input
                    type="text"
                    value={charName}
                    onChange={(e) => setCharName(e.target.value)}
                    placeholder="e.g. Chintu, Dr. Kavya"
                    className="w-full rounded-md bg-inputbg border border-white/15 px-3 py-2 text-xs text-white placeholder:text-[#6b7280] focus:outline-none focus:border-tungsten"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#a1a7b3] mb-1.5">
                    Style
                  </label>
                  <select
                    value={charStyle}
                    onChange={(e) =>
                      setCharStyle(e.target.value as CharacterProfile["style"])
                    }
                    className="w-full rounded-md bg-inputbg border border-white/15 px-3 py-2 text-xs text-white focus:outline-none focus:border-tungsten"
                  >
                    <option value="3D Cartoon">3D Cartoon (Pixar)</option>
                    <option value="2D Cartoon / Anime">
                      2D Cartoon / Anime
                    </option>
                    <option value="Realistic Human">Realistic Human</option>
                    <option value="Photorealistic Cinema">Cinema Actor</option>
                    <option value="Custom">Custom</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#a1a7b3] mb-1.5">
                  Character DNA (Face, Age, Hair, Outfit, Lighting)
                </label>
                <textarea
                  rows={4}
                  value={charDna}
                  onChange={(e) => setCharDna(e.target.value)}
                  placeholder="Describe consistent appearance details so every scene matches..."
                  className="w-full rounded-md bg-inputbg border border-white/15 p-3 text-xs text-white placeholder:text-[#6b7280] focus:outline-none focus:border-tungsten leading-relaxed"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#a1a7b3] mb-1.5">
                  Voice Note
                </label>
                <select
                  value={charVoiceHint}
                  onChange={(e) => setCharVoiceHint(e.target.value)}
                  className="w-full rounded-md bg-inputbg border border-white/15 px-3 py-2 text-xs text-white focus:outline-none focus:border-tungsten"
                >
                  <option value="Hindi Energetic (hm_omega)">
                    Hindi Male Anchor (hm_omega)
                  </option>
                  <option value="Hindi Deep Narrator (hm_psi)">
                    Hindi Deep Narrator (hm_psi)
                  </option>
                  <option value="Hindi Crisp Female (hf_alpha)">
                    Hindi Crisp Female (hf_alpha)
                  </option>
                  <option value="Hindi Expressive (hf_beta)">
                    Hindi Expressive (hf_beta)
                  </option>
                  <option value="Kannada Indic Narrator">
                    Kannada Indic Narrator
                  </option>
                </select>
              </div>

              {charMsg && <p className="text-xs text-emerald-400">{charMsg}</p>}

              <button
                type="submit"
                disabled={savingCharacters}
                className="w-full py-2.5 rounded-md bg-tungsten hover:bg-tungsten-hover text-xs font-display font-bold text-tungsten-ink flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" />
                {savingCharacters ? "Saving..." : "Save Character"}
              </button>
            </form>
          </div>
        )}

        {/* TAB 3: SCENES & TEMPLATES */}
        {activeTab === "templates" && (
          <div className="space-y-5">
            {/* Default Visual World Template Picker */}
            <section className="rounded-lg border border-white/[0.08] bg-panel p-4 sm:p-5 space-y-4">
              <div>
                <h2 className="font-display text-base font-bold text-white">
                  Default Video Style Templates
                </h2>
                <p className="text-xs text-[#9ca3af] mt-0.5">
                  Pick the default visual world used when starting new projects.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {VIDEO_STYLE_PRESETS.map((preset) => {
                  const selected = settings.defaultStylePreset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() =>
                        setSettings({
                          ...settings,
                          defaultStylePreset: preset.id,
                        })
                      }
                      className={`text-left rounded-lg border p-3.5 space-y-1.5 transition-colors ${
                        selected
                          ? "bg-tungsten/12 border-tungsten/70"
                          : "bg-canvas border-white/[0.08] hover:border-white/20"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display text-xs font-bold text-white">
                          {preset.label}
                        </span>
                        {selected && (
                          <span className="text-[10.5px] font-semibold text-tungsten">
                            Default
                          </span>
                        )}
                      </div>
                      <p className="text-[11.5px] text-[#9ca3af] leading-relaxed">
                        {preset.description}
                      </p>
                      <div className="text-[10.5px] text-[#6b7280] pt-1">
                        {preset.bestFor}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Scene Grading, LUTs & Typography */}
            <section className="rounded-lg border border-white/[0.08] bg-panel p-4 sm:p-5 space-y-4">
              <h2 className="font-display text-base font-bold text-white">
                Scene Grading, LUTs &amp; Captions
              </h2>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {(
                  [
                    ["Drama Contrast & Chiaroscuro", "dramaContrast"],
                    ["35mm Organic Film Grain", "filmGrain"],
                    ["Beat-Drop Camera Shake", "beatShakeIntensity"],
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
              </div>

              <div>
                <label className="block text-xs font-medium text-[#a1a7b3] mb-2">
                  Color Grade LUT Preset
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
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

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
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
                    className="w-full rounded-md bg-inputbg border border-white/15 px-3 py-2.5 text-xs text-white focus:outline-none focus:border-tungsten"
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
                  <label className="flex items-center gap-2 text-xs text-[#a1a7b3] cursor-pointer">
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
                    Whip Speed Ramp
                  </label>
                  <div className="flex p-0.5 rounded-md bg-inputbg border border-white/15">
                    {([30, 60] as const).map((fps) => (
                      <button
                        key={fps}
                        type="button"
                        onClick={() =>
                          setSettings({
                            ...settings,
                            cinematic: {
                              ...settings.cinematic,
                              targetFps: fps,
                            },
                          })
                        }
                        className={`px-3 py-1 rounded text-xs font-mono font-semibold transition-colors ${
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

            {/* Pipeline Skills */}
            <section className="rounded-lg border border-white/[0.08] bg-panel p-4 sm:p-5 space-y-3">
              <h2 className="font-display text-base font-bold text-white">
                Active Scene &amp; Director Skills
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {CINEMATIC_AND_VIRAL_SKILLS.map((skill, idx) => (
                  <div
                    key={skill.id}
                    className="rounded-md border border-white/[0.07] bg-canvas p-3.5 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-xs font-bold text-white">
                        0{idx + 1}. {skill.name}
                      </span>
                      <span className="text-[10.5px] font-mono text-[#6b7280]">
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
          </div>
        )}
      </main>
    </div>
  );
}
