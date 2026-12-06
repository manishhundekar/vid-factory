"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  CopyPlus,
  Download,
  Film,
  Globe,
  Image as ImageIcon,
  MessageSquare,
  Plus,
  Rocket,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
  UserPlus,
  Users,
} from "lucide-react";
import { AdminSettings } from "@/lib/adminSettings";
import {
  buildMasterCharacterSheet,
  CharacterProfile,
  getStylePreset,
  injectCharacterDnaIntoPrompt,
  ProductionMode,
  VIDEO_STYLE_PRESETS,
  VideoStylePreset,
} from "@/lib/creativeCatalog";
import { isFreeTierModel, ModelOption } from "@/lib/geminiModels";
import { ReelManifest, ReelScene } from "@/lib/timelineSchema";
import { RealMediaItem, RealMediaPicker } from "./RealMediaPicker";
import { RenderProgressTracker } from "./RenderProgressTracker";

interface DirectorWorkspaceProps {
  settings: AdminSettings;
  onUpdateSettings: (patch: Partial<AdminSettings>) => void;
  productionMode: ProductionMode;
  onProductionModeChange: (mode: ProductionMode) => void;
  stylePreset: VideoStylePreset;
  onStylePresetChange: (preset: VideoStylePreset) => void;
  customArtDirection: string;
  onCustomArtDirectionChange: (val: string) => void;
  sceneCountHint: "quick" | "auto" | "story";
  onSceneCountHintChange: (val: "quick" | "auto" | "story") => void;
  freeKeyOnlyMode: boolean;
  characters: CharacterProfile[];
  activeCastIds: string[];
  onToggleActiveCast: (charId: string) => void;
  onCreateCharacter: (char: {
    name: string;
    style: CharacterProfile["style"];
    dna: string;
  }) => Promise<void>;
  onGoToDiscovery: () => void;
  topic: string;
  onTopicChange: (val: string) => void;
  textModels: ModelOption[];
  imageModels: ModelOption[];
  selectedTextModel: string;
  onSelectTextModel: (val: string) => void;
  selectedImageModel: string;
  onSelectImageModel: (val: string) => void;
  modelSource: string;
  audioMode:
    | "synth_thriller_bed"
    | "r2_cc0"
    | "custom_r2_mp3"
    | "ig_native_bpm_sync";
  onAudioModeChange: (
    val:
      | "synth_thriller_bed"
      | "r2_cc0"
      | "custom_r2_mp3"
      | "ig_native_bpm_sync"
  ) => void;
  targetBpm: number;
  onTargetBpmChange: (val: number) => void;
  igAudioTitle: string;
  onIgAudioTitleChange: (val: string) => void;
  manifest: ReelManifest | null;
  onUpdateManifest: (next: ReelManifest, saveDraft?: boolean) => void;
  imagenPreviews: Record<string, string>;
  videoPreviews: Record<string, string>;
  localRenderEnabled: boolean;
  busyMsg: string;
  onGenerateScript: () => void;
  onGenerateImagen: (sceneId: string, prompt: string) => void;
  onGenerateAllMissingImages: () => void;
  onUploadToR2: (
    file: File,
    kind: "flow_clip" | "flow_image" | "custom_bgm",
    sceneId?: string
  ) => void;
  onStageRealMedia: (sceneId: string, item: RealMediaItem) => Promise<void>;
  onDispatchRender: () => void;
  renderStatus: {
    jobId: string;
    stage: string;
    progress: number;
    message: string;
    downloadUrl: string | null;
    videoReady: boolean;
  } | null;
  onCopyFeedback: (msg: string) => void;
}

const STYLE_STAGE_BG: Record<VideoStylePreset, string> = {
  cinema:
    "bg-[radial-gradient(circle_at_72%_22%,rgba(229,160,13,0.34),transparent_52%),radial-gradient(circle_at_22%_76%,rgba(14,116,144,0.42),transparent_56%),linear-gradient(175deg,#0b1922_0%,#111820_48%,#090b0f_100%)]",
  realistic_human:
    "bg-[radial-gradient(circle_at_50%_28%,rgba(251,191,36,0.24),transparent_55%),linear-gradient(180deg,#1a1715_0%,#141312_52%,#0a0a0b_100%)]",
  cartoon_3d:
    "bg-[radial-gradient(circle_at_74%_22%,rgba(56,189,248,0.4),transparent_52%),radial-gradient(circle_at_20%_72%,rgba(251,146,60,0.36),transparent_56%),linear-gradient(180deg,#172554_0%,#1e293b_52%,#0f172a_100%)]",
  cartoon_2d:
    "bg-[radial-gradient(circle_at_65%_24%,rgba(245,158,11,0.4),transparent_52%),radial-gradient(circle_at_25%_75%,rgba(239,68,68,0.28),transparent_55%),linear-gradient(180deg,#271710_0%,#181316_55%,#0c0a0d_100%)]",
  documentary:
    "bg-[radial-gradient(circle_at_55%_24%,rgba(148,163,184,0.22),transparent_55%),linear-gradient(180deg,#17191d_0%,#101215_58%,#090a0c_100%)]",
  custom:
    "bg-[radial-gradient(circle_at_50%_30%,rgba(34,197,94,0.22),transparent_55%),linear-gradient(180deg,#111815_0%,#0d1114_55%,#080a0c_100%)]",
};

const PRODUCTION_MODES: Array<{
  id: ProductionMode;
  label: string;
  desc: string;
}> = [
  {
    id: "cinematic_world",
    label: "Cinematic World",
    desc: "Full-bleed short film shots, smooth motion & movie subtitles (no boxes)",
  },
  {
    id: "character_film",
    label: "Character Short Film",
    desc: "Pre-built cast leads lip-sync dialogue scenes with locked appearance",
  },
  {
    id: "real_news",
    label: "Real News / Doc",
    desc: "Real photos & footage with source credits and clean lower-thirds",
  },
];

const CAMERA_MOVE_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "dolly_in", label: "Slow Dolly In (Zoom In)" },
  { value: "dolly_out", label: "Pull Back (Dolly Out)" },
  { value: "pan_left", label: "Cinematic Pan Left" },
  { value: "pan_right", label: "Cinematic Pan Right" },
  { value: "handheld_push", label: "Handheld Cinema Push" },
  { value: "whip_zoom", label: "Impact Whip Zoom" },
  { value: "static_lock", label: "Locked Tripod Frame" },
];

