import { z } from "zod";

export const VideoStylePresetEnum = z.enum([
  "cinema",
  "realistic_human",
  "cartoon_3d",
  "cartoon_2d",
  "documentary",
  "custom",
]);

export type VideoStylePreset = z.infer<typeof VideoStylePresetEnum>;

export interface StylePresetOption {
  id: VideoStylePreset;
  label: string;
  shortLabel: string;
  bestFor: string;
  description: string;
  defaultDirective: string;
  recommendedLut:
    | "teal_orange_thriller"
    | "noir_breaking"
    | "golden_documentary"
    | "clean_tech"
    | "vibrant_cartoon";
  sampleTopic: string;
}

export const VIDEO_STYLE_PRESETS: StylePresetOption[] = [
  {
    id: "cinema",
    label: "Photorealistic Cinema",
    shortLabel: "Cinema",
    bestFor: "Thrillers, Stories, Dramatic News",
    description:
      "Live-action 35mm/85mm movie look, moody volumetric lighting, wet reflections, organic film grain, and beat-synced camera moves.",
    defaultDirective:
      "85mm anamorphic live-action cinema lens, volumetric chiaroscuro rim lighting, ultra-detailed hyperrealistic textures, shallow depth of field, dramatic low-angle framing, 9:16 vertical",
    recommendedLut: "teal_orange_thriller",
    sampleTopic:
      "A cinematic 30-second story showing how offline UPI Lite works on a rainy Bengaluru evening when mobile signal drops at the metro gate",
  },
  {
    id: "realistic_human",
    label: "Realistic Human Presenter",
    shortLabel: "Realistic Human",
    bestFor: "Presenters, Explainers, UGC, Interviews",
    description:
      "Lifelike human presenters or actors with natural skin texture, authentic eye contact, DSLR studio or street lighting, ready for lip-sync or Flow video clips.",
    defaultDirective:
      "Photorealistic natural human portrait, 50mm f/1.8 DSLR documentary lens, authentic skin pores and natural expressions, warm soft key lighting, clean shallow depth of field background, 9:16 vertical",
    recommendedLut: "golden_documentary",
    sampleTopic:
      "A realistic human tech host explaining 3 hidden smartphone privacy settings every Indian user should switch off tonight",
  },
  {
    id: "cartoon_3d",
    label: "3D Cartoon Animation",
    shortLabel: "3D Cartoon",
    bestFor: "Mascots, Kids, Moral Tales, Explainers",
    description:
      "Expressive Pixar/Blender-grade 3D animated characters with soft subsurface skin shading, vibrant worlds, playful motion, and locked character design.",
    defaultDirective:
      "Stylized 3D animated cinema frame (Pixar and Blender Cycles look), soft subsurface scattering, expressive stylized eyes, rich colorful lighting, crisp clean 3D materials, no film grain, 9:16 vertical",
    recommendedLut: "vibrant_cartoon",
    sampleTopic:
      "Chintu, a clever 10-year-old 3D cartoon boy, stops his grandfather from falling for a fake lottery OTP call",
  },
  {
    id: "cartoon_2d",
    label: "2D Cartoon / Indian Comic",
    shortLabel: "2D Cartoon",
    bestFor: "Comedy, Anime, Mythic Stories, Satire",
    description:
      "Bold ink outlines, vibrant cel-shaded colors, dynamic anime speed lines, comic framing, and expressive hand-drawn poses.",
    defaultDirective:
      "Crisp 2D cel-shaded animation and modern Indian graphic novel anime aesthetic, clean bold ink linework, vibrant saturated color palette, expressive facial poses, dynamic motion lines, 9:16 vertical",
    recommendedLut: "vibrant_cartoon",
    sampleTopic:
      "Meera, a witty 2D anime commuter, tries hilarious futuristic shortcuts to survive peak Bengaluru Silk Board traffic",
  },
  {
    id: "documentary",
    label: "Documentary & Data",
    shortLabel: "Documentary",
    bestFor: "Finance, Policy, Geopolitics, Deep Dives",
    description:
      "Editorial photojournalism paired with animated stat bars, highlighted news cutouts, and clean authoritative typography.",
    defaultDirective:
      "Editorial photojournalism Leica 35mm aesthetic, natural architectural lighting, crisp contrast, authentic real-world textures, clean magazine documentary composition, 9:16 vertical",
    recommendedLut: "clean_tech",
    sampleTopic:
      "How India's semiconductor ecosystem scaled from zero fabs to Rs 1.5 lakh crore in 36 months",
  },
  {
    id: "custom",
    label: "Custom Freeform",
    shortLabel: "Custom",
    bestFor: "Claymation, Watercolor, Retro, Anything",
    description:
      "Zero fixed template rules. Write any art direction you imagine and build 1 to 12 custom scenes manually or with AI.",
    defaultDirective:
      "Handcrafted stop-motion claymation diorama, miniature Indian street tea stall at sunrise, tactile sculpted textures, warm practical lamp glow, tilt-shift lens, 9:16 vertical",
    recommendedLut: "golden_documentary",
    sampleTopic:
      "A cozy stop-motion claymation morning at a Mumbai cutting-chai stall at 5:30 AM before the city wakes up",
  },
];

