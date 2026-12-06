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
    id: "editorial_fact_briefing",
    name: "Live News Fact & Evidence Retrieval",
    layer: "algorithm",
    summary:
      "Pulls real breaking headlines, publisher sources, and named entities before script generation so narration cites verified facts and demands real news media with on-screen credits.",
    parameters: [
      "Zero-cost live RSS + Wikipedia fact briefing injected before scripting",
      "Per-scene realMediaQuery + mediaSourceCredit attribution",
      "Strict ban on generic filler openings or fabricated statistics",
    ],
  },
  {
    id: "hyperrealistic_prompt_architect",
    name: "Single-Demand Visual & Talking-Scene Director",
    layer: "prompt",
    summary:
      "Assigns every scene a strict mediaKind (photo OR video) and intentional sceneRole (real_footage, character_talking, cinematic_broll, data_visual) so characters act/speak when the story calls for it without drowning real news footage.",
    parameters: [
      "Strict photo-or-video demand per scene",
      "On-camera talking character beats with spokenLine + lip-sync flowPrompt",
      "Real editorial footage intercuts with crisp source credits",
    ],
  },
  {
    id: "ffmpeg_cinema_lut_stack",
    name: "FFmpeg Cinema LUT & Grade Stack",
    layer: "visual",
    summary:
      "Applies theatrical 3D LUT grading, dramatic contrast curves, optional 35mm film grain, and vignette in post-production.",
    parameters: [
      "lut3d (.cube): teal_orange_thriller / noir_breaking / golden_documentary / vibrant_cartoon",
      "Dynamic contrast/saturation mapped to Admin sliders",
      "60fps crisp H.264 High Profile encoding (Cloud or Local Machine)",
    ],
  },
  {
    id: "parallax_beat_camera_rig",
    name: "Full-Bleed Cinema & Lower-Third Framing",
    layer: "visual",
    summary:
      "Replaces static slideshow boxes with full-bleed motion visuals, broadcast lower-thirds, speaker nameplates, and upper-corner source credits synced to bass transients.",
    parameters: [
      "Full-bleed photography & video without giant opaque center cards",
      "Automatic on-screen source credit badge for news media",
      "Speaker nameplate lower-thirds on character talking beats",
    ],
  },
  {
    id: "dramatic_foley_ducking",
    name: "Dramatic Foley & -14dB Voice Ducking",
    layer: "audio",
    summary:
      "Builds audio tension or playful rhythm underneath crisp narration with custom foley cues (boom, rain_thunder, crowd_cheer, siren, chime, glitch, etc.).",
    parameters: [
      "Supports all creative SFX cues with procedural synthesis",
      "FFmpeg sidechaincompress ducking music cleanly beneath voiceover",
      "IG Native Audio BPM-Sync option (cuts aligned to trending sound BPM)",
    ],
  },
  {
    id: "bilingual_safezone_typography",
    name: "Hindi & Kannada Safe-Zone Karaoke Typography",
    layer: "visual",
    summary:
      "Renders Devanagari and Kannada word-pop captions using bundled Noto Sans fonts inside IG/YT UI safe margins.",
    parameters: [
      "Noto Sans Devanagari + Noto Sans Kannada bundled in render worker",
      "Word-level millisecond sync via faster-whisper",
      "High-contrast drop-shadow + active tungsten highlight",
    ],
  },
];

export interface DirectorCreativeOptions {
  stylePreset?: VideoStylePreset;
  customArtDirection?: string;
  characters?: CharacterProfile[];
  sceneCountHint?: "quick" | "auto" | "story";
  liveFacts?: string[];
}