export function DirectorWorkspace({
  settings,
  onUpdateSettings,
  productionMode,
  onProductionModeChange,
  stylePreset,
  onStylePresetChange,
  customArtDirection,
  onCustomArtDirectionChange,
  sceneCountHint,
  onSceneCountHintChange,
  freeKeyOnlyMode,
  characters,
  activeCastIds,
  onToggleActiveCast,
  onCreateCharacter,
  onGoToDiscovery,
  topic,
  onTopicChange,
  textModels,
  imageModels,
  selectedTextModel,
  onSelectTextModel,
  selectedImageModel,
  onSelectImageModel,
  modelSource,
  audioMode,
  onAudioModeChange,
  targetBpm,
  onTargetBpmChange,
  igAudioTitle,
  onIgAudioTitleChange,
  manifest,
  onUpdateManifest,
  imagenPreviews,
  videoPreviews,
  localRenderEnabled,
  busyMsg,
  onGenerateScript,
  onGenerateImagen,
  onGenerateAllMissingImages,
  onUploadToR2,
  onStageRealMedia,
  onDispatchRender,
  renderStatus,
  onCopyFeedback,
}: DirectorWorkspaceProps) {
  const [mobilePane, setMobilePane] = useState<"brief" | "stage" | "inspector">(
    "brief"
  );
  const [leftTab, setLeftTab] = useState<
    "brief" | "style" | "voiceover" | "audio"
  >("brief");
  const [selectedSceneIdx, setSelectedSceneIdx] = useState(0);
  const [showSafeZones, setShowSafeZones] = useState(false);
  const [realMediaOpen, setRealMediaOpen] = useState(false);
  const [stagingRealId, setStagingRealId] = useState<string | null>(null);

  // Quick inline pre-built character form in Style & Cast tab
  const [showNewCharForm, setShowNewCharForm] = useState(false);
  const [newCharName, setNewCharName] = useState("");
  const [newCharStyle, setNewCharStyle] =
    useState<CharacterProfile["style"]>("Realistic Human");
  const [newCharDna, setNewCharDna] = useState("");
  const [creatingChar, setCreatingChar] = useState(false);

  const visibleTextModels = freeKeyOnlyMode
    ? textModels.filter((m) => m.freeTier || isFreeTierModel(m.id))
    : textModels;
  const effectiveTextModels =
    visibleTextModels.length > 0 ? visibleTextModels : textModels;

  const scenes = manifest?.scenes || [];
  const safeIdx =
    scenes.length > 0 ? Math.min(selectedSceneIdx, scenes.length - 1) : 0;
  const activeScene: ReelScene | null = scenes[safeIdx] || null;
  const totalDuration = scenes.reduce(
    (sum, s) => sum + (Number(s.targetDurationSec) || 0),
    0
  );
  const activeStyleMeta = getStylePreset(stylePreset);

  const activeVoiceLabel =
    settings.voiceProfile === "english_kokoro"
      ? "English"
      : settings.voiceProfile === "kannada_indic"
      ? "Kannada"
      : "Hindi";

  function updateScene(idx: number, patch: Partial<ReelScene>) {
    if (!manifest) return;
    const nextScenes = manifest.scenes.map((sc, i) =>
      i === idx ? { ...sc, ...patch } : sc
    );
    onUpdateManifest({ ...manifest, scenes: nextScenes });
  }

  function handleAddScene() {
    const defaultOverlay =
      productionMode === "real_news" ? "lower_third" : "clean_cinema";
    if (!manifest) {
      const starter: ReelManifest = {
        jobId: `manual_${Date.now().toString(36)}`,
        createdAt: new Date().toISOString(),
        topicTitle: topic.trim() || "Custom Studio Short Film",
        productionMode,
        stylePreset,
        customArtDirection,
        characters: characters.filter((c) => activeCastIds.includes(c.id)),
        igHookAngle: "Custom directed vertical sequence",
        ytShortsAngle: "Manual storyboard composition",
        loopLine: "",
        hashtags: [],
        captionCopy: "",
        voice: {
          fullScript:
            "Write or paste your narration script here before rendering.",
          speakingSpeed: 1.05,
        },
        audio: {
          mode: audioMode,
          targetBpm,
          igAudioTitle,
        },
        scenes: [
          {
            id: "scene_1",
            targetDurationSec: 4.0,
            mediaKind: productionMode === "real_news" ? "photo" : "video",
            sceneRole:
              productionMode === "real_news"
                ? "real_footage"
                : "cinematic_broll",
            overlayMode: defaultOverlay,
            visualType:
              productionMode === "real_news" ? "imagen_kenburns" : "flow_video",
            headline: "Opening Establishing Shot",
            subtext: "",
            highlightWord: "OPENING",
            spokenLine: "",
            realMediaQuery: topic.trim().slice(0, 80) || "India cinema",
            imagenPrompt: `${customArtDirection || activeStyleMeta.defaultDirective}. Opening establishing vertical 9:16 shot.`,
            flowPrompt: `${customArtDirection || activeStyleMeta.defaultDirective}. Smooth slow dolly-in establishing vertical 9:16 shot, natural atmospheric lighting.`,
            cameraMove: "dolly_in",
            sfxCue: "boom",
          },
        ],
        assetKeys: { imagenStills: {}, flowClips: {} },
        settings,
      };
      onUpdateManifest(starter, true);
      setSelectedSceneIdx(0);
      return;
    }
    if (manifest.scenes.length >= 16) return;
    const nextNum = manifest.scenes.length + 1;
    const newScene: ReelScene = {
      id: `scene_${Date.now().toString(36).slice(-4)}_${nextNum}`,
      targetDurationSec: 4.0,
      mediaKind: productionMode === "real_news" ? "photo" : "video",
      sceneRole:
        productionMode === "real_news" ? "real_footage" : "cinematic_broll",
      overlayMode: defaultOverlay,
      visualType:
        productionMode === "real_news" ? "imagen_kenburns" : "flow_video",
      headline: `Scene ${nextNum}`,
      subtext: "",
      highlightWord: `SCENE ${nextNum}`,
      spokenLine: "",
      realMediaQuery: manifest.topicTitle.slice(0, 80),
      imagenPrompt: `${customArtDirection || activeStyleMeta.defaultDirective}. Scene ${nextNum} vertical 9:16 composition.`,
      flowPrompt: `${customArtDirection || activeStyleMeta.defaultDirective}. Scene ${nextNum} cinematic vertical 9:16 camera motion.`,
      cameraMove: "dolly_in",
      sfxCue: "whoosh",
    };
    const nextScenes = [...manifest.scenes, newScene];
    onUpdateManifest({ ...manifest, scenes: nextScenes }, true);
    setSelectedSceneIdx(nextScenes.length - 1);
  }

  function handleDuplicateScene() {
    if (!manifest || !activeScene || manifest.scenes.length >= 16) return;
    const copy: ReelScene = {
      ...activeScene,
      id: `scene_${Date.now().toString(36).slice(-4)}`,
      headline: `${activeScene.headline} (Copy)`.slice(0, 90),
    };
    const nextScenes = [...manifest.scenes];
    nextScenes.splice(safeIdx + 1, 0, copy);
    onUpdateManifest({ ...manifest, scenes: nextScenes }, true);
    setSelectedSceneIdx(safeIdx + 1);
  }

  function handleMoveScene(dir: -1 | 1) {
    if (!manifest) return;
    const target = safeIdx + dir;
    if (target < 0 || target >= manifest.scenes.length) return;
    const nextScenes = [...manifest.scenes];
    const tmp = nextScenes[safeIdx];
    nextScenes[safeIdx] = nextScenes[target];
    nextScenes[target] = tmp;
    onUpdateManifest({ ...manifest, scenes: nextScenes }, true);
    setSelectedSceneIdx(target);
  }

  function handleDeleteScene() {
    if (!manifest || manifest.scenes.length <= 1) return;
    const nextScenes = manifest.scenes.filter((_, i) => i !== safeIdx);
    onUpdateManifest({ ...manifest, scenes: nextScenes }, true);
    setSelectedSceneIdx(Math.max(0, safeIdx - 1));
  }

  function handleCopyAllPrompts() {
    if (!manifest) return;

    // Collect every character referenced by scenes or selected in active cast
    const referencedIds = new Set<string>(activeCastIds);
    for (const s of manifest.scenes) {
      for (const cid of s.characterIds || []) {
        referencedIds.add(cid);
      }
    }
    const castList = characters.filter((c) => referencedIds.has(c.id));
    const masterSheet = buildMasterCharacterSheet(castList);

    const blocks = manifest.scenes.map((s, idx) => {
      const kind =
        s.mediaKind === "video" || s.visualType === "flow_video"
          ? "video"
          : "photo";
      const base =
        kind === "video"
          ? s.flowPrompt || s.imagenPrompt || s.headline
          : s.imagenPrompt || s.flowPrompt || s.headline;
      const enriched = injectCharacterDnaIntoPrompt(
        base,
        s.characterIds,
        characters
      );
      const speaker =
        s.speakerName ||
        (s.characterIds?.[0]
          ? characters.find((c) => c.id === s.characterIds?.[0])?.name
          : "");
      const spoken = (s.spokenLine || "").trim();
      const lines = [
        `[Scene ${idx + 1} (${s.id}) · ${kind.toUpperCase()} · ${s.targetDurationSec}s · Camera: ${s.cameraMove} · SFX: ${s.sfxCue}]`,
        `Visual Prompt: ${enriched}`,
      ];
      if (spoken) {
        lines.push(
          `Spoken dialogue${speaker ? ` (${speaker})` : ""}: "${spoken}"`
        );
      }
      return lines.join("\n");
    });

    const output = [
      masterSheet,
      `WORLD STYLE: ${activeStyleMeta.label} (${activeVoiceLabel})`,
      ...blocks,
    ]
      .filter(Boolean)
      .join("\n\n");

    void navigator.clipboard.writeText(output);
    onCopyFeedback(
      "Copied all prompts with Character Consistency Sheet & Spoken Dialogue."
    );
  }

  async function handleQuickCreateCharacter(e: React.FormEvent) {
    e.preventDefault();
    if (!newCharName.trim() || newCharDna.trim().length < 8) return;
    setCreatingChar(true);
    try {
      await onCreateCharacter({
        name: newCharName.trim(),
        style: newCharStyle,
        dna: newCharDna.trim(),
      });
      setNewCharName("");
      setNewCharDna("");
      setShowNewCharForm(false);
    } finally {
      setCreatingChar(false);
    }
  }

  const activeSceneMediaKind: "photo" | "video" = activeScene
    ? activeScene.mediaKind === "video" ||
      (!activeScene.mediaKind &&
        (activeScene.visualType === "flow_video" ||
          activeScene.sceneRole === "character_talking"))
      ? "video"
      : "photo"
    : "photo";

  const activeSceneOverlayMode: "clean_cinema" | "lower_third" | "card" =
    activeScene?.overlayMode ||
    (activeScene?.visualType === "stat_chart" ||
    activeScene?.visualType === "news_cutout" ||
    activeScene?.visualType === "hook_card"
      ? "card"
      : productionMode === "real_news"
      ? "lower_third"
      : "clean_cinema");

  const activeSceneStagedImage = activeScene
    ? manifest?.assetKeys?.imagenStills?.[activeScene.id]
    : undefined;
  const activeSceneStagedClip = activeScene
    ? manifest?.assetKeys?.flowClips?.[activeScene.id]
    : undefined;

  const activeScenePreviewImageUrl = activeScene
    ? imagenPreviews[activeScene.id] ||
      (activeSceneStagedImage
        ? `/api/asset?key=${encodeURIComponent(activeSceneStagedImage)}`
        : undefined)
    : undefined;

  const activeScenePreviewVideoUrl = activeScene
    ? videoPreviews[activeScene.id] ||
      (activeSceneStagedClip
        ? `/api/asset?key=${encodeURIComponent(activeSceneStagedClip)}`
        : undefined)
    : undefined;

  const activeSceneRawPrompt = activeScene
    ? activeSceneMediaKind === "video"
      ? activeScene.flowPrompt || activeScene.imagenPrompt || ""
      : activeScene.imagenPrompt || activeScene.flowPrompt || ""
    : "";

  const activeScenePromptWithDna = activeScene
    ? injectCharacterDnaIntoPrompt(
        activeSceneRawPrompt,
        activeScene.characterIds,
        characters
      )
    : "";

  const voiceWordCount = (manifest?.voice.fullScript || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;

  const activeCastNames = characters
    .filter((c) => activeCastIds.includes(c.id))
    .map((c) => c.name);

  return (
    <div className="flex flex-col min-h-[calc(100vh-54px)]">
      {/* Mobile Pane Switcher (< lg) */}
      <div className="lg:hidden sticky top-[54px] z-30 bg-panel border-b border-white/[0.08] grid grid-cols-3 text-xs">
        {(
          [
            ["brief", "1. Studio"],
            ["stage", `2. Preview (${scenes.length})`],
            ["inspector", "3. Scene"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setMobilePane(id)}
            className={`py-2.5 text-center font-semibold border-b-2 transition-colors ${
              mobilePane === id
                ? "border-tungsten text-white bg-surface/50"
                : "border-transparent text-[#8b92a1]"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* 3-Pane NLE Studio Canvas (Responsive: tabbed on mobile, 3-pane on lg+) */}
      <div className="grid grid-cols-1 lg:grid-cols-[345px_minmax(0,1fr)_355px] flex-1">
        {/* LEFT RAIL: Brief | Style & Cast | Voiceover | Audio & Copy */}
        <aside
          className={`${
            mobilePane === "brief" ? "flex" : "hidden lg:flex"
          } bg-panel border-b lg:border-b-0 lg:border-r border-white/[0.07] flex-col min-w-0`}
        >
          <div className="flex items-center gap-3.5 px-4 border-b border-white/[0.07] overflow-x-auto">
            {(
              [
                ["brief", "Brief"],
                ["style", "Style & Cast"],
                ["voiceover", "Voiceover"],
                ["audio", "Audio & Copy"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setLeftTab(id)}
                className={`py-3 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  leftTab === id
                    ? "border-tungsten text-white"
                    : "border-transparent text-[#6b7280] hover:text-[#a1a7b3]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* TAB 1: BRIEF */}
          {leftTab === "brief" && (
            <div className="p-4 space-y-4 overflow-y-auto flex-1">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[#a1a7b3]">
                    Story / Video Prompt
                  </span>
                  <button
                    type="button"
                    onClick={onGoToDiscovery}
                    className="text-[11px] text-tungsten hover:underline whitespace-nowrap"
                  >
                    Pick from India News
                  </button>
                </div>
                <textarea
                  rows={4}
                  value={topic}
                  onChange={(e) => onTopicChange(e.target.value)}
                  placeholder={activeStyleMeta.sampleTopic}
                  className="w-full rounded-md bg-inputbg border border-white/15 p-2.5 text-xs text-white placeholder:text-[#6b7280] focus:outline-none focus:border-tungsten leading-relaxed"
                />
              </div>

              {/* Language Dropdown right after Prompt Textarea */}
              <div>
                <label className="block text-xs font-medium text-[#a1a7b3] mb-1.5">
                  Script &amp; Narration Language
                </label>
                <select
                  value={settings.voiceProfile}
                  onChange={(e) =>
                    onUpdateSettings({
                      voiceProfile: e.target
                        .value as AdminSettings["voiceProfile"],
                    })
                  }
                  className="w-full rounded-md bg-inputbg border border-white/15 px-2.5 py-2 text-xs text-white focus:outline-none focus:border-tungsten"
                >
                  <option value="english_kokoro">English (Kokoro TTS)</option>
                  <option value="kannada_indic">Kannada (Indic TTS)</option>
                  <option value="hindi_kokoro">Hindi (Kokoro TTS)</option>
                </select>
              </div>

              {/* Active Style & Cast Quick Summary */}
              <button
                type="button"
                onClick={() => setLeftTab("style")}
                className="w-full rounded-md bg-surface border border-white/[0.08] hover:border-tungsten/45 px-3 py-2.5 text-left transition-colors"
              >
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-[#8b92a1] font-medium flex items-center gap-1.5">
                    <Sparkles className="w-3 h-3 text-tungsten" />
                    World &amp; Cast
                  </span>
                  <span className="text-tungsten font-semibold">Edit →</span>
                </div>
                <div className="text-xs font-semibold text-white mt-1 truncate">
                  {
                    PRODUCTION_MODES.find((m) => m.id === productionMode)
                      ?.label
                  }{" "}
                  · {activeStyleMeta.shortLabel}
                </div>
                <div className="text-[10.5px] text-[#9ca3af] truncate mt-0.5">
                  {activeCastNames.length > 0
                    ? `Pre-Built Cast: ${activeCastNames.join(", ")}`
                    : "No recurring characters locked (scene-driven)"}
                </div>
              </button>

              {/* Models & Pacing */}
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] font-medium text-[#a1a7b3]">
                      Script Model
                    </label>
                    <span className="text-[10px] text-emerald-400 font-mono">
                      {modelSource === "live_api" ? "Live" : "Curated"}
                    </span>
                  </div>
                  <select
                    value={selectedTextModel}
                    onChange={(e) => onSelectTextModel(e.target.value)}
                    className="w-full rounded-md bg-inputbg border border-white/15 px-2 py-2 text-[11.5px] text-white focus:outline-none focus:border-tungsten"
                  >
                    {effectiveTextModels.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#a1a7b3] mb-1">
                    Scene Pacing
                  </label>
                  <select
                    value={sceneCountHint}
                    onChange={(e) =>
                      onSceneCountHintChange(
                        e.target.value as typeof sceneCountHint
                      )
                    }
                    className="w-full rounded-md bg-inputbg border border-white/15 px-2 py-2 text-[11.5px] text-white focus:outline-none focus:border-tungsten"
                  >
                    <option value="quick">Quick (3–4 scenes)</option>
                    <option value="auto">Standard (5–7 scenes)</option>
                    <option value="story">Short Film (7–9 scenes)</option>
                  </select>
                </div>
              </div>

              {!freeKeyOnlyMode && (
                <div>
                  <label className="block text-[11px] font-medium text-[#a1a7b3] mb-1">
                    Paid Gemini Image Model
                  </label>
                  <select
                    value={selectedImageModel}
                    onChange={(e) => onSelectImageModel(e.target.value)}
                    className="w-full rounded-md bg-inputbg border border-white/15 px-2.5 py-2 text-[11.5px] text-white focus:outline-none focus:border-tungsten"
                  >
                    {imageModels.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <button
                type="button"
                onClick={onGenerateScript}
                disabled={!topic.trim() || Boolean(busyMsg)}
                className="w-full py-2.5 rounded-md bg-tungsten hover:bg-tungsten-hover text-xs font-display font-bold text-tungsten-ink transition-colors disabled:opacity-40"
              >
                {freeKeyOnlyMode
                  ? `Generate ${activeVoiceLabel} Storyboard (1 Free Call)`
                  : `Generate ${activeVoiceLabel} Script & Storyboard`}
              </button>

              {manifest && (
                <div className="pt-3 border-t border-white/[0.07] space-y-2">
                  <div className="text-[11px] font-medium text-[#a1a7b3]">
                    Batch Media Actions
                  </div>
                  <div
                    className={
                      !freeKeyOnlyMode
                        ? "grid grid-cols-2 gap-2"
                        : "grid grid-cols-1 gap-2"
                    }
                  >
                    <button
                      type="button"
                      onClick={handleCopyAllPrompts}
                      className="px-2.5 py-2 rounded-md bg-surface border border-white/10 hover:border-tungsten/50 text-[11px] font-semibold text-white flex items-center justify-center gap-1 transition-colors"
                    >
                      <Copy className="w-3 h-3" /> Copy All Prompts
                    </button>
                    {!freeKeyOnlyMode && (
                      <button
                        type="button"
                        onClick={onGenerateAllMissingImages}
                        disabled={Boolean(busyMsg)}
                        className="px-2.5 py-2 rounded-md bg-surface border border-white/10 hover:border-tungsten/50 text-[11px] font-semibold text-white flex items-center justify-center gap-1 transition-colors disabled:opacity-40"
                      >
                        <ImageIcon className="w-3 h-3" /> Gen Missing
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: STYLE & CAST (Unified Production Mode + Visual World + Pre-Built Character Bible) */}
          {leftTab === "style" && (
            <div className="p-4 space-y-4 overflow-y-auto flex-1">
              {/* 1. Unified Production Mode */}
              <div>
                <div className="text-xs font-semibold text-white mb-1.5">
                  Production Mode
                </div>
                <div className="space-y-1.5">
                  {PRODUCTION_MODES.map((mode) => {
                    const active = productionMode === mode.id;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => onProductionModeChange(mode.id)}
                        className={`w-full px-3 py-2 rounded-md border text-left transition-colors ${
                          active
                            ? "bg-tungsten/14 border-tungsten/60 text-white"
                            : "bg-inputbg border-white/[0.07] text-[#a1a7b3] hover:border-white/15"
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs font-semibold text-white">
                          <span>{mode.label}</span>
                          {active && <Check className="w-3.5 h-3.5 text-tungsten" />}
                        </div>
                        <div className="text-[10.5px] text-[#8b92a1] mt-0.5 leading-snug">
                          {mode.desc}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 2. Visual World Style */}
              <div>
                <div className="text-xs font-semibold text-white mb-1.5">
                  Visual Style
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {VIDEO_STYLE_PRESETS.map((preset) => {
                    const active = stylePreset === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => onStylePresetChange(preset.id)}
                        className={`px-2.5 py-2 rounded-md border text-left transition-colors ${
                          active
                            ? "bg-tungsten/15 border-tungsten/60 text-white"
                            : "bg-inputbg border-white/[0.07] text-[#a1a7b3] hover:text-white hover:border-white/15"
                        }`}
                      >
                        <div className="text-[11.5px] font-semibold truncate">
                          {preset.shortLabel}
                        </div>
                        <div className="text-[10px] text-[#7c8392] truncate mt-0.5">
                          {preset.bestFor}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 3. Art Direction Override */}
              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="font-medium text-[#a1a7b3]">
                    Art Direction Directive
                  </span>
                  <span className="text-[10.5px] text-[#6b7280]">
                    Baked into all prompts
                  </span>
                </div>
                <textarea
                  rows={2}
                  value={customArtDirection}
                  onChange={(e) => onCustomArtDirectionChange(e.target.value)}
                  className="w-full rounded-md bg-inputbg border border-white/15 p-2 text-[11.5px] text-[#d1d5db] focus:outline-none focus:border-tungsten leading-relaxed"
                />
              </div>

              {/* 4. Pre-Built Character Cast (Strict Character Consistency) */}
              <div className="pt-3 border-t border-white/[0.07] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-white flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-tungsten" />
                    Pre-Built Cast ({activeCastIds.length} locked)
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowNewCharForm((v) => !v)}
                      className="text-[11px] font-semibold text-tungsten hover:underline flex items-center gap-0.5"
                    >
                      <UserPlus className="w-3 h-3" />
                      {showNewCharForm ? "Cancel" : "New"}
                    </button>
                    <Link
                      href="/admin"
                      className="text-[11px] text-[#8b92a1] hover:text-white"
                    >
                      All
                    </Link>
                  </div>
                </div>
                <p className="text-[10.5px] text-[#7c8392] leading-snug">
                  Checked characters have their exact face, clothing, and traits
                  locked into every scene prompt so characters never change mid-film.
                </p>

                {showNewCharForm && (
                  <form
                    onSubmit={handleQuickCreateCharacter}
                    className="p-2.5 rounded-md bg-surface border border-tungsten/35 space-y-2"
                  >
                    <div className="grid grid-cols-2 gap-1.5">
                      <input
                        type="text"
                        value={newCharName}
                        onChange={(e) => setNewCharName(e.target.value)}
                        placeholder="Name (e.g. Vikram)"
                        required
                        className="rounded bg-inputbg border border-white/15 px-2 py-1.5 text-[11px] text-white placeholder:text-[#6b7280] focus:outline-none focus:border-tungsten"
                      />
                      <select
                        value={newCharStyle}
                        onChange={(e) =>
                          setNewCharStyle(
                            e.target.value as CharacterProfile["style"]
                          )
                        }
                        className="rounded bg-inputbg border border-white/15 px-2 py-1.5 text-[11px] text-white focus:outline-none focus:border-tungsten"
                      >
                        <option value="Realistic Human">Realistic Human</option>
                        <option value="Cinematic Hero">Cinematic Hero</option>
                        <option value="3D Cartoon">3D Cartoon</option>
                        <option value="2D Anime">2D Anime</option>
                      </select>
                    </div>
                    <textarea
                      rows={2}
                      value={newCharDna}
                      onChange={(e) => setNewCharDna(e.target.value)}
                      placeholder="Locked visual DNA: age, face, hair, signature jacket/outfit, lighting..."
                      required
                      className="w-full rounded bg-inputbg border border-white/15 p-2 text-[11px] text-white placeholder:text-[#6b7280] focus:outline-none focus:border-tungsten"
                    />
                    <button
                      type="submit"
                      disabled={creatingChar}
                      className="w-full py-1.5 rounded bg-tungsten hover:bg-tungsten-hover text-[11px] font-display font-bold text-tungsten-ink disabled:opacity-50"
                    >
                      {creatingChar ? "Saving..." : "Save & Lock Character"}
                    </button>
                  </form>
                )}

                <div className="space-y-1.5 max-h-[210px] overflow-y-auto pr-0.5">
                  {characters.map((ch) => {
                    const checked = activeCastIds.includes(ch.id);
                    return (
                      <label
                        key={ch.id}
                        className={`block px-2.5 py-2 rounded-md border cursor-pointer transition-colors ${
                          checked
                            ? "bg-tungsten/10 border-tungsten/50"
                            : "bg-inputbg border-white/[0.07] hover:border-white/15"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="truncate text-white font-semibold">
                            {ch.name}{" "}
                            <span className="font-normal text-[#8b92a1]">
                              · {ch.style}
                            </span>
                          </span>
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => onToggleActiveCast(ch.id)}
                            className="accent-tungsten shrink-0"
                          />
                        </div>
                        <div className="text-[10px] text-[#8b92a1] line-clamp-2 mt-0.5 leading-snug">
                          {ch.dna}
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: VOICEOVER (Now holds Programmatic Render Engine, Voice & Language Profile, Voice Presets + Script) */}
          {leftTab === "voiceover" && (
            <div className="p-4 space-y-4 overflow-y-auto flex-1">
              {/* Programmatic Render Engine */}
              <div>
                <label className="block text-xs font-medium text-[#a1a7b3] mb-1.5">
                  Programmatic Render Engine
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(["hyperframes", "remotion"] as const).map((eng) => (
                    <button
                      key={eng}
                      type="button"
                      onClick={() => onUpdateSettings({ videoEngine: eng })}
                      className={`p-2.5 rounded-md border text-left transition-colors ${
                        settings.videoEngine === eng
                          ? "bg-tungsten/12 border-tungsten/60 text-white"
                          : "bg-inputbg border-white/[0.07] text-[#a1a7b3] hover:border-white/15"
                      }`}
                    >
                      <strong className="block text-xs font-semibold text-white">
                        {eng === "hyperframes" ? "HyperFrames" : "Remotion"}
                      </strong>
                      <span className="text-[10.5px] text-[#6b7280]">
                        {eng === "hyperframes"
                          ? "HTML/CSS cinema"
                          : "React/TSX engine"}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Voice & Language Profile */}
              <div>
                <label className="block text-xs font-medium text-[#a1a7b3] mb-1.5">
                  Voice &amp; Language Profile
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      ["hindi_kokoro", "Hindi", "Kokoro"],
                      ["english_kokoro", "English", "Kokoro"],
                      ["kannada_indic", "Kannada", "Indic"],
                    ] as const
                  ).map(([vp, title, sub]) => (
                    <button
                      key={vp}
                      type="button"
                      onClick={() => onUpdateSettings({ voiceProfile: vp })}
                      className={`p-2 rounded-md border text-left transition-colors ${
                        settings.voiceProfile === vp
                          ? "bg-tungsten/12 border-tungsten/60 text-white"
                          : "bg-inputbg border-white/[0.07] text-[#a1a7b3] hover:border-white/15"
                      }`}
                    >
                      <strong className="block text-[11.5px] font-semibold text-white">
                        {title}
                      </strong>
                      <span className="text-[10px] text-[#6b7280]">{sub}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Dynamic Voice Preset */}
              {settings.voiceProfile === "hindi_kokoro" && (
                <div>
                  <label className="block text-xs font-medium text-[#a1a7b3] mb-1.5">
                    Kokoro Hindi Voice Preset
                  </label>
                  <select
                    value={settings.kokoroHindiVoice}
                    onChange={(e) =>
                      onUpdateSettings({
                        kokoroHindiVoice: e.target
                          .value as AdminSettings["kokoroHindiVoice"],
                      })
                    }
                    className="w-full rounded-md bg-inputbg border border-white/15 px-2.5 py-2 text-xs text-white focus:outline-none focus:border-tungsten"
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
              )}

              {settings.voiceProfile === "english_kokoro" && (
                <div>
                  <label className="block text-xs font-medium text-[#a1a7b3] mb-1.5">
                    Kokoro English Voice Preset
                  </label>
                  <select
                    value={settings.kokoroEnglishVoice || "am_adam"}
                    onChange={(e) =>
                      onUpdateSettings({
                        kokoroEnglishVoice: e.target
                          .value as AdminSettings["kokoroEnglishVoice"],
                      })
                    }
                    className="w-full rounded-md bg-inputbg border border-white/15 px-2.5 py-2 text-xs text-white focus:outline-none focus:border-tungsten"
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
              )}

              {settings.voiceProfile === "kannada_indic" && (
                <div>
                  <label className="block text-xs font-medium text-[#a1a7b3] mb-1.5">
                    Kannada Voice Engine
                  </label>
                  <select
                    value={settings.kannadaEngine}
                    onChange={(e) =>
                      onUpdateSettings({
                        kannadaEngine: e.target
                          .value as AdminSettings["kannadaEngine"],
                      })
                    }
                    className="w-full rounded-md bg-inputbg border border-white/15 px-2.5 py-2 text-xs text-white focus:outline-none focus:border-tungsten"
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

              {/* Voiceover Script */}
              <div className="pt-3 border-t border-white/[0.07] space-y-2.5">
                {manifest ? (
                  <>
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[#a1a7b3]">
                        Voiceover Script ({activeVoiceLabel})
                      </span>
                      <span className="font-mono tabular-nums text-[11px] text-[#6b7280]">
                        {voiceWordCount} words · ~
                        {Math.round(voiceWordCount / 2.6)}s
                      </span>
                    </div>
                    <textarea
                      rows={9}
                      value={manifest.voice.fullScript}
                      onChange={(e) =>
                        onUpdateManifest({
                          ...manifest,
                          voice: {
                            ...manifest.voice,
                            fullScript: e.target.value,
                          },
                        })
                      }
                      className="w-full rounded-md bg-inputbg border border-white/15 p-2.5 text-xs text-white leading-relaxed focus:outline-none focus:border-tungsten"
                    />
                    <div className="space-y-1">
                      <div className="flex justify-between text-xs text-[#a1a7b3]">
                        <span>Speaking Speed</span>
                        <strong className="font-mono tabular-nums text-white">
                          {manifest.voice.speakingSpeed.toFixed(2)}x
                        </strong>
                      </div>
                      <input
                        type="range"
                        min={85}
                        max={130}
                        value={Math.round(manifest.voice.speakingSpeed * 100)}
                        onChange={(e) =>
                          onUpdateManifest({
                            ...manifest,
                            voice: {
                              ...manifest.voice,
                              speakingSpeed: Number(e.target.value) / 100,
                            },
                          })
                        }
                        className="w-full accent-tungsten"
                      />
                    </div>
                  </>
                ) : (
                  <div className="text-xs text-[#a1a7b3] py-6 text-center">
                    Generate a storyboard or click{" "}
                    <strong className="text-white">+ Add Scene</strong> on the
                    timeline to edit the voiceover script.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 4: AUDIO & COPY */}
          {leftTab === "audio" && (
            <div className="p-4 space-y-4 overflow-y-auto flex-1">
              <div>
                <label className="block text-xs font-medium text-[#a1a7b3] mb-1.5">
                  Beat-Sync Audio Mode
                </label>
                <select
                  value={audioMode}
                  onChange={(e) =>
                    onAudioModeChange(e.target.value as typeof audioMode)
                  }
                  className="w-full rounded-md bg-inputbg border border-white/15 px-2.5 py-2 text-xs text-white focus:outline-none focus:border-tungsten"
                >
                  <option value="synth_thriller_bed">
                    Built-in Dramatic Thriller Beat (₹0)
                  </option>
                  <option value="ig_native_bpm_sync">
                    IG Native Audio Sync (Voice + SFX BPM)
                  </option>
                  <option value="custom_r2_mp3">
                    Upload Custom MP3 / WAV
                  </option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-medium text-[#a1a7b3] mb-1.5">
                    Target BPM
                  </label>
                  <input
                    type="number"
                    min={70}
                    max={175}
                    value={targetBpm}
                    onChange={(e) => onTargetBpmChange(Number(e.target.value))}
                    className="w-full rounded-md bg-inputbg border border-white/15 px-2.5 py-2 text-xs font-mono tabular-nums text-white focus:outline-none focus:border-tungsten"
                  />
                </div>
                {audioMode === "custom_r2_mp3" ? (
                  <div>
                    <label className="block text-xs font-medium text-[#a1a7b3] mb-1.5">
                      Custom Audio File
                    </label>
                    <label className="flex items-center justify-center gap-1.5 w-full rounded-md bg-surface border border-white/15 hover:border-tungsten/50 px-2.5 py-2 text-xs font-medium text-white cursor-pointer">
                      <Upload className="w-3.5 h-3.5" /> Upload MP3
                      <input
                        type="file"
                        accept="audio/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) onUploadToR2(f, "custom_bgm");
                        }}
                      />
                    </label>
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-medium text-[#a1a7b3] mb-1.5">
                      IG Audio Reference
                    </label>
                    <input
                      type="text"
                      value={igAudioTitle}
                      onChange={(e) => onIgAudioTitleChange(e.target.value)}
                      placeholder="Trending 128 BPM"
                      className="w-full rounded-md bg-inputbg border border-white/15 px-2.5 py-2 text-xs text-white placeholder:text-[#6b7280] focus:outline-none focus:border-tungsten"
                    />
                  </div>
                )}
              </div>

              {manifest && (
                <div className="pt-3 border-t border-white/[0.07] space-y-3">
                  <div>
                    <div className="text-[11px] font-medium text-[#a1a7b3] mb-1">
                      Opening Hook Angle
                    </div>
                    <div className="p-2.5 rounded-md bg-surface border border-white/[0.06] text-xs text-[#d1d5db]">
                      {manifest.igHookAngle}
                    </div>
                  </div>
                  {manifest.loopLine && (
                    <div>
                      <div className="text-[11px] font-medium text-[#a1a7b3] mb-1">
                        Seamless Loop Line
                      </div>
                      <div className="p-2.5 rounded-md bg-surface border border-white/[0.06] text-xs text-[#d1d5db]">
                        {manifest.loopLine}
                      </div>
                    </div>
                  )}
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[11px] font-medium text-[#a1a7b3]">
                        Post Caption &amp; Hashtags
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          const fullCopy = `${manifest.captionCopy} ${manifest.hashtags.join(" ")}`.trim();
                          void navigator.clipboard.writeText(fullCopy);
                          onCopyFeedback("Copied caption and hashtags.");
                        }}
                        className="text-[11px] text-tungsten hover:underline"
                      >
                        Copy
                      </button>
                    </div>
                    <textarea
                      rows={3}
                      value={manifest.captionCopy}
                      onChange={(e) =>
                        onUpdateManifest({
                          ...manifest,
                          captionCopy: e.target.value,
                        })
                      }
                      className="w-full rounded-md bg-inputbg border border-white/15 p-2.5 text-xs text-white focus:outline-none focus:border-tungsten"
                    />
                  </div>
                </div>
              )}
            </div>
          )}
        </aside>

        {/* CENTER STAGE: 9:16 Vertical Preview Monitor + Flexible Timeline + Render Dock */}
        <section
          className={`${
            mobilePane === "stage" ? "flex" : "hidden lg:flex"
          } bg-canvas flex-col justify-between min-w-0`}
        >
          <div className="flex-1 flex flex-col items-center justify-center px-3.5 sm:px-5 py-4 sm:py-5">
            {/* Monitor Top Controls */}
            <div className="w-full flex flex-wrap items-center justify-between gap-2 mb-3 text-xs text-[#a1a7b3]">
              <div className="flex items-center gap-2">
                <strong className="font-display text-white">
                  9:16 Cinema Monitor
                </strong>
                <span>·</span>
                <span className="font-mono tabular-nums">
                  {activeScene
                    ? `Scene ${safeIdx + 1} / ${scenes.length}`
                    : "No scenes yet"}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowSafeZones((v) => !v)}
                className={`px-3 py-1.5 rounded-md border text-xs font-medium transition-colors whitespace-nowrap ${
                  showSafeZones
                    ? "bg-tungsten/15 border-tungsten/60 text-tungsten"
                    : "bg-surface border-white/10 text-[#a1a7b3] hover:text-white"
                }`}
              >
                IG / YT Safe Zones
              </button>
            </div>

            {/* 9:16 Stage Canvas */}
            <div
              className={`w-[272px] aspect-[9/16] rounded-2xl border border-white/15 relative overflow-hidden shadow-2xl flex flex-col justify-end ${STYLE_STAGE_BG[stylePreset]}`}
            >
              {activeSceneMediaKind === "video" && activeScenePreviewVideoUrl ? (
                <video
                  key={activeScenePreviewVideoUrl}
                  src={activeScenePreviewVideoUrl}
                  muted
                  loop
                  autoPlay
                  playsInline
                  className="absolute inset-0 w-full h-full object-cover"
                />
              ) : activeSceneMediaKind === "photo" &&
                activeScenePreviewImageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={activeScenePreviewImageUrl}
                  alt={activeScene?.headline || "Scene preview"}
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 w-full h-full object-cover"
                />
              ) : null}

              {/* Subtle cinematic bottom scrim */}
              <div
                className={`absolute inset-0 pointer-events-none ${
                  activeSceneOverlayMode === "clean_cinema"
                    ? "bg-gradient-to-t from-black/75 via-transparent to-black/25"
                    : "bg-gradient-to-t from-black/90 via-black/15 to-black/40"
                }`}
              />

              {/* On-Screen Editorial Source Credit (Only when filled) */}
              {activeScene?.mediaSourceCredit && (
                <div className="absolute top-3.5 right-3 z-10 max-w-[220px] truncate rounded bg-black/65 px-2 py-0.5 text-[9px] font-medium text-white/85">
                  {activeScene.mediaSourceCredit}
                </div>
              )}

              {/* Empty Media Indicator */}
              {!(
                (activeSceneMediaKind === "video" &&
                  activeScenePreviewVideoUrl) ||
                (activeSceneMediaKind === "photo" && activeScenePreviewImageUrl)
              ) && (
                <div className="absolute inset-x-5 top-16 bottom-36 flex flex-col items-center justify-center text-center z-10">
                  {activeSceneOverlayMode === "card" &&
                  activeScene?.chartData &&
                  activeScene.chartData.length > 0 ? (
                    <div className="w-full space-y-2.5 bg-black/60 p-3 rounded-lg border border-white/10">
                      {activeScene.chartData.slice(0, 4).map((row) => (
                        <div key={row.label} className="text-left">
                          <div className="flex justify-between text-[10px] text-white/90 mb-1">
                            <span className="truncate">{row.label}</span>
                            <span className="font-mono tabular-nums">
                              {row.value}
                            </span>
                          </div>
                          <div className="h-1.5 rounded bg-white/15 overflow-hidden">
                            <div
                              className="h-full bg-tungsten rounded"
                              style={{
                                width: `${Math.min(100, Math.max(12, row.value))}%`,
                              }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="px-3.5 py-2.5 rounded-lg border border-dashed border-white/25 bg-black/40 text-[11px] font-mono text-white/75 space-y-1">
                      <div>
                        {activeScene
                          ? `Needs ${activeSceneMediaKind.toUpperCase()}`
                          : "No scenes yet"}
                      </div>
                      {activeScene?.speakerName && (
                        <div className="text-[10px] text-tungsten">
                          Cast: {activeScene.speakerName}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Bottom Overlay: Clean Cinema Subtitles vs Lower-Third / Card */}
              <div className="relative z-10 px-4 pb-12 text-center space-y-1.5">
                {activeSceneOverlayMode === "clean_cinema" ? (
                  activeScene?.spokenLine ? (
                    <p className="text-[11px] font-semibold text-white leading-snug drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)] line-clamp-3">
                      {activeScene.spokenLine}
                    </p>
                  ) : (
                    <span className="text-[10px] text-white/60 font-mono">
                      Clean Cinema Frame (No Title Overlay)
                    </span>
                  )
                ) : (
                  <div className="text-left space-y-1">
                    {activeScene?.speakerName && (
                      <div className="inline-block bg-tungsten px-2 py-0.5 rounded text-[9.5px] font-display font-bold text-tungsten-ink">
                        {activeScene.speakerName}
                      </div>
                    )}
                    <h2 className="font-display text-[15px] font-extrabold text-white leading-tight drop-shadow">
                      {activeScene?.headline || activeStyleMeta.label}
                    </h2>
                    {activeScene?.spokenLine && (
                      <p className="text-[10.5px] text-white/90 leading-snug line-clamp-3">
                        &ldquo;{activeScene.spokenLine}&rdquo;
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Toggleable IG / YT Safe-Zone Overlay */}
              {showSafeZones && (
                <div className="absolute inset-0 pointer-events-none z-20">
                  <div className="absolute top-0 inset-x-0 h-[11%] bg-red-500/15 border-b border-dashed border-red-400/70 flex items-end justify-center pb-1 font-mono text-[9px] text-red-200">
                    TOP UI MARGIN
                  </div>
                  <div className="absolute top-[44%] right-0 w-[18%] h-[34%] bg-red-500/15 border-y border-l border-dashed border-red-400/70 flex items-center justify-center font-mono text-[9px] text-red-200 [writing-mode:vertical-rl]">
                    IG / YT ICONS
                  </div>
                  <div className="absolute bottom-0 inset-x-0 h-[22%] bg-red-500/15 border-t border-dashed border-red-400/70 flex items-start justify-center pt-1 font-mono text-[9px] text-red-200">
                    CAPTION &amp; AUDIO BAR
                  </div>
                </div>
              )}
            </div>

            <div className="w-full max-w-[520px] flex items-center justify-between mt-3 text-[11px] font-mono tabular-nums text-[#a1a7b3]">
              <span>
                {activeScene
                  ? `${activeSceneOverlayMode.replace("_", " ")} · ${activeScene.cameraMove} · 1080×1920`
                  : "1080×1920 Vertical Cinema"}
              </span>
              <span>
                {totalDuration.toFixed(1)}s · {settings.cinematic.targetFps}fps
              </span>
            </div>
          </div>

          {/* Flexible Horizontal NLE Scene Timeline */}
          <div className="border-t border-white/[0.07] bg-panel px-4 py-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs">
                <strong className="font-display text-white">
                  Scene Timeline
                </strong>
                <span className="font-mono tabular-nums text-[#6b7280]">
                  {scenes.length} shots
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleAddScene}
                  className="px-2.5 py-1 rounded bg-surface border border-white/10 hover:border-tungsten/60 text-[11px] font-semibold text-white flex items-center gap-1 transition-colors whitespace-nowrap"
                >
                  <Plus className="w-3 h-3" /> Add Scene
                </button>
                <button
                  type="button"
                  onClick={handleDuplicateScene}
                  disabled={!activeScene}
                  className="p-1.5 rounded text-[#a1a7b3] hover:text-white hover:bg-surface disabled:opacity-30"
                  title="Duplicate scene"
                >
                  <CopyPlus className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleMoveScene(-1)}
                  disabled={!activeScene || safeIdx === 0}
                  className="p-1.5 rounded text-[#a1a7b3] hover:text-white hover:bg-surface disabled:opacity-30"
                  title="Move scene left"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleMoveScene(1)}
                  disabled={!activeScene || safeIdx >= scenes.length - 1}
                  className="p-1.5 rounded text-[#a1a7b3] hover:text-white hover:bg-surface disabled:opacity-30"
                  title="Move scene right"
                >
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleDeleteScene}
                  disabled={scenes.length <= 1}
                  className="p-1.5 rounded text-red-400/80 hover:text-red-300 hover:bg-red-500/10 disabled:opacity-30"
                  title="Delete scene"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {scenes.length === 0 ? (
              <div className="py-5 text-center text-xs text-[#6b7280] border border-dashed border-white/10 rounded-md">
                Generate a storyboard on the left or click{" "}
                <strong className="text-white">+ Add Scene</strong> to start
                building manually with zero tokens.
              </div>
            ) : (
              <div className="flex gap-1.5 overflow-x-auto pb-1">
                {scenes.map((sc, idx) => {
                  const scKind = sc.mediaKind === "video" ? "video" : "photo";
                  const hasAsset =
                    scKind === "video"
                      ? Boolean(manifest?.assetKeys?.flowClips?.[sc.id])
                      : Boolean(manifest?.assetKeys?.imagenStills?.[sc.id]);
                  const selected = idx === safeIdx;
                  return (
                    <button
                      key={sc.id}
                      type="button"
                      onClick={() => {
                        setSelectedSceneIdx(idx);
                        setRealMediaOpen(false);
                      }}
                      style={{ flex: `${Math.max(1.5, sc.targetDurationSec)} 1 118px` }}
                      className={`min-w-[118px] rounded-md border p-2.5 text-left transition-colors ${
                        selected
                          ? "bg-tungsten/12 border-tungsten"
                          : "bg-surface border-white/[0.07] hover:bg-elevated hover:border-white/15"
                      }`}
                    >
                      <div
                        className={`flex items-center justify-between font-mono text-[10px] tabular-nums ${
                          selected ? "text-tungsten" : "text-[#6b7280]"
                        }`}
                      >
                        <span>
                          S{idx + 1} · {scKind.toUpperCase()}
                        </span>
                        <span>{sc.targetDurationSec}s</span>
                      </div>
                      <div className="text-[11.5px] font-semibold text-white truncate mt-0.5">
                        {sc.headline}
                      </div>
                      <div
                        className={`text-[10px] truncate mt-0.5 ${
                          hasAsset ? "text-emerald-400" : "text-[#6b7280]"
                        }`}
                      >
                        {sc.speakerName
                          ? sc.speakerName
                          : sc.overlayMode === "clean_cinema"
                          ? "Cinema"
                          : "Overlay"}
                        {hasAsset ? " · Ready" : ""}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="h-7 rounded bg-inputbg border border-white/[0.07] px-3 flex items-center justify-between text-[11px] text-[#a1a7b3] beat-grid-bar">
              <span className="truncate">
                Voice: {activeVoiceLabel} · Audio: {audioMode} (-14dB Ducking)
              </span>
              <span className="font-mono tabular-nums shrink-0 ml-2">
                {targetBpm} BPM
              </span>
            </div>
          </div>

          {/* Render Progress & Final Video Theater */}
          <div className="border-t border-white/[0.07] bg-surface px-3.5 sm:px-4 py-3.5 space-y-3">
            {renderStatus ? (
              <RenderProgressTracker
                jobId={renderStatus.jobId}
                title={manifest?.topicTitle || renderStatus.jobId}
                stage={renderStatus.stage}
                progress={renderStatus.progress}
                message={renderStatus.message}
                videoReady={renderStatus.videoReady}
                downloadUrl={renderStatus.downloadUrl}
              />
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-white">
                    {localRenderEnabled
                      ? "Local Machine Render Pipeline Ready"
                      : "Cloud Render Pipeline Ready"}
                  </div>
                  <div className="text-[11px] text-[#a1a7b3] truncate">
                    Engine: {settings.videoEngine} · Voice: {activeVoiceLabel} ·{" "}
                    {localRenderEnabled
                      ? "Local Machine"
                      : settings.executionTarget}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onDispatchRender}
                  disabled={!manifest || Boolean(busyMsg)}
                  className="w-full sm:w-auto px-4 py-2 rounded-md bg-tungsten hover:bg-tungsten-hover text-xs font-display font-bold text-tungsten-ink flex items-center justify-center gap-1.5 transition-colors disabled:opacity-40 whitespace-nowrap shrink-0"
                >
                  <Rocket className="w-3.5 h-3.5" />{" "}
                  {localRenderEnabled
                    ? "Render on Local Machine"
                    : "Dispatch Cloud Render"}
                </button>
              </div>
            )}

            {renderStatus?.videoReady && renderStatus.downloadUrl && (
              <div className="flex flex-col sm:flex-row items-center gap-4 pt-2">
                <video
                  key={renderStatus.downloadUrl}
                  src={renderStatus.downloadUrl}
                  controls
                  playsInline
                  preload="metadata"
                  className="w-[180px] sm:w-[150px] aspect-[9/16] rounded-lg border border-white/15 bg-black"
                />
                <div className="space-y-2.5 flex-1 min-w-0 text-center sm:text-left">
                  <div className="text-sm font-display font-bold text-emerald-400">
                    Final 9:16 Master Ready
                  </div>
                  <p className="text-xs text-[#a1a7b3]">
                    Job <span className="font-mono">{renderStatus.jobId}</span>{" "}
                    finished rendering and is ready to watch or download.
                  </p>
                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                    <a
                      href={`${renderStatus.downloadUrl}?download=1`}
                      download={`${renderStatus.jobId}.mp4`}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-emerald-600 hover:bg-emerald-500 text-xs font-display font-bold text-white transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" /> Download 9:16 MP4
                    </a>
                    <button
                      type="button"
                      onClick={onDispatchRender}
                      disabled={!manifest || Boolean(busyMsg)}
                      className="px-3 py-2 rounded-md bg-panel border border-white/15 hover:border-tungsten text-xs font-medium text-white"
                    >
                      Re-Render
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* RIGHT INSPECTOR: Clean Renderer-Driven Controls Only */}
        <aside
          className={`${
            mobilePane === "inspector" ? "flex" : "hidden lg:flex"
          } bg-panel border-t lg:border-t-0 lg:border-l border-white/[0.07] flex-col min-w-0`}
        >
          <div className="px-4 py-3 border-b border-white/[0.07] flex items-center justify-between">
            <span className="text-xs font-semibold text-white flex items-center gap-1.5">
              <SlidersHorizontal className="w-3.5 h-3.5 text-tungsten" />
              Scene Inspector
            </span>
            {activeScene && (
              <span className="font-mono text-[11px] text-tungsten">
                Shot {safeIdx + 1} · {activeScene.id}
              </span>
            )}
          </div>

          {!activeScene ? (
            <div className="p-6 text-xs text-[#a1a7b3] text-center">
              Select a shot on the timeline to edit its media, dialogue, camera
              motion, and sound cue.
            </div>
          ) : (
            <div className="p-4 space-y-3.5 overflow-y-auto flex-1">
              {/* Row 1: Media Type (Photo OR Video) + Duration */}
              <div className="grid grid-cols-[1fr_92px] gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-[#a1a7b3] mb-1">
                    Media Type
                  </label>
                  <div className="grid grid-cols-2 p-0.5 rounded-md bg-inputbg border border-white/15">
                    <button
                      type="button"
                      onClick={() => {
                        updateScene(safeIdx, {
                          mediaKind: "photo",
                          visualType: "imagen_kenburns",
                        });
                        setRealMediaOpen(false);
                      }}
                      className={`py-1.5 text-[11px] font-semibold rounded flex items-center justify-center gap-1 transition-colors ${
                        activeSceneMediaKind === "photo"
                          ? "bg-tungsten text-tungsten-ink font-display font-bold"
                          : "text-[#a1a7b3] hover:text-white"
                      }`}
                    >
                      <ImageIcon className="w-3 h-3" /> Photo
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        updateScene(safeIdx, {
                          mediaKind: "video",
                          visualType: "flow_video",
                        });
                        setRealMediaOpen(false);
                      }}
                      className={`py-1.5 text-[11px] font-semibold rounded flex items-center justify-center gap-1 transition-colors ${
                        activeSceneMediaKind === "video"
                          ? "bg-tungsten text-tungsten-ink font-display font-bold"
                          : "text-[#a1a7b3] hover:text-white"
                      }`}
                    >
                      <Film className="w-3 h-3" /> Video
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-[#a1a7b3] mb-1">
                    Duration (s)
                  </label>
                  <input
                    type="number"
                    step={0.2}
                    min={1}
                    max={20}
                    value={activeScene.targetDurationSec}
                    onChange={(e) =>
                      updateScene(safeIdx, {
                        targetDurationSec: Math.max(
                          1,
                          Math.min(20, Number(e.target.value) || 3.5)
                        ),
                      })
                    }
                    className="w-full rounded-md bg-inputbg border border-white/15 px-2.5 py-1.5 text-xs font-mono tabular-nums text-white focus:outline-none focus:border-tungsten"
                  />
                </div>
              </div>

              {/* Row 2: Frame Overlay + Pre-Built Cast Member */}
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-[#a1a7b3] mb-1">
                    Frame Overlay
                  </label>
                  <select
                    value={activeSceneOverlayMode}
                    onChange={(e) => {
                      const nextMode = e.target.value as
                        | "clean_cinema"
                        | "lower_third"
                        | "card";
                      updateScene(safeIdx, {
                        overlayMode: nextMode,
                        visualType:
                          nextMode === "card"
                            ? activeScene.chartData?.length
                              ? "stat_chart"
                              : "hook_card"
                            : activeSceneMediaKind === "video"
                            ? "flow_video"
                            : "imagen_kenburns",
                      });
                    }}
                    className="w-full rounded-md bg-inputbg border border-white/15 px-2 py-2 text-xs text-white focus:outline-none focus:border-tungsten"
                  >
                    <option value="clean_cinema">Clean Cinema (Full Bleed)</option>
                    <option value="lower_third">Editorial Lower-Third</option>
                    <option value="card">Data / Title Card</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-[#a1a7b3] mb-1">
                    Cast Member
                  </label>
                  <select
                    value={activeScene.characterIds?.[0] || ""}
                    onChange={(e) => {
                      const charId = e.target.value;
                      const found = characters.find((c) => c.id === charId);
                      updateScene(safeIdx, {
                        characterIds: charId ? [charId] : [],
                        speakerName: found ? found.name : "",
                        sceneRole: charId
                          ? "character_talking"
                          : productionMode === "real_news"
                          ? "real_footage"
                          : "cinematic_broll",
                      });
                    }}
                    className="w-full rounded-md bg-inputbg border border-white/15 px-2 py-2 text-xs text-white focus:outline-none focus:border-tungsten"
                  >
                    <option value="">None (World / B-Roll)</option>
                    {characters.map((ch) => (
                      <option key={ch.id} value={ch.id}>
                        {ch.name} ({ch.style})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Spoken Dialogue / Narration */}
              <div>
                <label className="text-[11px] font-medium text-[#a1a7b3] flex items-center gap-1 mb-1">
                  <MessageSquare className="w-3 h-3" />
                  Spoken Dialogue / Narration
                </label>
                <textarea
                  rows={2}
                  value={activeScene.spokenLine || ""}
                  onChange={(e) =>
                    updateScene(safeIdx, { spokenLine: e.target.value })
                  }
                  placeholder="Exact dialogue or voiceover spoken during this shot..."
                  className="w-full rounded-md bg-inputbg border border-white/15 px-2.5 py-2 text-xs text-white placeholder:text-[#6b7280] focus:outline-none focus:border-tungsten leading-relaxed"
                />
                {activeSceneMediaKind === "video" &&
                  Boolean(activeScene.characterIds?.length) && (
                    <label className="mt-1.5 flex items-center gap-2 text-[11px] text-[#a1a7b3] cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={Boolean(activeScene.useClipAudio)}
                        onChange={(e) =>
                          updateScene(safeIdx, {
                            useClipAudio: e.target.checked,
                          })
                        }
                        className="accent-tungsten"
                      />
                      <span>Keep uploaded clip&apos;s native talking audio</span>
                    </label>
                  )}
              </div>

              {/* On-Screen Title (Only rendered in Lower-Third / Card modes) */}
              {activeSceneOverlayMode !== "clean_cinema" && (
                <div>
                  <label className="block text-[11px] font-medium text-[#a1a7b3] mb-1">
                    On-Screen Title
                  </label>
                  <input
                    type="text"
                    value={activeScene.headline}
                    onChange={(e) =>
                      updateScene(safeIdx, { headline: e.target.value })
                    }
                    className="w-full rounded-md bg-inputbg border border-white/15 px-2.5 py-2 text-xs text-white focus:outline-none focus:border-tungsten"
                  />
                </div>
              )}

              {/* Row 3: Camera Motion + SFX Cue (Both directly drive rendered output) */}
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-[#a1a7b3] mb-1">
                    Camera Move
                  </label>
                  <select
                    value={
                      CAMERA_MOVE_OPTIONS.some(
                        (o) => o.value === activeScene.cameraMove
                      )
                        ? activeScene.cameraMove
                        : "dolly_in"
                    }
                    onChange={(e) =>
                      updateScene(safeIdx, { cameraMove: e.target.value })
                    }
                    className="w-full rounded-md bg-inputbg border border-white/15 px-2 py-2 text-[11.5px] text-white focus:outline-none focus:border-tungsten"
                  >
                    {CAMERA_MOVE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-[#a1a7b3] mb-1">
                    SFX Cue
                  </label>
                  <input
                    type="text"
                    list="sfx-cue-presets"
                    value={activeScene.sfxCue}
                    onChange={(e) =>
                      updateScene(safeIdx, { sfxCue: e.target.value })
                    }
                    placeholder="boom, rain_thunder..."
                    className="w-full rounded-md bg-inputbg border border-white/15 px-2.5 py-2 text-[11.5px] text-white focus:outline-none focus:border-tungsten"
                  />
                  <datalist id="sfx-cue-presets">
                    <option value="boom" />
                    <option value="whoosh" />
                    <option value="riser" />
                    <option value="pop" />
                    <option value="shutter" />
                    <option value="heartbeat" />
                    <option value="rain_thunder" />
                    <option value="siren" />
                    <option value="crowd_cheer" />
                    <option value="chime" />
                    <option value="glitch" />
                    <option value="none" />
                  </datalist>
                </div>
              </div>

              {/* Single-Media-Kind Asset Staging Box (Photo OR Video ONLY) */}
              <div className="rounded-lg border border-white/12 bg-inputbg p-3.5 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <strong className="font-semibold text-white">
                    {activeSceneMediaKind === "video"
                      ? "Video Clip & Prompt"
                      : "Photo Asset & Prompt"}
                  </strong>
                  <span
                    className={`text-[11px] font-semibold ${
                      (activeSceneMediaKind === "video" &&
                        activeSceneStagedClip) ||
                      (activeSceneMediaKind === "photo" &&
                        activeSceneStagedImage)
                        ? "text-emerald-400"
                        : "text-tungsten"
                    }`}
                  >
                    {activeSceneMediaKind === "video"
                      ? activeSceneStagedClip
                        ? "Video Staged"
                        : "Needs Video"
                      : activeSceneStagedImage
                      ? "Photo Staged"
                      : "Needs Photo"}
                  </span>
                </div>

                <textarea
                  rows={3}
                  value={activeSceneRawPrompt}
                  onChange={(e) =>
                    updateScene(
                      safeIdx,
                      activeSceneMediaKind === "video"
                        ? { flowPrompt: e.target.value }
                        : { imagenPrompt: e.target.value }
                    )
                  }
                  placeholder={
                    activeSceneMediaKind === "video"
                      ? "Describe cinematic motion, camera angle, lighting, and character action..."
                      : "Describe the 9:16 cinema still frame or real photo..."
                  }
                  className="w-full rounded-md bg-surface border border-white/[0.08] p-2.5 text-[11.5px] text-[#d1d5db] leading-relaxed focus:outline-none focus:border-tungsten"
                />

                {/* Optional Source Credit (Rendered only if filled) */}
                <div>
                  <label className="block text-[10.5px] font-medium text-[#8b92a1] mb-1">
                    Source Credit (Optional — shown top-right when filled)
                  </label>
                  <input
                    type="text"
                    value={activeScene.mediaSourceCredit || ""}
                    onChange={(e) =>
                      updateScene(safeIdx, {
                        mediaSourceCredit: e.target.value,
                      })
                    }
                    placeholder="e.g. Photo: Wikimedia Commons / PTI"
                    className="w-full rounded-md bg-surface border border-white/[0.08] px-2.5 py-1.5 text-[11px] text-white placeholder:text-[#6b7280] focus:outline-none focus:border-tungsten"
                  />
                </div>

                {/* Multi-Source Real Media Picker */}
                <RealMediaPicker
                  open={realMediaOpen}
                  kind={activeSceneMediaKind}
                  initialQuery={
                    activeScene.realMediaQuery ||
                    manifest?.topicTitle ||
                    activeScene.headline
                  }
                  stagingId={stagingRealId}
                  onClose={() => setRealMediaOpen(false)}
                  onSelect={async (item) => {
                    setStagingRealId(item.id);
                    try {
                      await onStageRealMedia(activeScene.id, item);
                      setRealMediaOpen(false);
                    } finally {
                      setStagingRealId(null);
                    }
                  }}
                />

                {/* Actions tailored strictly to Photo OR Video */}
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setRealMediaOpen((v) => !v)}
                      className="px-2.5 py-2 rounded-md bg-tungsten hover:bg-tungsten-hover text-[11px] font-display font-bold text-tungsten-ink flex items-center justify-center gap-1 transition-colors"
                    >
                      <Globe className="w-3 h-3" />
                      {activeSceneMediaKind === "video"
                        ? "Find Real Footage"
                        : "Find Real Photo"}
                    </button>

                    {activeSceneMediaKind === "photo" ? (
                      <label className="px-2.5 py-2 rounded-md bg-surface border border-white/15 hover:border-tungsten/60 text-[11px] font-semibold text-white flex items-center justify-center gap-1 cursor-pointer transition-colors">
                        <Upload className="w-3 h-3" /> Upload Photo
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/gif"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            e.target.value = "";
                            if (f) onUploadToR2(f, "flow_image", activeScene.id);
                          }}
                        />
                      </label>
                    ) : (
                      <label className="px-2.5 py-2 rounded-md bg-surface border border-white/15 hover:border-tungsten/60 text-[11px] font-semibold text-white flex items-center justify-center gap-1 cursor-pointer transition-colors">
                        <Upload className="w-3 h-3" /> Upload Video
                        <input
                          type="file"
                          accept="video/mp4,video/webm,video/quicktime,video/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            e.target.value = "";
                            if (f) onUploadToR2(f, "flow_clip", activeScene.id);
                          }}
                        />
                      </label>
                    )}
                  </div>

                  <div
                    className={
                      activeSceneMediaKind === "photo" &&
                      (!freeKeyOnlyMode ||
                        settings.imageProvider === "hf_free_worker")
                        ? "grid grid-cols-2 gap-2"
                        : "grid grid-cols-1 gap-2"
                    }
                  >
                    <button
                      type="button"
                      onClick={() => {
                        const promptText =
                          activeScenePromptWithDna || activeScene.headline;
                        const speaker =
                          activeScene.speakerName ||
                          (activeScene.characterIds?.[0]
                            ? characters.find(
                                (c) => c.id === activeScene.characterIds?.[0]
                              )?.name
                            : "");
                        const extraDialogue = activeScene.spokenLine?.trim()
                          ? `\nSpoken dialogue${speaker ? ` (${speaker})` : ""}: "${activeScene.spokenLine.trim()}"`
                          : "";
                        void navigator.clipboard.writeText(
                          `${promptText}${extraDialogue}`
                        );
                        onCopyFeedback(
                          activeSceneMediaKind === "video"
                            ? "Copied video prompt + Spoken Dialogue for Google Flow / Veo."
                            : "Copied photo prompt + Character DNA & Spoken Dialogue."
                        );
                      }}
                      className="px-2.5 py-2 rounded-md bg-surface border border-white/10 hover:border-tungsten/60 text-[11px] font-semibold text-white flex items-center justify-center gap-1 transition-colors"
                    >
                      <Copy className="w-3 h-3" />{" "}
                      {activeSceneMediaKind === "video"
                        ? "Copy Video Prompt"
                        : "Copy Photo Prompt"}
                    </button>

                    {activeSceneMediaKind === "photo" &&
                      (!freeKeyOnlyMode ||
                        settings.imageProvider === "hf_free_worker") && (
                        <button
                          type="button"
                          onClick={() =>
                            onGenerateImagen(
                              activeScene.id,
                              activeScenePromptWithDna || activeScene.headline
                            )
                          }
                          disabled={Boolean(busyMsg)}
                          className="px-2.5 py-2 rounded-md bg-surface border border-white/15 hover:border-tungsten text-[11px] font-semibold text-white flex items-center justify-center gap-1 transition-colors disabled:opacity-40"
                        >
                          <ImageIcon className="w-3 h-3" />
                          {settings.imageProvider === "hf_free_worker"
                            ? "Gen HF Photo (₹0)"
                            : "Gen AI Photo"}
                        </button>
                      )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
