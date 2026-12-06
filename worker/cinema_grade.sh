#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

# Read cinematic parameters from render_props.json
EVAL_ENV=$(node -e "
const p = require('./render_props.json');
const c = p.manifest.settings.cinematic;
const drama = (1.0 + (c.dramaContrast / 100) * 0.24).toFixed(3);
const grain = Math.round((c.filmGrain / 100) * 22);
const vig = (Math.PI / (6.5 - (c.vignetteStrength / 100) * 2.5)).toFixed(3);
console.log(\`LUT=\${c.lutPreset} DRAMA=\${drama} GRAIN=\${grain} VIG=\${vig} MODE=\${p.manifest.audio.mode}\`);
")
eval "$EVAL_ENV"

LUT_FILE="luts/${LUT}.cube"
if [ ! -f "$LUT_FILE" ]; then
  LUT_FILE="luts/teal_orange_thriller.cube"
fi
BGM_INPUT=""
if [ "$MODE" != "ig_native_bpm_sync" ]; then
  if [ -f "bgm.mp3" ]; then
    BGM_INPUT="bgm.mp3"
  elif [ -f "bgm.wav" ]; then
    BGM_INPUT="bgm.wav"
  fi
fi

VF_CHAIN="lut3d=${LUT_FILE},eq=contrast=${DRAMA}:saturation=1.12"
if [ "$GRAIN" -gt 0 ]; then
  VF_CHAIN="${VF_CHAIN},noise=alls=${GRAIN}:allf=t+u"
fi
VF_CHAIN="${VF_CHAIN},vignette=${VIG}"

if [ -n "$BGM_INPUT" ]; then
  ffmpeg -y -i raw_render.mp4 -i voice.wav -i "$BGM_INPUT" -i sfx_mix.wav \
    -vf "$VF_CHAIN" \
    -filter_complex "[2:a]aloop=loop=-1:size=2e+09,volume=0.35[bgm]; \
                     [bgm][1:a]sidechaincompress=threshold=0.02:ratio=6:attack=35:release=320[ducked]; \
                     [ducked][1:a][3:a]amix=inputs=3:weights='1 1.2 0.85':normalize=0[aout]" \
    -map 0:v -map "[aout]" \
    -c:v libx264 -profile:v high -level 4.2 -preset medium -crf 18 -pix_fmt yuv420p \
    -c:a aac -b:a 192k -shortest -movflags +faststart final_reel.mp4
else
  # IG Native Audio Sync Mode (Voice + Foley SFX only, cuts aligned to trending IG track BPM)
  ffmpeg -y -i raw_render.mp4 -i voice.wav -i sfx_mix.wav \
    -vf "$VF_CHAIN" \
    -filter_complex "[1:a][2:a]amix=inputs=2:weights='1.2 0.85':normalize=0[aout]" \
    -map 0:v -map "[aout]" \
    -c:v libx264 -profile:v high -level 4.2 -preset medium -crf 18 -pix_fmt yuv420p \
    -c:a aac -b:a 192k -shortest -movflags +faststart final_reel.mp4
fi

PYTHON_BIN="python3"
if ! command -v "$PYTHON_BIN" >/dev/null 2>&1; then
  PYTHON_BIN="python"
fi

"$PYTHON_BIN" - <<'PY'
import json, os, shutil
from pathlib import Path

job_id = os.environ["JOB_ID"].strip()
local_render = os.environ.get("LOCAL_RENDER", "false").strip().lower() == "true"
local_dir = Path(os.environ.get("LOCAL_STUDIO_DIR", str(Path.cwd().parent / ".local-studio"))).resolve()
ready_payload = {
    "jobId": job_id,
    "stage": "ready",
    "progress": 100,
    "message": "Cinematic Reel Ready!",
}

if local_render:
    renders_dir = local_dir / "renders"
    renders_dir.mkdir(parents=True, exist_ok=True)
    shutil.copy2("final_reel.mp4", renders_dir / f"{job_id}.mp4")

    status_path = local_dir / "jobs" / job_id / "status.json"
    status_path.parent.mkdir(parents=True, exist_ok=True)
    status_path.write_text(json.dumps(ready_payload), encoding="utf-8")
    print(f"Saved local render to {renders_dir / f'{job_id}.mp4'}")

r2_keys = ("R2_ACCOUNT_ID", "R2_BUCKET", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY")
if all(os.environ.get(k, "").strip() for k in r2_keys):
    import boto3

    r2 = boto3.client(
        "s3",
        endpoint_url=f"https://{os.environ['R2_ACCOUNT_ID'].strip()}.r2.cloudflarestorage.com",
        aws_access_key_id=os.environ["R2_ACCESS_KEY_ID"].strip(),
        aws_secret_access_key=os.environ["R2_SECRET_ACCESS_KEY"].strip(),
    )
    bucket = os.environ["R2_BUCKET"].strip()
    r2.upload_file("final_reel.mp4", bucket, f"renders/{job_id}.mp4", ExtraArgs={"ContentType": "video/mp4"})
    r2.put_object(
        Bucket=bucket,
        Key=f"jobs/{job_id}/status.json",
        Body=json.dumps(ready_payload),
        ContentType="application/json",
    )
    print(f"Uploaded renders/{job_id}.mp4 to R2")
elif not local_render:
    raise RuntimeError("R2 credentials are missing and LOCAL_RENDER is not enabled.")
PY
