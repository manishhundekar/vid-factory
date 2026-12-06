import { z } from "zod";
import { AdminSettingsSchema } from "./adminSettings";
import { CharacterProfileSchema, VideoStylePresetEnum } from "./creativeCatalog";

export const PRESET_SFX_CUES = [
  "none",
  "whoosh",
  "boom",
  "riser",
  "pop",
  "shutter",
  "heartbeat",
  "rain_thunder",
  "siren",
  "crowd_cheer",
  "chime",
  "glitch",
] as const;

export const PRESET_VISUAL_TYPES = [
  "imagen_kenburns",
  "flow_video",
  "character_shot",
  "split_compare",
  "stat_chart",
  "hook_card",
  "news_cutout",
] as const;

export const PRESET_CAMERA_MOVES = [
  "dolly_in",
  "dolly_out",
  "pan_left",
  "pan_right",
  "whip_zoom",
] as const;

// Allow all custom SFX, visual, and camera types so creative or AI-generated cues never fail validation
export const SfxCueEnum = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .catch("whoosh");

export const VisualTypeEnum = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .catch("imagen_kenburns");

export const CameraMoveEnum = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .catch("dolly_in");

export const SceneMediaKindEnum = z.enum(["photo", "video"]).catch("photo");

export const SceneRoleEnum = z
  .enum(["real_footage", "character_talking", "cinematic_broll", "data_visual"])
  .catch("cinematic_broll");

export const SceneOverlayModeEnum = z
  .enum(["clean_cinema", "lower_third", "card"])
  .catch("clean_cinema");

export const SceneSchema = z.object({
  id: z.string().min(1).max(64),
  targetDurationSec: z.coerce.number().min(1).max(20).catch(3.5),
  mediaKind: SceneMediaKindEnum.default("photo"),
  sceneRole: SceneRoleEnum.default("cinematic_broll"),
  overlayMode: SceneOverlayModeEnum.optional(),
  visualType: VisualTypeEnum.default("imagen_kenburns"),
  headline: z.string().max(180).catch(""),
  subtext: z.string().max(360).optional(),
  highlightWord: z.string().max(80).optional(),
  spokenLine: z.string().max(600).optional(),
  speakerName: z.string().max(80).optional(),
  realMediaQuery: z.string().max(180).optional(),
  mediaSourceCredit: z.string().max(140).optional(),
  mediaSourceUrl: z.string().max(500).optional(),
  useClipAudio: z.boolean().optional(),
  chartData: z
    .array(z.object({ label: z.string(), value: z.coerce.number() }))
    .max(8)
    .optional(),
  imagenPrompt: z.string().max(1400).optional(),
  flowPrompt: z.string().max(1400).optional(),
  characterIds: z.array(z.string()).max(6).optional(),
  cameraMove: CameraMoveEnum.default("dolly_in"),
  sfxCue: SfxCueEnum.default("whoosh"),
});

export const ProjectUsageSchema = z.object({
  textModelUsed: z.string().optional(),
  imageModelsUsed: z.array(z.string()).default([]),
  imageProvidersUsed: z.array(z.string()).default([]),
  voiceEngineUsed: z.string().optional(),
  videoEngineUsed: z.string().optional(),
  freeTierOnly: z.boolean().default(true),
  scriptCalls: z.number().int().min(0).default(0),
  imageApiCalls: z.number().int().min(0).default(0),
  flowManualUploads: z.number().int().min(0).default(0),
  renderRuns: z.number().int().min(0).default(0),
  lastRenderedAt: z.string().optional(),
  usedGoogleSearchGrounding: z.boolean().default(false),
});

export const ReelManifestSchema = z.object({
  jobId: z.string().min(4).max(64),
  createdAt: z.string(),
  topicTitle: z.string().min(2).max(320),
  stylePreset: VideoStylePresetEnum.catch("cinema").default("cinema"),
  productionMode: z
    .enum(["cinematic_world", "real_news", "character_film"])
    .optional(),
  customArtDirection: z.string().max(750).optional(),
  characters: z.array(CharacterProfileSchema).max(8).optional(),
  igHookAngle: z.string().max(500).catch(""),
  ytShortsAngle: z.string().max(500).catch(""),
  loopLine: z.string().max(420).catch(""),
  hashtags: z.array(z.string()).max(20).default([]),
  captionCopy: z.string().max(1200).default(""),
  voice: z.object({
    fullScript: z.string().min(5).max(3600),
    speakingSpeed: z.coerce.number().min(0.8).max(1.4).catch(1.08).default(1.08),
  }),
  audio: z.object({
    mode: z
      .enum([
        "synth_thriller_bed",
        "r2_cc0",
        "custom_r2_mp3",
        "ig_native_bpm_sync",
      ])
      .catch("synth_thriller_bed"),
    trackKey: z.string().optional(),
    targetBpm: z.coerce.number().min(60).max(190).catch(128).default(128),
    igAudioTitle: z.string().optional(),
  }),
  scenes: z.array(SceneSchema).min(1).max(16),
  assetKeys: z
    .object({
      imagenStills: z.record(z.string(), z.string()).default({}),
      flowClips: z.record(z.string(), z.string()).default({}),
    })
    .default({ imagenStills: {}, flowClips: {} }),
  settings: AdminSettingsSchema,
  usage: ProjectUsageSchema.optional(),
});

export type ProjectUsage = z.infer<typeof ProjectUsageSchema>;
export type ReelManifest = z.infer<typeof ReelManifestSchema>;
export type ReelScene = z.infer<typeof SceneSchema>;
