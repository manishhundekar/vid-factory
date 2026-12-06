#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

PYTHON_BIN="python3"
if ! command -v "$PYTHON_BIN" >/dev/null 2>&1; then
  PYTHON_BIN="python"
fi

echo "=== [LOCAL_RENDER] Starting local reel pipeline for JOB_ID=${JOB_ID:-unknown} ==="

on_error() {
  local exit_code=$?
  echo "=== [LOCAL_RENDER] Pipeline failed with exit code ${exit_code} ==="
  "$PYTHON_BIN" - <<'PY' || true
import json, os
from pathlib import Path

job_id = os.environ.get("JOB_ID", "").strip()
local_dir = os.environ.get("LOCAL_STUDIO_DIR", "").strip()
if job_id and local_dir:
    status_path = Path(local_dir) / "jobs" / job_id / "status.json"
    status_path.parent.mkdir(parents=True, exist_ok=True)
    status_path.write_text(
        json.dumps(
            {
                "jobId": job_id,
                "stage": "failed",
                "progress": 0,
                "message": "Local render failed. Check .local-studio/jobs/<jobId>/render.log for details (verify python3, ffmpeg, and worker dependencies are installed).",
                "error": "Local render exited with an error. Inspect render.log.",
            },
            indent=2,
        ),
        encoding="utf-8",
    )
PY
  exit "$exit_code"
}

trap on_error ERR

"$PYTHON_BIN" pipeline.py
bash run_render.sh

echo "=== [LOCAL_RENDER] Completed JOB_ID=${JOB_ID:-unknown} ==="
