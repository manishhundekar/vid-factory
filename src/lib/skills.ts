import { AdminSettings } from "./adminSettings";
import {
  CharacterProfile,
  getStylePreset,
  VideoStylePreset,
} from "./creativeCatalog";

export interface VideoSkillSpec {
  id: string;
  name: string;
  layer: "prompt" | "visual" | "audio" | "algorithm";
  summary: string;
  parameters: string[];
}

export const CINEMATIC_AND_VIRAL_SKILLS: VideoSkillSpec[] = [
  {
    id: "hyperrealistic_prompt_architect",
    name: "Multi-Style Visual Prompt Architect",
    layer: "prompt",
    summary:
      "Adapts 9:16 image & video prompts across Photorealistic Cinema, Realistic Human, 3D Pixar Cartoon, 2D Comic/Anime, or Custom Freeform styles with locked Character DNA.",
    parameters: [
      "85mm/50mm physical camera lenses OR Pixar 3D / cel-shaded 2D rules",
      "Consistent Character DNA injection across every scene",
      "Strict vertical 9:16 framing with zero embedded text clutter",
    ],
  },
  {
    id: "ffmpeg_cinema_lut_stack",
    name: "FFmpeg Cinema LUT & Grade Stack",
    layer: "visual",
    summary:
      "Applies theatrical 3D LUT grading, dramatic contrast curves, optional 35mm film grain (disabled cleanly for crisp cartoons), and vignette in post-production.",
    parameters: [
      "lut3d (.cube): teal_orange_thriller / noir_breaking / golden_documentary / vibrant_cartoon",
      "Dynamic contrast/saturation mapped to Admin sliders",
      "60fps crisp H.264 High Profile encoding",
    ],
  },
  {
    id: "parallax_beat_camera_rig",
    name: "3D Parallax & Beat-Impact Camera Rig",
    layer: "visual",
    summary:
      "Drives continuous motion across both HyperFrames and Remotion so static stills and cartoon panels feel like live camera moves.",
    parameters: [
      "Continuous dolly-in / whip-zoom / pan easing per scene",
      "Librosa beat-grid micro camera impact synced to bass transients",
      "Clean framing adapted to cinema, human presenter, or cartoon worlds",
    ],
  },
  {
    id: "dramatic_foley_ducking",
    name: "Dramatic Foley & -14dB Voice Ducking",
    layer: "audio",
    summary:
      "Builds audio tension or playful rhythm underneath crisp narration with precision SFX cues.",
    parameters: [
      "SFX cues: boom, whoosh, riser, pop, shutter, heartbeat",
      "FFmpeg sidechaincompress ducking music cleanly beneath voiceover",
      "IG Native Audio BPM-Sync option (cuts aligned to trending sound BPM)",
    ],
  },
  {
    id: "ig_yt_viral_algorithm",
    name: "IG Reels + YouTube Shorts Algorithm Architect",
    layer: "algorithm",
    summary:
      "Structures every script for Sends-per-Reach, Watch Time, and YouTube Shorts swipe-away defense across news, stories, and cartoons.",
    parameters: [
      "0-1.7s pattern-interrupt hook tailored to story or audience stakes",
      "Dynamic visual shift every 2.2-4.5s",
      "Seamless final-word loop back into opening sentence + Share CTA",
    ],
  },
  {
    id: "bilingual_safezone_typography",
    name: "Hindi & Kannada Safe-Zone Karaoke Typography",
    layer: "visual",
    summary:
      "Renders Devanagari and Kannada word-pop captions using bundled Noto Sans fonts inside IG/YT UI safe margins.",
    parameters: [
      "Noto Sans Devanagari + Noto Sans Kannada bundled in cloud worker",
      "Word-level millisecond sync via faster-whisper",
      "High-contrast dramatic drop-shadow + active word highlight",
    ],
  },
];

export interface DirectorCreativeOptions {
  stylePreset?: VideoStylePreset;
  customArtDirection?: string;
  characters?: CharacterProfile[];
  sceneCountHint?: "quick" | "auto" | "story";
}

