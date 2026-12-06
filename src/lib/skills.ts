import { AdminSettings } from "./adminSettings";
import {
  buildMasterCharacterSheet,
  CharacterProfile,
  getStylePreset,
  ProductionMode,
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
  productionMode?: ProductionMode;
  customArtDirection?: string;
  characters?: CharacterProfile[];
  sceneCountHint?: "quick" | "auto" | "story";
  liveFacts?: string[];
  voiceProfileOverride?: AdminSettings["voiceProfile"];
}

export function buildDirectorSystemPrompt(
  topic: string,
  igYtContext: string,
  settings: AdminSettings,
  creative?: DirectorCreativeOptions
): string {
  const voiceProfile = creative?.voiceProfileOverride || settings.voiceProfile;
  const langGuide =
    voiceProfile === "kannada_indic"
      ? `Write "voice.fullScript" and each scene's "spokenLine" in razor-sharp, conversational broadcast KANNADA (native Kannada script, 85-120 words total, ~32-40 seconds spoken). Sound like a gripping investigative storyteller or cinema narrator — NEVER robotic or textbook-translated. Keep "headline" ultra-crisp (max 5 words).`
      : voiceProfile === "english_kokoro"
      ? `Write "voice.fullScript" and each scene's "spokenLine" in razor-sharp, evocative spoken ENGLISH (90-125 words total, ~32-40 seconds spoken) in the cadence of elite short-film directors and documentary creators (active verbs, vivid imagery, cinematic tension, zero fluff). Keep "headline" punchy (max 5 words).`
      : `Write "voice.fullScript" and each scene's "spokenLine" in razor-sharp, gripping spoken HINDI / natural urban Hinglish (STRICTLY Devanagari Hindi script — NEVER Urdu or Perso-Arabic script, 90-125 words total, ~32-40 seconds spoken) in the cadence of elite Indian filmmakers & documentary creators (tight sentences, active verbs, dramatic pauses, rhetorical tension). Keep "headline" punchy (max 5 words).`;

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

  const productionMode: ProductionMode =
    creative?.productionMode ||
    (hasCharacters
      ? "character_film"
      : preset.id === "documentary"
      ? "real_news"
      : "cinematic_world");

  const masterSheet = hasCharacters
    ? buildMasterCharacterSheet(creative!.characters!)
    : "";

  const castDirective = hasCharacters
    ? `\n${masterSheet}
STRICT CHARACTER CONSISTENCY RULES (NON-NEGOTIABLE):
- ONLY use characters from the LOCKED CHARACTER CONSISTENCY SHEET above (by their exact "id": ${creative!
        .characters!.map((c) => `"${c.id}" (${c.name})`)
        .join(", ")}).
- NEVER invent new unnamed characters, random hosts, or alternate clothing/hairstyles between scenes!
- Whenever a locked character appears in a scene, include their exact "id" in "characterIds", repeat their EXACT wardrobe, face, hair, and lighting descriptors inside "flowPrompt" / "imagenPrompt" so every shot looks like the SAME actor in the SAME movie!
- Schedule connected cinematic moments: establishing shots, over-the-shoulder action, and expressive "character_talking" scenes ("mediaKind": "video", "speakerName": "<Character Name>", exact "spokenLine", explicit lip-sync delivery & body language in "flowPrompt").\n`
    : `\nNO CAST CHARACTERS ASSIGNED:
- Do NOT invent random fictional anchors, generic AI hosts, or inconsistent people across scenes.
- Focus squarely on the cinematic world, atmosphere, environment, objects, or real-world documentary subjects.\n`;

  const modeDirective =
    productionMode === "real_news"
      ? `PRODUCTION MODE: REAL NEWS & DOCUMENTARY
- Anchor every claim in verifiable real-world facts and prioritize "sceneRole": "real_footage" with concrete English "realMediaQuery" (3-5 clean spaced words naming real landmarks, people, cities, or institutions, e.g. "Vidhana Soudha Bengaluru", "ISRO rocket launch") and "mediaSourceCredit".
- Use "overlayMode": "lower_third" for news footage and "card" only for "stat_chart" / "data_visual".`
      : productionMode === "character_film"
      ? `PRODUCTION MODE: CINEMATIC SHORT FILM (CHARACTER-LED)
- Direct a cohesive short film — NOT a photo slideshow!
- Maintain strict world continuity: identical time of day, weather, color palette, lens language, and locked character appearance from Scene 1 through the final frame.
- Vary shot sizes like a film director: Wide Establishing -> Medium Tracking Action -> Tight Emotional Close-Up / Talking Dialogue -> Cutaway Detail -> Climactic Payoff.
- Default "overlayMode": "clean_cinema" so visuals breathe edge-to-edge without news boxes covering the cinematography.`
      : `PRODUCTION MODE: CINEMATIC WORLD / VISUAL STORY
- Direct an immersive cinematic world — NOT a slideshow with boxes on top!
- Maintain consistent atmosphere, color grading, lens aesthetic, and continuous spatial flow from shot to shot (Establishing Wide -> Dynamic Motion Tracking -> Intimate Detail -> Twist Reveal -> Lingering Final Frame).
- Prefer "mediaKind": "video" for hero motion shots and "mediaKind": "photo" for atmospheric stills with intentional camera moves ("dolly_in", "dolly_out", "pan_left", "pan_right", "handheld_push").
- Default "overlayMode": "clean_cinema" so the frame feels like a real short film.`;

  const factsBlock =
    creative?.liveFacts && creative.liveFacts.length > 0
      ? `\nVERIFIED LIVE BRIEFING FACTS (ANCHOR YOUR SCRIPT IN THESE REAL DETAILS WHEN RELEVANT):\n${creative.liveFacts
          .map((f, i) => `${i + 1}. ${f}`)
          .join("\n")}\n`
      : "";

  const visualGuidanceByStyle: Record<VideoStylePreset, string> = {
    cinema:
      "Theatrical 35mm/85mm live-action cinema with atmospheric depth, practical lighting, wet reflections, and continuous world-building across every cut.",
    realistic_human:
      "Authentic natural human cinematography on 50mm DSLR lenses with genuine eye contact, expressive acting, and grounded real-world environments.",
    cartoon_3d:
      "Pixar/Blender-grade 3D animated short film with expressive character acting, cohesive lighting, and rich tactile worlds.",
    cartoon_2d:
      "Modern Indian graphic-novel / anime short film with consistent bold linework, expressive character acting, and dynamic framing.",
    documentary:
      "Authentic editorial photojournalism and archival footage paired with verifiable source credits and crisp data visuals.",
    custom:
      "Follow the creator's Custom Art Direction strictly while keeping visual world and character appearance 100% consistent across every scene.",
  };

  return `You are an elite Indian Short-Film Director, Cinematographer & Investigative Storyteller crafting 35-second vertical 9:16 cinema pieces & documentaries.

VIDEO CONCEPT / TOPIC: "${topic}"
SELECTED VISUAL WORLD: ${preset.label} (${preset.id})
ART DIRECTION: "${artDirection}"
CONTEXT / DEMAND NOTES: ${igYtContext}
${modeDirective}
${factsBlock}${castDirective}
STORYTELLING & ANTI-CLICHÉ RULES:
1. BANNED OPENINGS: NEVER start with "Dosto...", "Aaj hum baat karenge...", "Kya aapko pata hai...", "Hello guys...", or generic textbook summaries.
2. BEAT 1 — COLD OPEN HOOK (0-3s): Drop straight into tension, mystery, a vivid visual contrast, or a concrete fact.
3. BEAT 2 — IMMERSION & EVIDENCE (3-12s): Ground the viewer in specific sensory details, real names, places, or emotional stakes.
4. BEAT 3 — THE TURN / ESCALATION (12-22s): Reveal the deeper twist, conflict, or hidden mechanism.
5. BEAT 4 — CLIMAX & PAYOFF (22-35s): Deliver a memorable visual/emotional punchline with a seamless "loopLine" back into Beat 1. NEVER end with "Like and subscribe."

SINGLE-MEDIA-KIND & VISUAL CONTINUITY RULES (CRITICAL):
- Produce ${sceneRange}, each 2.5s - 6.5s. The concatenation of all scenes' "spokenLine" MUST match "voice.fullScript" cleanly!
- EVERY scene MUST specify "mediaKind": either "photo" OR "video" (NEVER both):
  * "mediaKind": "photo" -> write a vivid, self-contained 9:16 visual prompt in "imagenPrompt" (with lens, lighting, environment, and locked Character DNA if any) plus a clean spaced English "realMediaQuery".
  * "mediaKind": "video" -> write an explicit motion & acting prompt in "flowPrompt" (camera movement, subject action, lighting, locked Character DNA if any, and facial/lip-sync emotion) plus a clean spaced English "realMediaQuery".
- Style note: ${visualGuidanceByStyle[preset.id]}
- Choose purposeful "cameraMove" ("dolly_in" | "dolly_out" | "pan_left" | "pan_right" | "whip_zoom" | "handheld_push" | "static_lock") and expressive "sfxCue" (any snake_case foley sound: boom, whoosh, riser, rain_thunder, crowd_cheer, siren, chime, glitch, shutter, heartbeat, none, etc.).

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
      "overlayMode": "clean_cinema" | "lower_third" | "card",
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
