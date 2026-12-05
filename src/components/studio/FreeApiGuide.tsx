"use client";

import { useState } from "react";

interface FreeApiGuideProps {
  freeKeyOnlyMode: boolean;
  onEnableFreeMode: () => void;
  sessionApiCalls: number;
}

export function FreeApiGuide({
  freeKeyOnlyMode,
  onEnableFreeMode,
  sessionApiCalls,
}: FreeApiGuideProps) {
  const [reelsPerDay, setReelsPerDay] = useState(5);
  const [scenesPerReel, setScenesPerReel] = useState(6);
  const [visualEngine, setVisualEngine] = useState<
    "free_hf" | "free_flow" | "paid_api"
  >("free_flow");
  const [voiceEngine, setVoiceEngine] = useState<
    "free_local" | "free_gemini_tts"
  >("free_local");

  const monthlyVideos = reelsPerDay * 30;
  const callsPerReel = voiceEngine === "free_gemini_tts" ? 2 : 1;
  const dailyFreeCalls = reelsPerDay * callsPerReel;
  const imgsPerReel = Math.max(2, Math.round(scenesPerReel * 0.6));
  const monthlyCost =
    visualEngine === "paid_api" ? monthlyVideos * imgsPerReel * 0.039 : 0;

  return (
    <div className="max-w-[1440px] mx-auto px-5 sm:px-6 py-6 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-4 border-b border-white/[0.07]">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-white">
            100% Free Google API Key Plan &amp; Cost Simulator
          </h1>
          <p className="text-xs sm:text-sm text-[#a1a7b3] mt-1 max-w-3xl">
            Exact breakdown of which Google Gemini models run free with a
            standard Google AI Studio key, which require billing, and how to
            produce realistic human &amp; cartoon videos at ₹0/month.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span className="font-mono tabular-nums text-xs text-[#a1a7b3]">
            Session API calls: {sessionApiCalls}
          </span>
          {!freeKeyOnlyMode ? (
            <button
              type="button"
              onClick={onEnableFreeMode}
              className="px-4 py-2 rounded-md bg-tungsten hover:bg-tungsten-hover text-xs font-display font-bold text-tungsten-ink transition-colors whitespace-nowrap"
            >
              Switch Studio to 100% Free Key Mode
            </button>
          ) : (
            <span className="text-xs font-semibold text-emerald-400">
              Free Key Guard Active
            </span>
          )}
        </div>
      </div>

      {/* Interactive Monthly Quota & Cost Calculator */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 bg-panel border border-white/10 rounded-lg p-5">
        <div className="space-y-4">
          <h2 className="font-display text-base font-bold text-white">
            Monthly Quota &amp; Cost Simulator
          </h2>

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs text-[#a1a7b3]">
              <span>Reels Produced Per Day</span>
              <strong className="font-mono tabular-nums text-white">
                {reelsPerDay} reels/day
              </strong>
            </div>
            <input
              type="range"
              min={1}
              max={20}
              value={reelsPerDay}
              onChange={(e) => setReelsPerDay(Number(e.target.value))}
              className="w-full accent-tungsten"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs text-[#a1a7b3]">
              <span>Average Scenes Per Reel</span>
              <strong className="font-mono tabular-nums text-white">
                {scenesPerReel} scenes
              </strong>
            </div>
            <input
              type="range"
              min={3}
              max={10}
              value={scenesPerReel}
              onChange={(e) => setScenesPerReel(Number(e.target.value))}
              className="w-full accent-tungsten"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#a1a7b3] mb-1.5">
                Visual Generation Engine
              </label>
              <select
                value={visualEngine}
                onChange={(e) =>
                  setVisualEngine(e.target.value as typeof visualEngine)
                }
                className="w-full rounded-md bg-inputbg border border-white/15 px-3 py-2 text-xs text-white focus:outline-none focus:border-tungsten"
              >
                <option value="free_flow">
                  Free Google Flow / Whisk Credits + Upload (₹0)
                </option>
                <option value="free_hf">
                  Free HF Space (FLUX.1 + Cartoon SDXL — ₹0)
                </option>
                <option value="paid_api">
                  Paid Gemini Image API (~$0.039/image)
                </option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#a1a7b3] mb-1.5">
                Voiceover Engine
              </label>
              <select
                value={voiceEngine}
                onChange={(e) =>
                  setVoiceEngine(e.target.value as typeof voiceEngine)
                }
                className="w-full rounded-md bg-inputbg border border-white/15 px-3 py-2 text-xs text-white focus:outline-none focus:border-tungsten"
              >
                <option value="free_local">
                  Kokoro-82M / Indic TTS on Worker (₹0)
                </option>
                <option value="free_gemini_tts">
                  Gemini 3.8 Flash-Lite TTS (Free Tier — ₹0)
                </option>
              </select>
            </div>
          </div>
        </div>

        <div className="bg-canvas border border-white/[0.08] rounded-lg p-5 flex flex-col justify-between gap-4">
          <div>
            <div className="text-xs text-[#6b7280] mb-1">
              Projected Monthly Production
            </div>
            <div className="font-display text-sm font-bold text-white">
              {monthlyCost === 0
                ? `${monthlyVideos} reels/month · 100% inside Free Google Key + Free Cloud Worker limits`
                : `${monthlyVideos} reels/month · Hybrid Mode (Free Script + Paid API Images)`}
            </div>
            <p className="text-xs text-[#a1a7b3] mt-1.5 leading-relaxed">
              {monthlyCost === 0
                ? `Each reel burns only ${callsPerReel} free Gemini call(s) via single-call batched JSON generation. All images, cartoon characters, voiceovers, captions, and 60fps FFmpeg renders cost ₹0.`
                : `Script & storyboard stay ₹0 on your free key; ~${imgsPerReel} paid API stills per reel add ~$${monthlyCost.toFixed(2)}/mo. Switch to Flow Bridge or HF Free Space for $0.00.`}
            </p>
          </div>

          <div className="grid grid-cols-3 gap-4 pt-3 border-t border-white/[0.07]">
            <div>
              <span className="block text-[11px] text-[#6b7280]">
                Free API Calls / Day
              </span>
              <strong className="font-mono tabular-nums text-xl text-sky-400">
                {dailyFreeCalls}
              </strong>
            </div>
            <div>
              <span className="block text-[11px] text-[#6b7280]">
                Videos / Month
              </span>
              <strong className="font-mono tabular-nums text-xl text-white">
                {monthlyVideos}
              </strong>
            </div>
            <div>
              <span className="block text-[11px] text-[#6b7280]">
                Est. Monthly Bill
              </span>
              <strong
                className={`font-mono tabular-nums text-xl ${
                  monthlyCost === 0 ? "text-emerald-400" : "text-tungsten"
                }`}
              >
                ${monthlyCost.toFixed(2)}
              </strong>
            </div>
          </div>
        </div>
      </div>

      {/* Exact Model Matrix */}
      <div className="rounded-lg border border-white/[0.07] bg-panel overflow-x-auto">
        <table className="w-full min-w-[760px] text-left border-collapse">
          <thead>
            <tr className="bg-surface border-b border-white/[0.07] text-[11.5px] font-semibold text-[#6b7280]">
              <th className="py-3 px-4 w-[22%]">Pipeline Stage</th>
              <th className="py-3 px-4 w-[25%]">Google Model ID</th>
              <th className="py-3 px-4 w-[16%]">Free Key?</th>
              <th className="py-3 px-4 w-[37%]">Zero-Cost Strategy in Studio</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.06] text-xs text-[#a1a7b3]">
            <tr>
              <td className="py-3.5 px-4 font-semibold text-white">
                Script, Storyboard &amp; Character DNA
              </td>
              <td className="py-3.5 px-4 font-mono text-[11.5px]">
                gemini-4-hydrogen
                <br />
                gemini-3.1-flash-lite
                <br />
                gemini-3.5-flash-lite
              </td>
              <td className="py-3.5 px-4 font-semibold text-emerald-400">
                YES — 100% Free
              </td>
              <td className="py-3.5 px-4">
                Generates complete multi-scene JSON, dialogue, camera moves, SFX
                cues, and Character-DNA prompts in 1 single API call per reel.
              </td>
            </tr>
            <tr>
              <td className="py-3.5 px-4 font-semibold text-white">
                India RSS News + Fact Grounding
              </td>
              <td className="py-3.5 px-4 font-mono text-[11.5px]">
                RSS XML (0 tokens) + googleSearch fallback
              </td>
              <td className="py-3.5 px-4 font-semibold text-emerald-400">
                YES — Free Daily Cap
              </td>
              <td className="py-3.5 px-4">
                Browsing news feeds burns 0 tokens; automatic fallback skips
                Search Grounding cleanly if free daily search cap is hit.
              </td>
            </tr>
            <tr>
              <td className="py-3.5 px-4 font-semibold text-white">
                Voiceover &amp; Millisecond Captions
              </td>
              <td className="py-3.5 px-4 font-mono text-[11.5px]">
                Kokoro-82M + MMS-TTS + faster-whisper
              </td>
              <td className="py-3.5 px-4 font-semibold text-emerald-400">
                YES — Unlimited ₹0
              </td>
              <td className="py-3.5 px-4">
                Runs directly on your free GitHub Actions (2,000 mins/mo) or
                Hugging Face Space worker in Hindi and Kannada.
              </td>
            </tr>
            <tr>
              <td className="py-3.5 px-4 font-semibold text-white">
                Image Generation (Realistic &amp; Cartoon)
              </td>
              <td className="py-3.5 px-4 font-mono text-[11.5px]">
                gemini-3.1-flash-lite-image
                <br />
                gemini-nano-banana-2.1
              </td>
              <td className="py-3.5 px-4 font-semibold text-red-400">
                Paid Key Only
              </td>
              <td className="py-3.5 px-4">
                <strong className="text-white">₹0 Workaround Built-In:</strong>{" "}
                Copy Character-Locked prompts to Google Flow / Whisk free web
                credits and upload PNG/MP4 to R2, OR route Settings → Image
                Provider to your free Hugging Face Space worker.
              </td>
            </tr>
            <tr>
              <td className="py-3.5 px-4 font-semibold text-white">
                AI Video Motion (Realistic / Veo)
              </td>
              <td className="py-3.5 px-4 font-mono text-[11.5px]">
                gemini-omni-1.2-flash (Veo)
              </td>
              <td className="py-3.5 px-4 font-semibold text-red-400">
                Paid Key Only
              </td>
              <td className="py-3.5 px-4">
                <strong className="text-white">₹0 Workaround Built-In:</strong>{" "}
                Copy Flow Video Prompts for free Flow clips + Upload MP4, paired
                with 60fps Ken Burns 3D Parallax &amp; Beat-Impact Camera Rig.
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