export const CharacterStyleEnum = z.enum([
  "Realistic Human",
  "3D Cartoon",
  "2D Cartoon / Anime",
  "Photorealistic Cinema",
  "Custom",
]);

export const CharacterProfileSchema = z.object({
  id: z.string().min(2).max(64),
  name: z.string().min(1).max(60),
  style: CharacterStyleEnum.default("3D Cartoon"),
  dna: z.string().min(8).max(500),
  voiceHint: z.string().max(80).default("Hindi Energetic (hm_omega)"),
  accentColor: z.string().max(20).default("#d97706"),
  refImageKey: z.string().max(240).optional(),
  createdAt: z.string().optional(),
});

export type CharacterProfile = z.infer<typeof CharacterProfileSchema>;

export const DEFAULT_CHARACTERS: CharacterProfile[] = [
  {
    id: "char_aarav",
    name: "Aarav",
    style: "Realistic Human",
    dna: "28-year-old Indian man, natural warm skin texture, neatly trimmed short beard, olive utility jacket over charcoal crew-neck t-shirt, confident expressive eyes, 50mm DSLR realism",
    voiceHint: "Hindi Anchor (hm_omega)",
    accentColor: "#0e7490",
  },
  {
    id: "char_chintu",
    name: "Chintu",
    style: "3D Cartoon",
    dna: "10-year-old Indian 3D cartoon boy, messy curly black hair, round dark-rimmed glasses, bright saffron hoodie, big expressive Pixar-style eyes, blue sneakers",
    voiceHint: "Hindi Expressive (hf_beta)",
    accentColor: "#d97706",
  },
  {
    id: "char_meera",
    name: "Meera",
    style: "2D Cartoon / Anime",
    dna: "Young Indian woman in crisp 2D cel-shaded anime style, high ponytail, teal denim jacket, expressive manga eyes, yellow backpack, clean bold ink linework",
    voiceHint: "Hindi Crisp (hf_alpha)",
    accentColor: "#be123c",
  },
];

export function getStylePreset(id?: string): StylePresetOption {
  return (
    VIDEO_STYLE_PRESETS.find((s) => s.id === id) || VIDEO_STYLE_PRESETS[0]
  );
}

export function injectCharacterDnaIntoPrompt(
  basePrompt: string,
  characterIds: string[] | undefined,
  characters: CharacterProfile[]
): string {
  if (!characterIds || characterIds.length === 0) return basePrompt;
  const matched = characters.filter((c) => characterIds.includes(c.id));
  if (matched.length === 0) return basePrompt;
  const castBlock = matched
    .map((c) => `Character ${c.name} (${c.style}): ${c.dna}`)
    .join("; ");
  if (basePrompt.toLowerCase().includes(matched[0].name.toLowerCase()) && basePrompt.length > 180) {
    return basePrompt;
  }
  return `${basePrompt}. Consistent Cast Lock — ${castBlock}`;
}
