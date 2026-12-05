import { z } from "zod";
import { AdminSettingsSchema } from "./adminSettings";
import { CharacterProfileSchema, VideoStylePresetEnum } from "./creativeCatalog";

export const SfxCueEnum = z.enum([
  "none",
  "whoosh",
  "boom",
  "riser",
  "pop",
  "shutter",
  "heartbeat",
]);

export const VisualTypeEnum = z.enum([
  "hook_card",
  "stat_chart",
  "news_cutout",
  "imagen_kenburns",
  "flow_video",
  "character_shot",
  "split_compare",
]);

export const SceneSchema = z.object({
  id: z.string(),
  targetDurationSec: z.number().min(1.5).max(12),
  visualType: VisualTypeEnum,
  headline: z.string().max(90),
  subtext: z.string().max(180).optional(),
  highlightWord: z.string().max(36).optional(),
  chartData: z
    .array(z.object({ label: z.string(), value: z.number() }))
    .max(5)
    .optional(),
  imagenPrompt: z.string().max(750).optional(),
  flowPrompt: z.string().max(750).optional(),
  characterIds: z.array(z.string()).max(4).optional(),
  cameraMove: z
    .enum(["dolly_in", "dolly_out", "pan_left", "pan_right", "whip_zoom"])
    .default("dolly_in"),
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
  topicTitle: z.string().min(3).max(220),
  stylePreset: VideoStylePresetEnum.default("cinema"),
  customArtDirection: z.string().max(500).optional(),
  characters: z.array(CharacterProfileSchema).max(6).optional(),
  igHookAngle: z.string().max(320),
  ytShortsAngle: z.string().max(320),
  loopLine: z.string().max(260),
  hashtags: z.array(z.string()).max(12).default([]),
  captionCopy: z.string().max(650).default(""),
  voice: z.object({
    fullScript: z.string().min(10).max(2400),
    speakingSpeed: z.number().min(0.85).max(1.3).default(1.08),
  }),
  audio: z.object({
    mode: z.enum([
      "synth_thriller_bed",
      "r2_cc0",
      "custom_r2_mp3",
      "ig_native_bpm_sync",
    ]),
    trackKey: z.string().optional(),
    targetBpm: z.number().min(70).max(175).default(128),
    igAudioTitle: z.string().optional(),
  }),
  scenes: z.array(SceneSchema).min(1).max(12),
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