export function buildDirectorSystemPrompt(
  topic: string,
  igYtContext: string,
  settings: AdminSettings,
  creative?: DirectorCreativeOptions
): string {
  const isKannada = settings.voiceProfile === "kannada_indic";
  const langGuide = isKannada
    ? `Write "voice.fullScript" and each scene's "spokenLine" in razor-sharp, conversational broadcast KANNADA (native Kannada script, 85-120 words total, ~32-40 seconds spoken). Sound like a gripping investigative storyteller or documentary host — NEVER robotic or textbook-translated. Keep "headline" ultra-crisp (max 5 words).`
    : `Write "voice.fullScript" and each scene's "spokenLine" in razor-sharp, gripping spoken HINDI / natural urban Hinglish (Devanagari script, 90-125 words total, ~32-40 seconds spoken) in the cadence of elite Indian documentary/explainer creators (tight sentences, active verbs, dramatic pauses, rhetorical tension). Keep "headline" punchy (max 5 words).`;

  const preset = getStylePreset(
    creative?.stylePreset || settings.defaultStylePreset
  );
  const artDirection =
    creative?.customArtDirection?.trim() ||
    (preset.id === "cinema"
      ? settings.cinematic.realismDirective
      : preset.defaultDirective);

  const sceneRange =
    creative?.sceneCountHint === "quick"
      ? "4 scenes"
      : creative?.sceneCountHint === "story"
      ? "7 to 8 scenes"
      : "5 to 6 scenes";

  const hasCharacters = Boolean(
    creative?.characters && creative.characters.length > 0
  );

  const castDirective = hasCharacters
    ? `\nASSIGNED CAST (USE PURPOSEFULLY — DO NOT DROWN OUT THE REAL CONTENT):\n${creative!.characters!
        .map(
          (c) =>
            `- id: "${c.id}" | Name: ${c.name} | Style: ${c.style} | DNA: ${c.dna}`
        )
        .join("\n")}
CHARACTER DIRECTION RULES:
- Do NOT make a boring slideshow with the character pasted on every frame!
- Schedule 2 to 3 purposeful "character_talking" scenes (e.g. cold-open hook, mid-story twist reaction, or final punchline) where the character speaks directly to camera with emotion, hand gestures, and lip-synced dialogue ("mediaKind": "video", "visualType": "character_shot", "speakerName": "<Character Name>", exact "spokenLine", and a vivid lip-sync/acting "flowPrompt" containing their Character DNA).
- Intercut the remaining scenes with "real_footage" (real news photos/clips of the actual subject with "realMediaQuery") or "data_visual" so the real story remains the hero!\n`
    : `\nNO CAST CHARACTERS ASSIGNED:
- Do NOT invent random fictional anchors or generic AI people standing around.
- Focus squarely on the REAL subject matter using "real_footage" (real news photographs & real archival/event video footage with concrete "realMediaQuery" and "mediaSourceCredit"), sharp "data_visual" stat breakdowns, and selective "cinematic_broll".\n`;

  const factsBlock =
    creative?.liveFacts && creative.liveFacts.length > 0
      ? `\nVERIFIED LIVE BRIEFING FACTS (ANCHOR YOUR SCRIPT IN THESE REAL DETAILS — DO NOT IGNORE THEM):\n${creative.liveFacts
          .map((f, i) => `${i + 1}. ${f}`)
          .join("\n")}\n`
      : "";

  const visualGuidanceByStyle: Record<VideoStylePreset, string> = {
    cinema:
      'Mix real editorial news proof ("real_footage") with high-impact widescreen-feel vertical shots ("cinematic_broll"). Every scene must justify its visual.',
    realistic_human:
      'Alternate dynamic on-camera talking host beats ("character_talking", mediaKind="video") with real evidence cutaways ("real_footage", mediaKind="photo" or "video") so it feels like a real edited YouTube Short / Reel, never a static slideshow.',
    cartoon_3d:
      'Direct a kinetic 3D animated short where characters actually perform, react, and speak on camera ("character_talking", mediaKind="video") intercut with expressive world shots ("cinematic_broll").',
    cartoon_2d:
      'Direct a punchy 2D comic/anime short with expressive character dialogue moments ("character_talking") and stylized action panels.',
    documentary:
      'Prioritize authentic editorial photography & real event video ("real_footage") with verifiable "realMediaQuery" + "mediaSourceCredit", paired with crisp "data_visual" stat charts.',
    custom:
      'Follow the creator\'s Custom Art Direction strictly while maintaining single-media-kind clarity (photo OR video per scene).',
  };

  return `You are an elite Indian Investigative Short-Form Director & Viral Scriptwriter (think Mohak Mangal / Nitish Rajput / Vox / Johnny Harris adapted for 35-second Instagram Reels & YouTube Shorts).

VIDEO CONCEPT / TOPIC: "${topic}"
SELECTED VISUAL WORLD: ${preset.label} (${preset.id})
ART DIRECTION: "${artDirection}"
CONTEXT / DEMAND NOTES: ${igYtContext}
${factsBlock}${castDirective}
STRICT ANTI-CASUAL SCRIPTWRITING RULES (ZERO CLICHÉS):
1. BANNED OPENINGS: NEVER start with "Dosto...", "Aaj hum baat karenge...", "Kya aapko pata hai...", "Hello guys...", or generic summaries.
2. BEAT 1 — COLD OPEN SHOCK (0-2.5s): Start mid-tension with a concrete number, unexpected contrast, named entity, or razor-sharp contradiction that creates an immediate curiosity gap.
3. BEAT 2 — CONCRETE EVIDENCE (2.5-10s): Drop specific verified facts (real names, figures, dates, cities, decisions from the briefing). NEVER write vague filler like "bahut bada badlaav hua hai" without naming WHAT changed and HOW MUCH.
4. BEAT 3 — THE HIDDEN TWIST / MECHANISM (10-20s): Explain the non-obvious "why" behind the headline—follow the money, the power play, the loophole, or the human irony.
5. BEAT 4 — PERSONAL STAKES (20-30s): Translate the macro event directly into what it means for an everyday Indian viewer right now.
6. BEAT 5 — KNOCKOUT PAYOFF + LOOP (30-38s): End with a bold, quotable closing thought ("loopLine") that flows grammatically right back into word 1 of "voice.fullScript". NEVER end with "Video ko like aur subscribe karein."

SINGLE-MEDIA-KIND & REAL FOOTAGE RULES (CRITICAL):
- Produce ${sceneRange}, each 2.5s - 6.5s. The concatenation of all scenes' "spokenLine" MUST match "voice.fullScript" cleanly!
- EVERY scene MUST specify "mediaKind": either "photo" OR "video" (NEVER both):
  * Use "mediaKind": "photo" when a crisp real news photo, press still, editorial cutout, or high-detail still works best. Provide "imagenPrompt" (if AI/stylized backup is needed) AND "realMediaQuery" (3-6 clean English words naming the exact real person, landmark, team, or event so our media fetcher finds the REAL photograph!).
  * Use "mediaKind": "video" when motion, real event footage, or an on-camera talking character ("character_talking") is demanded. Provide "flowPrompt" (explicit camera action, lip-sync dialogue delivery, and expression for video generation) AND "realMediaQuery" (for real B-roll/archival footage!).
- For any real-world news/event/person scene, set "sceneRole": "real_footage" and suggest a clean "mediaSourceCredit" placeholder (e.g., "Photo: Press / News Archive" or publisher name from the verified briefing).
- Style note: ${visualGuidanceByStyle[preset.id]}
- Assign expressive "cameraMove" and "sfxCue" (any fitting snake_case foley sound: boom, whoosh, riser, rain_thunder, crowd_cheer, siren, chime, glitch, shutter, heartbeat, none, etc.).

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
      "mediaKind": "photo" | "video",
      "sceneRole": "real_footage" | "character_talking" | "cinematic_broll" | "data_visual",
      "visualType": "imagen_kenburns" | "flow_video" | "character_shot" | "stat_chart" | "news_cutout" | "hook_card" | "split_compare",
      "headline": string,
      "subtext": string,
      "highlightWord": string,
      "spokenLine": string,
      "speakerName": string,
      "realMediaQuery": string,
      "mediaSourceCredit": string,
      "chartData": [{"label": string, "value": number}],
      "characterIds": string[],
      "imagenPrompt": string,
      "flowPrompt": string,
      "cameraMove": string,
      "sfxCue": string
    }
  ]
}`;
}
