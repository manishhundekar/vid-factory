import os
import subprocess
from fastapi import BackgroundTasks, FastAPI, Header, HTTPException

app = FastAPI(title="India Cinematic Reel Factory — HF Parallel Worker")


def run_job(job_id: str, manifest_key: str) -> None:
    env = {
        **os.environ,
        "JOB_ID": job_id,
        "MANIFEST_KEY": manifest_key,
    }
    subprocess.run(["python", "worker/pipeline.py"], env=env, check=True)
    subprocess.run(["bash", "worker/run_render.sh"], env=env, check=True)


@app.get("/health")
def health() -> dict:
    return {"ok": True, "worker": "hf-space-parallel"}


@app.post("/render")
def render(
    payload: dict,
    bg: BackgroundTasks,
    x_worker_secret: str = Header(default=""),
) -> dict:
    expected = os.environ.get("HF_WORKER_SECRET", "")
    if expected and x_worker_secret != expected:
        raise HTTPException(status_code=401, detail="Unauthorized worker secret")
    job_id = payload.get("jobId")
    manifest_key = payload.get("manifestKey")
    if not job_id or not manifest_key:
        raise HTTPException(status_code=400, detail="Missing jobId or manifestKey")
    bg.add_task(run_job, job_id, manifest_key)
    return {"accepted": True, "worker": "hf-space", "jobId": job_id}
