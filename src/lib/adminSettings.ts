import { z } from "zod";
import { VideoStylePresetEnum } from "./creativeCatalog";
import {
  DEFAULT_IMAGE_MODEL,
  DEFAULT_TEXT_MODEL,
  isRetiredOrUnsupportedModel,
} from "./geminiModels";

export const VideoEngineEnum = z.enum(["hyperframes", "remotion"]);
export const VoiceProfileEnum = z.enum([
  "hindi_kokoro",
  "english_kokoro",
  "kannada_indic",
]);
export const KokoroHindiVoiceEnum = z.enum([
  "hf_alpha",
  "hf_beta",
  "hm_omega",
  "hm_psi",
]);
export const KokoroEnglishVoiceEnum = z.enum([
  "af_heart",
  "af_bella",
  "am_adam",
  "am_michael",
  "bf_emma",
  "bm_george",
]);
export const KannadaEngineEnum = z.enum(["mms_tts_kan", "indic_parler_tts"]);
export const ExecutionTargetEnum = z.enum([
  "gh_actions",
  "hf_space",
  "parallel_both",
]);
export const LutPresetEnum = z.enum([
  "teal_orange_thriller",
  "noir_breaking",
  "golden_documentary",
  "clean_tech",
  "vibrant_cartoon",
]);
export const CaptionStyleEnum = z.enum([
  "karaoke_pop",
  "cinematic_subtitle",
  "bold_impact",
]);
export const ImageProviderEnum = z.enum([
  "flow_manual_only",
  "hf_free_worker",
  "gemini_paid_api",
]);

const ValidTextModel = z
  .string()
  .min(3)
  .max(100)
  .transform((val) =>
    isRetiredOrUnsupportedModel(val) ? DEFAULT_TEXT_MODEL : val
  )
  .default(DEFAULT_TEXT_MODEL);

const ValidImageModel = z
  .string()
  .min(3)
  .max(100)
  .transform((val) =>
    isRetiredOrUnsupportedModel(val) ? DEFAULT_IMAGE_MODEL : val
  )
  .default(DEFAULT_IMAGE_MODEL);

export const AdminSettingsSchema = z.object({
  videoEngine: VideoEngineEnum.default("hyperframes"),
  voiceProfile: VoiceProfileEnum.default("hindi_kokoro"),
  kokoroHindiVoice: KokoroHindiVoiceEnum.default("hm_omega"),
  kokoroEnglishVoice: KokoroEnglishVoiceEnum.default("am_adam"),
  kannadaEngine: KannadaEngineEnum.default("mms_tts_kan"),
  executionTarget: ExecutionTargetEnum.default("gh_actions"),
  textModel: ValidTextModel,
  imageModel: ValidImageModel,
  freeKeyOnlyMode: z.boolean().default(true),
  imageProvider: ImageProviderEnum.default("flow_manual_only"),
  defaultStylePreset: VideoStylePresetEnum.default("cinema"),
  zeroExtraAccountMode: z.literal(true).default(true),
  cinematic: z.object({
    dramaContrast: z.number().min(0).max(100).default(85),
    filmGrain: z.number().min(0).max(100).default(35),
    beatShakeIntensity: z.number().min(0).max(100).default(70),
    vignetteStrength: z.number().min(0).max(100).default(65),
    lutPreset: LutPresetEnum.default("teal_orange_thriller"),
    targetFps: z.union([z.literal(30), z.literal(60)]).default(60),
    enableSpeedRamp: z.boolean().default(true),
    captionStyle: CaptionStyleEnum.default("karaoke_pop"),
    realismDirective: z
      .string()
      .max(400)
      .default(
        "85mm anamorphic cinema lens, volumetric chiaroscuro rim lighting, ultra-detailed hyperrealistic textures, shallow depth of field, dramatic low-angle framing"
      ),
  }),
  updatedAt: z.string().optional(),
});

export type AdminSettings = z.infer<typeof AdminSettingsSchema>;

export const DEFAULT_ADMIN_SETTINGS: AdminSettings = AdminSettingsSchema.parse({
  cinematic: {},
});