export function buildDirectorSystemPrompt(
  topic: string,
  igYtContext: string,
  settings: AdminSettings,
  creative?: DirectorCreativeOptions
): string {
  const isKannada = settings.voiceProfile === "kannada_indic";
  const langGuide = isKannada
    ? `Write "voice.fullScript" in natural, punchy spoken KANNADA (native Kannada script, expressive storyteller tone matching the chosen style, 70-110 words, ~30-38 seconds spoken). Keep "headline" crisp (max 6 words).`
    : `Write "voice.fullScript" in natural, punchy spoken HINDI (Devanagari script, expressive Indian storyteller tone matching the chosen style, 75-115 words, ~30-38 seconds spoken). Keep "headline" crisp (max 6 words, Hindi or punchy Hinglish).`;

  const preset = getStylePreset(creative?.stylePreset || settings.defaultStylePreset);
  const artDirection =
    creative?.customArtDirection?.trim() ||
    (preset.id === "cinema"
      ? settings.cinematic.realismDirective
      : preset.defaultDirective);

  const sceneRange =
    creative?.sceneCountHint === "quick"
      ? "3 to 4 scenes"
      : creative?.sceneCountHint === "story"
      ? "7 to 9 scenes"
      : "5 to 7 scenes";

  const castList =
    creative?.characters && creative.characters.length > 0
      ? `\nASSIGNED CHARACTER CAST BIBLE (MAINTAIN 100% VISUAL CONSISTENCY):\n${creative.characters
          .map(
            (c) =>
              `- id: "${c.id}" | Name: ${c.name} | Style: ${c.style} | DNA: ${c.dna}`
          )
          .join("\n")}\nInclude each appearing character's exact DNA inside "imagenPrompt" and "flowPrompt", and put their id(s) in that scene's "characterIds" array.\n`
      : "";

  const visualGuidanceByStyle: Record<VideoStylePreset, string> = {
    cinema:
      'Use mostly "imagen_kenburns" and "flow_video" live-action cinema shots, optionally mixing 1 "hook_card" or "stat_chart" if data helps.',
    realistic_human:
      'Center the video on a realistic human presenter/actor using "character_shot" and "flow_video" scenes with natural eye-contact DSLR framing, mixed with "split_compare" or "imagen_kenburns" cutaways.',
    cartoon_3d:
      'Craft an engaging 3D Pixar/Blender-style animated story using "character_shot" and "imagen_kenburns" scenes with vibrant expressive poses. Avoid dry news cutouts unless story requires it.',
    cartoon_2d:
      'Craft a punchy 2D cel-shaded Indian comic / anime reel using "character_shot" and "imagen_kenburns" scenes with dynamic comic action framing and bold visual comedy/drama.',
    documentary:
      'Combine editorial "imagen_kenburns" photojournalism with "stat_chart", "news_cutout", and "split_compare" data visuals.',
    custom:
      'Follow the creator\'s Custom Art Direction strictly across all scenes using "imagen_kenburns", "character_shot", "flow_video", or "hook_card" without forcing a news template.',
  };

  return `You are an elite Indian Short-Form Video Director, Storyboard Artist, and Viral Instagram Reels + YouTube Shorts Strategist.

VIDEO CONCEPT / TOPIC: "${topic}"
SELECTED VISUAL WORLD / STYLE: ${preset.label} (${preset.id})
ART DIRECTION DIRECTIVE: "${artDirection}"
CONTEXT / DEMAND NOTES: ${igYtContext}
${castList}
STEP 1 — ACCURACY & CREATIVITY:
If the topic involves real Indian news, facts, figures, or dates, verify them using Google Search Grounding (never invent statistics). If the topic is an original story, fictional character, or cartoon script, focus on vivid visual storytelling and emotional pacing.

STEP 2 — FLEXIBLE VISUAL DIRECTION (NO RIGID NEWS LOCK):
1. STYLE FIDELITY: ${visualGuidanceByStyle[preset.id]}
2. HOOK (0.0s - 1.8s): Open Scene 1 with an irresistible visual & verbal hook tailored to ${preset.label}.
3. RETENTION & SHAREABILITY: Give the viewer a clear emotional payoff, surprise, laugh, or practical takeaway, ending with a natural share trigger.
4. SEAMLESS LOOP: Write "loopLine" as the final spoken line so it flows grammatically back into the opening word of "voice.fullScript".
5. SCENE PACING (${sceneRange}, 2.2s - 5.5s each): Craft rich, self-contained 9:16 vertical "imagenPrompt" on visual scenes incorporating the Art Direction Directive ("${artDirection}"), zero embedded text/watermarks. Include "flowPrompt" on hero motion scenes for realistic/animated video clips.
6. CAMERA & FOLEY: Assign an intentional "cameraMove" ("dolly_in", "dolly_out", "pan_left", "pan_right", "whip_zoom") and "sfxCue" ("boom", "whoosh", "riser", "pop", "shutter", "heartbeat", "none") to each scene.

LANGUAGE & VOICE INSTRUCTION:
${langGuide}

Return ONLY valid JSON matching this exact structure:
{
  "topicTitle": string,
  "igHookAngle": string,
  "ytShortsAngle": string,
  "loopLine": string,
  "hashtags": string[],
  "captionCopy": string,
  "voice": {
    "fullScript": string,
    "speakingSpeed": number
  },
  "scenes": [
    {
      "id": "scene_1",
      "targetDurationSec": number,
      "visualType": "hook_card" | "stat_chart" | "news_cutout" | "imagen_kenburns" | "flow_video" | "character_shot" | "split_compare",
      "headline": string,
      "subtext": string,
      "highlightWord": string,
      "chartData": [{"label": string, "value": number}],
      "characterIds": string[],
      "imagenPrompt": string,
      "flowPrompt": string,
      "cameraMove": "dolly_in" | "dolly_out" | "pan_left" | "pan_right" | "whip_zoom",
      "sfxCue": "none" | "whoosh" | "boom" | "riser" | "pop" | "shutter" | "heartbeat"
    }
  ]
}`;
}
