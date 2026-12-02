import { AdminSettings } from "./adminSettings";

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
    name: "Hyperrealistic Cinema Prompt Architect",
    layer: "prompt",
    summary:
      "Crafts photorealistic 9:16 prompts for Imagen & Google Flow using physical camera physics instead of flat AI illustrations.",
    parameters: [
      "85mm / 35mm anamorphic depth-of-field",
      "Volumetric chiaroscuro rim lighting & atmospheric haze",
      "Micro-surface skin/metal realism, wet reflections, dynamic framing",
    ],
  },
  {
    id: "ffmpeg_cinema_lut_stack",
    name: "FFmpeg Cinema LUT & 35mm Film Stack",
    layer: "visual",
    summary:
      "Applies theatrical 3D LUT grading, dramatic contrast curves, organic 35mm film grain, and vignette in post-production.",
    parameters: [
      "lut3d (.cube): teal_orange_thriller / noir_breaking / golden_documentary",
      "Dynamic contrast/saturation mapped to Admin Drama slider",
      "60fps crisp H.264 High Profile encoding",
    ],
  },
  {
    id: "parallax_beat_camera_rig",
    name: "3D Parallax & Beat-Impact Camera Rig",
    layer: "visual",
    summary:
      "Drives continuous motion across both HyperFrames and Remotion so static shots feel like live camera moves.",
    parameters: [
      "Continuous dolly-in / whip-zoom easing per scene",
      "Librosa beat-grid micro camera impact synced to bass transients",
      "Subtle cinema letterbox + glowing live-breaking HUD",
    ],
  },
  {
    id: "dramatic_foley_ducking",
    name: "Dramatic Foley & -14dB Voice Ducking",
    layer: "audio",
    summary:
      "Builds theatrical tension underneath crisp narration with sub-bass risers and precision SFX cues.",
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
      "Structures every script for Mosseri's Sends-per-Reach + Watch Time and YouTube Shorts swipe-away defense.",
    parameters: [
      "0-1.7s pattern-interrupt hook with direct India wallet/life stakes",
      "Mandatory visual scene shift every 2.2-3.5s",
      "Seamless final-word loop back into opening sentence + DM-Send CTA",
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
      "High-contrast dramatic drop-shadow + active word highlight pill",
    ],
  },
];

export function buildDirectorSystemPrompt(
  topic: string,
  igYtContext: string,
  settings: AdminSettings
): string {
  const isKannada = settings.voiceProfile === "kannada_indic";
  const langGuide = isKannada
    ? `Write "voice.fullScript" in natural, punchy spoken KANNADA (native Kannada script, conversational dramatic news-storyteller tone, 75-105 words, ~32-38 seconds spoken). Keep "headline" crisp (max 6 words, Kannada or short impactful English/Kannada mix).`
    : `Write "voice.fullScript" in natural, punchy spoken HINDI (Devanagari script, dramatic Indian creator/news-explainer tone, 80-115 words, ~32-38 seconds spoken). Keep "headline" crisp (max 6 words, Hindi or punchy Hinglish).`;

  return `You are an elite Indian Cinematic Trailer Director and Viral Instagram Reels + YouTube Shorts Strategist.

TOPIC TO COVER: "${topic}"
LIVE INDIA IG/YOUTUBE DEMAND CONTEXT: ${igYtContext}

STEP 1 — VERIFY FACTS:
Use Google Search Grounding to verify accurate, up-to-date Indian facts, figures, dates, rupees/percentages, and official announcements. Never invent statistics.

STEP 2 — APPLY ALL 6 CINEMATIC & VIRAL ALGORITHM SKILLS:
1. IG & YT HOOK (0.0s - 1.8s): Open Scene 1 with a gripping, dramatic pattern-interrupt statement or shocking Indian stat that stops the thumb immediately.
2. RETENTION & DM SHARES (MOSSERI SIGNALS): Frame why ordinary Indians should care right now (money, career, tech, policy, cricket, pride) and end with a DM-share trigger ("Send this to...").
3. SEAMLESS LOOP: Write "loopLine" as the final spoken line so it flows grammatically straight back into the very first word of "voice.fullScript".
4. SCENE PACING (5 to 7 scenes, 2.2s - 5.5s each): Include 3 to 4 "imagen_kenburns" scenes (each with a unique hyperrealistic "imagenPrompt" for Nano Banana / Flow stills) mixed with dramatic "hook_card", "stat_chart", and "news_cutout" scenes. Also include "flowPrompt" on Scene 1 in case the creator drops a Flow video clip.
5. HYPERREALISTIC CINEMA PROMPTS: Craft ultra-cinematic prompts incorporating: "${settings.cinematic.realismDirective}", dramatic contrast (${settings.cinematic.dramaContrast}%), LUT mood (${settings.cinematic.lutPreset}), vertical 9:16 framing, no embedded text.
6. DRAMATIC FOLEY: Assign an appropriate "sfxCue" ("boom", "whoosh", "riser", "pop", "shutter", "heartbeat") and "cameraMove" ("dolly_in", "dolly_out", "pan_left", "pan_right", "whip_zoom") to each scene.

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
      "visualType": "hook_card" | "stat_chart" | "news_cutout" | "imagen_kenburns" | "flow_video",
      "headline": string,
      "subtext": string,
      "highlightWord": string,
      "chartData": [{"label": string, "value": number}],
      "imagenPrompt": string,
      "flowPrompt": string,
      "cameraMove": "dolly_in" | "dolly_out" | "pan_left" | "pan_right" | "whip_zoom",
      "sfxCue": "none" | "whoosh" | "boom" | "riser" | "pop" | "shutter" | "heartbeat"
    }
  ]
}`;
}
