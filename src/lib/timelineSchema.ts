import { z } from "zod";
import { AdminSettingsSchema } from "./adminSettings";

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
]);

export const SceneSchema = z.object({
  id: z.string(),
  targetDurationSec: z.number().min(1.5).max(12),
  visualType: VisualTypeEnum,
  headline: z.string().max(80),
  subtext: z.string().max(160).optional(),
  highlightWord: z.string().max(32).optional(),
  chartData: z
    .array(z.object({ label: z.string(), value: z.number() }))
    .max(5)
    .optional(),
  imagenPrompt: z.string().max(600).optional(),
  flowPrompt: z.string().max(600).optional(),
  cameraMove: z
    .enum(["dolly_in", "dolly_out", "pan_left", "pan_right", "whip_zoom"])
    .default("dolly_in"),
  sfxCue: SfxCueEnum.default("whoosh"),
});

export const ReelManifestSchema = z.object({
  jobId: z.string().min(4).max(64),
  createdAt: z.string(),
  topicTitle: z.string().min(3).max(200),
  igHookAngle: z.string().max(300),
  ytShortsAngle: z.string().max(300),
  loopLine: z.string().max(240),
  hashtags: z.array(z.string()).max(12).default([]),
  captionCopy: z.string().max(600).default(""),
  voice: z.object({
    fullScript: z.string().min(20).max(2200),
    speakingSpeed: z.number().min(0.85).max(1.3).default(1.08),
  }),
  audio: z.object({
    mode: z.enum(["synth_thriller_bed", "r2_cc0", "custom_r2_mp3", "ig_native_bpm_sync"]),
    trackKey: z.string().optional(),
    targetBpm: z.number().min(70).max(175).default(128),
    igAudioTitle: z.string().optional(),
  }),
  scenes: z.array(SceneSchema).min(3).max(12),
  assetKeys: z
    .object({
      imagenStills: z.record(z.string(), z.string()).default({}),
      flowClips: z.record(z.string(), z.string()).default({}),
    })
    .default({ imagenStills: {}, flowClips: {} }),
  settings: AdminSettingsSchema,
});

export type ReelManifest = z.infer<typeof ReelManifestSchema>;
export type ReelScene = z.infer<typeof SceneSchema>;
