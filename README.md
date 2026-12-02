# India Cinematic News & IG/YT Reel Factory (Cloud Combo 2)

100% non-local cloud pipeline hosted strictly on **Vercel Hobby (deploy only)**, **GitHub Actions** (primary cloud render worker), **Cloudflare R2** (\$0 egress storage & admin config), and **Google AI Pro** (\$10/mo AI Studio developer credits + 1,000/mo Flow dropzone).

## Features Implemented
- **Zero-Extra-Account Trend Radar (`/api/trends`):** Combines Google Trends India RSS, Google News India (EN/HI/KN) RSS, and Gemini `googleSearch` Grounding for live Instagram Reels & YouTube Shorts demand.
- **Admin Login & Settings Panel (`/admin`):** Passcode-protected login (`ADMIN_PASSCODE`) storing live config in R2 (`config/admin-settings.json`):
  - Toggle **HyperFrames** (Apache 2.0 HTML/GSAP) vs **Remotion** (React/TSX)
  - Toggle **Hindi (`kokoro-onnx` Kokoro-82M)** vs **Kannada (`facebook/mms-tts-kan` / `ai4bharat/indic-parler-tts`)**
  - Tune **Cinematic Sliders**: Drama Contrast, 35mm Film Grain, Beat-Drop Shake, Vignette, LUT Preset, 60fps toggle, Caption Style, and Hyperrealistic Prompt Directive
  - Toggle **Execution Target**: GitHub Actions (Primary), Hugging Face Spaces (Secondary), or Parallel Fan-Out (`parallel_both`)
- **6 Cinematic & Viral Algorithm Skills (`src/lib/skills.ts` + `worker/`):** Hyperrealistic prompts, FFmpeg `.cube` LUT + grain stack, 3D parallax + beat-impact rig, dramatic foley + `-14 dB` sidechain ducking, IG + YT Shorts retention loops, and Noto Sans Devanagari/Kannada safe-zone karaoke captions.

## Setup & Deployment
1. Copy `.env.example` to `.env.local` for local preview (or set directly in **Vercel Environment Variables**).
2. Create a free **Cloudflare R2** bucket and add `R2_*` credentials to both **Vercel Env** and **GitHub Repo Secrets**.
3. Push this repository to GitHub (public repo = unlimited 4 vCPU / 16 GB RAM runner minutes; private repo = 2,000 free mins/month).
4. Set `GH_OWNER`, `GH_REPO`, and `GH_PAT` (fine-grained token with `Actions: Read & Write`) in Vercel Env.
5. Deploy to **Vercel Free** (no Vercel Blob, KV, Postgres, or Cron required).
6. *(Future Scope)* Deploy `hf-space/` as a Docker Space on Hugging Face Spaces and add `HF_SPACE_URL` + `HF_WORKER_SECRET` to Vercel Env for parallel execution.
