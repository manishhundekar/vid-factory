# Hugging Face Spaces — Secondary Parallel Render Worker (Future Scope)

This folder packages the exact same `worker/` pipeline (HyperFrames + Remotion + Kokoro Hindi + Kannada MMS/Indic-Parler + FFmpeg Cinema LUTs) as a **Docker Space** (`2 vCPU / 16 GB RAM` free tier, or ZeroGPU for fast `ai4bharat/indic-parler-tts` Kannada narration).

## Deploy Steps
1. Create a new **Hugging Face Space** with SDK **Docker**.
2. Copy the repo's `worker/` folder and `hf-space/Dockerfile` + `hf-space/app.py` into the Space.
3. Add Space Secrets: `R2_ACCOUNT_ID`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `HF_WORKER_SECRET`.
4. Set `HF_SPACE_URL` and `HF_WORKER_SECRET` in Vercel Environment Variables.
5. In `/admin`, switch **Cloud Execution Target** to **Parallel Fan-Out** to render Hindi on GitHub Actions and Kannada on Hugging Face Spaces simultaneously!
