import json
import math
import os
import re
import shutil
import urllib.request
from pathlib import Path

import librosa
import numpy as np
import soundfile as sf
from faster_whisper import WhisperModel

ROOT = Path(__file__).resolve().parent
CACHE = ROOT / ".cache"
ASSETS = ROOT / "assets"
LUTS = ROOT / "luts"
CACHE.mkdir(parents=True, exist_ok=True)
ASSETS.mkdir(parents=True, exist_ok=True)
LUTS.mkdir(parents=True, exist_ok=True)

LOCAL_RENDER = os.environ.get("LOCAL_RENDER", "false").strip().lower() == "true"
LOCAL_STUDIO_DIR = Path(
    os.environ.get("LOCAL_STUDIO_DIR", str(ROOT.parent / ".local-studio"))
).resolve()

R2_ENV_KEYS = [
    "R2_ACCOUNT_ID",
    "R2_BUCKET",
    "R2_ACCESS_KEY_ID",
    "R2_SECRET_ACCESS_KEY",
]
R2_CONFIGURED = (not LOCAL_RENDER) and all(
    os.environ.get(k, "").strip() for k in R2_ENV_KEYS
)

REQUIRED_ENV = ["JOB_ID", "MANIFEST_KEY"]
if not LOCAL_RENDER:
    REQUIRED_ENV.extend(R2_ENV_KEYS)

missing = [k for k in REQUIRED_ENV if not os.environ.get(k, "").strip()]
if missing:
    raise RuntimeError(
        "Missing required environment variables: "
        + ", ".join(missing)
        + ". Set LOCAL_RENDER=true for local machine rendering, or configure R2_ACCOUNT_ID, R2_BUCKET, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY."
    )

BUCKET = "" if LOCAL_RENDER else os.environ.get("R2_BUCKET", "").strip()
JOB_ID = os.environ["JOB_ID"].strip()
MANIFEST_KEY = os.environ["MANIFEST_KEY"].strip()

r2 = None
if R2_CONFIGURED:
    import boto3

    r2 = boto3.client(
        "s3",
        endpoint_url=f"https://{os.environ['R2_ACCOUNT_ID'].strip()}.r2.cloudflarestorage.com",
        aws_access_key_id=os.environ["R2_ACCESS_KEY_ID"].strip(),
        aws_secret_access_key=os.environ["R2_SECRET_ACCESS_KEY"].strip(),
    )


def _safe_local_path(key: str) -> Path:
    clean = key.lstrip("/")
    target = (LOCAL_STUDIO_DIR / clean).resolve()
    if LOCAL_STUDIO_DIR not in target.parents and target != LOCAL_STUDIO_DIR:
        raise ValueError(f"Unsafe asset key outside studio directory: {key}")
    return target


def fetch_asset(key: str, dest: Path) -> Path:
    local_src = _safe_local_path(key)
    if local_src.is_file():
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(local_src, dest)
        return dest
    if r2 is not None and BUCKET:
        dest.parent.mkdir(parents=True, exist_ok=True)
        r2.download_file(BUCKET, key, str(dest))
        return dest
    raise FileNotFoundError(
        f"Asset '{key}' not found in local studio ({local_src}) and R2 is not configured."
    )


def update_status(stage: str, progress: int, message: str = "") -> None:
    payload = {
        "jobId": JOB_ID,
        "stage": stage,
        "progress": progress,
        "message": message,
    }
    if LOCAL_RENDER or r2 is None:
        status_path = _safe_local_path(f"jobs/{JOB_ID}/status.json")
        status_path.parent.mkdir(parents=True, exist_ok=True)
        status_path.write_text(json.dumps(payload), encoding="utf-8")

    if r2 is not None and BUCKET:
        try:
            r2.put_object(
                Bucket=BUCKET,
                Key=f"jobs/{JOB_ID}/status.json",
                Body=json.dumps(payload),
                ContentType="application/json",
            )
        except Exception as exc:
            if not LOCAL_RENDER:
                raise
            print(f"[warn] Could not mirror status to R2: {exc}")


def ensure_file(url: str, dest: Path) -> Path:
    if not dest.exists():
        print(f"Downloading {url} -> {dest}")
        urllib.request.urlretrieve(url, dest)
    return dest


def generate_cube_luts() -> None:
    """Create 4 deterministic 17x17x17 3D .cube LUTs for FFmpeg cinema grading."""
    presets = {
        "teal_orange_thriller": lambda r, g, b: (
            min(1.0, r * 1.08 + (1 - b) * 0.04),
            g * 0.99,
            min(1.0, b * 1.06 + (1 - r) * 0.07),
        ),
        "noir_breaking": lambda r, g, b: (
            min(1.0, (r * 0.92 + (r - 0.5) * 0.14)),
            max(0.0, g * 0.78),
            max(0.0, b * 0.80),
        ),
        "golden_documentary": lambda r, g, b: (
            min(1.0, r * 1.09 + 0.02),
            min(1.0, g * 1.03 + 0.01),
            max(0.0, b * 0.91),
        ),
        "clean_tech": lambda r, g, b: (
            max(0.0, r * 0.96),
            min(1.0, g * 1.02),
            min(1.0, b * 1.08 + 0.02),
        ),
        "vibrant_cartoon": lambda r, g, b: (
            min(1.0, r * 1.12 + 0.02),
            min(1.0, g * 1.10 + 0.02),
            min(1.0, b * 1.12 + 0.01),
        ),
    }
    size = 17
    for name, fn in presets.items():
        path = LUTS / f"{name}.cube"
        if path.exists():
            continue
        lines = [f"TITLE \"{name}\"", f"LUT_3D_SIZE {size}", "DOMAIN_MIN 0.0 0.0 0.0", "DOMAIN_MAX 1.0 1.0 1.0"]
        for bi in range(size):
            for gi in range(size):
                for ri in range(size):
                    r, g, b = ri / (size - 1), gi / (size - 1), bi / (size - 1)
                    nr, ng, nb = fn(r, g, b)
                    lines.append(f"{nr:.5f} {ng:.5f} {nb:.5f}")
        path.write_text("\n".join(lines), encoding="utf-8")


def synthesize_thriller_bed(duration_sec: float, bpm: int, sr: int = 24000) -> list[float]:
    """Synthesize a dramatic dark cinematic thriller beat bed with sub-bass & kicks."""
    total_samples = int(duration_sec * sr)
    t = np.linspace(0, duration_sec, total_samples, endpoint=False)
    beat_period = 60.0 / bpm
    beats = [round(i * beat_period, 3) for i in range(int(duration_sec / beat_period) + 2)]

    # Dark sub drone (D1 = 36.7 Hz + A1 = 55 Hz)
    drone = 0.18 * np.sin(2 * np.pi * 36.71 * t) + 0.10 * np.sin(2 * np.pi * 55.0 * t)
    # Slow atmospheric tension swell
    swell = 0.05 * np.sin(2 * np.pi * 110.0 * t) * (0.5 + 0.5 * np.sin(2 * np.pi * 0.25 * t))
    audio = drone + swell

    kick_len = int(0.28 * sr)
    kt = np.linspace(0, 0.28, kick_len, endpoint=False)
    kick_freq = 115.0 * np.exp(-kt * 16.0) + 42.0
    kick_wave = 0.55 * np.sin(2 * np.pi * np.cumsum(kick_freq) / sr) * np.exp(-kt * 11.0)

    hat_len = int(0.05 * sr)
    ht = np.linspace(0, 0.05, hat_len, endpoint=False)
    rng = np.random.default_rng(42)
    hat_wave = 0.09 * rng.standard_normal(hat_len) * np.exp(-ht * 65.0)

    for idx, b in enumerate(beats):
        pos = int(b * sr)
        if pos + kick_len < total_samples:
            audio[pos : pos + kick_len] += kick_wave
        half_pos = pos + int(0.5 * beat_period * sr)
        if half_pos + hat_len < total_samples:
            audio[half_pos : half_pos + hat_len] += hat_wave
        if idx % 4 == 0 and pos + hat_len < total_samples:
            audio[pos : pos + hat_len] += hat_wave * 1.4

    audio = np.clip(audio, -0.95, 0.95).astype(np.float32)
    sf.write(str(ROOT / "bgm.wav"), audio, sr)
    return beats


def synthesize_sfx_cue(cue: str, sr: int = 24000) -> np.ndarray:
    c = (cue or "").strip().lower()
    if not c or c in ("none", "silent", "silence"):
        return np.zeros(1, dtype=np.float32)

    rng = np.random.default_rng(abs(hash(c)) % (2**32 - 1))

    if any(k in c for k in ("rain", "thunder", "storm", "lightning")):
        t = np.linspace(0, 1.35, int(1.35 * sr), endpoint=False)
        rain = 0.14 * rng.standard_normal(len(t)) * np.sin(np.pi * t / 1.35)
        thunder_rumble = 0.55 * np.sin(2 * np.pi * (48 * np.exp(-t * 1.6) + 28) * t) * np.exp(-t * 2.1)
        crack = 0.25 * rng.standard_normal(len(t)) * np.exp(-((t - 0.12) ** 2) / 0.0025)
        return np.clip(rain + thunder_rumble + crack, -0.9, 0.9).astype(np.float32)

    if any(k in c for k in ("siren", "alarm", "alert", "police", "emergency")):
        t = np.linspace(0, 0.9, int(0.9 * sr), endpoint=False)
        freq = 640 + 260 * np.sin(2 * np.pi * 2.2 * t)
        env = np.sin(np.pi * t / 0.9) ** 0.6
        return (0.26 * np.sin(2 * np.pi * np.cumsum(freq) / sr) * env).astype(np.float32)

    if any(k in c for k in ("glitch", "static", "buzz", "zap", "electric")):
        t = np.linspace(0, 0.32, int(0.32 * sr), endpoint=False)
        stutter = (np.sin(2 * np.pi * 28 * t) > 0).astype(np.float32)
        return (0.32 * rng.standard_normal(len(t)) * stutter * np.exp(-t * 4.5)).astype(np.float32)

    if any(k in c for k in ("chime", "bell", "ding", "coin", "sparkle", "magic")):
        t = np.linspace(0, 0.75, int(0.75 * sr), endpoint=False)
        wave = (
            0.30 * np.sin(2 * np.pi * 880 * t)
            + 0.18 * np.sin(2 * np.pi * 1318.5 * t)
            + 0.10 * np.sin(2 * np.pi * 1760 * t)
        ) * np.exp(-t * 5.2)
        return wave.astype(np.float32)

    if any(k in c for k in ("crowd", "cheer", "applause", "stadium", "roar")):
        t = np.linspace(0, 1.1, int(1.1 * sr), endpoint=False)
        env = np.sin(np.pi * t / 1.1) ** 1.3
        noise = rng.standard_normal(len(t))
        mod = 0.6 + 0.4 * np.sin(2 * np.pi * 7 * t)
        return (0.24 * noise * env * mod).astype(np.float32)

    if any(k in c for k in ("boom", "impact", "hit", "slam", "bass", "drop", "explosion")):
        t = np.linspace(0, 0.9, int(0.9 * sr), endpoint=False)
        freq = 95 * np.exp(-t * 6) + 34
        return (0.75 * np.sin(2 * np.pi * np.cumsum(freq) / sr) * np.exp(-t * 3.2)).astype(np.float32)

    if any(k in c for k in ("riser", "swell", "tension", "build", "ascend")):
        t = np.linspace(0, 0.85, int(0.85 * sr), endpoint=False)
        freq = np.linspace(90, 620, len(t))
        return (0.28 * np.sin(2 * np.pi * np.cumsum(freq) / sr) * (t / 0.85)).astype(np.float32)

    if any(k in c for k in ("pop", "click", "tap", "bubble", "boing", "ping")):
        t = np.linspace(0, 0.12, int(0.12 * sr), endpoint=False)
        return (0.45 * np.sin(2 * np.pi * (420 * np.exp(-t * 18)) * t) * np.exp(-t * 25)).astype(np.float32)

    if any(k in c for k in ("shutter", "snap", "camera", "flash", "type", "keyboard")):
        t = np.linspace(0, 0.14, int(0.14 * sr), endpoint=False)
        return (0.40 * rng.standard_normal(len(t)) * np.exp(-t * 42)).astype(np.float32)

    if any(k in c for k in ("heartbeat", "pulse", "thump")):
        t = np.linspace(0, 0.5, int(0.5 * sr), endpoint=False)
        p1 = np.exp(-((t - 0.08) ** 2) / 0.0008)
        p2 = 0.7 * np.exp(-((t - 0.24) ** 2) / 0.0008)
        return (0.55 * np.sin(2 * np.pi * 52 * t) * (p1 + p2)).astype(np.float32)

    # Default / unknown custom cue -> smooth subtle cinematic whoosh transition
    t = np.linspace(0, 0.45, int(0.45 * sr), endpoint=False)
    env = np.sin(np.pi * t / 0.45) ** 2
    noise = rng.standard_normal(len(t))
    return (0.30 * noise * env).astype(np.float32)


def _word_phonetic_weight(token: str) -> float:
    """Estimate relative spoken duration weight of a Devanagari/Kannada/Latin word."""
    core = re.sub(r"[^\w\u0900-\u097F\u0C80-\u0CFF]", "", token)
    base = float(max(2, len(core)))
    # Add slight natural pause weight after sentence-ending punctuation
    if re.search(r"[।.?!—]$", token):
        base += 1.4
    elif re.search(r"[,;:]$", token):
        base += 0.6
    return base


def align_script_words_to_audio(
    script_text: str,
    whisper_words: list[dict],
    voice_duration: float,
) -> list[dict]:
    """
    Map the exact ground-truth script words (Hindi Devanagari / Kannada) onto
    faster-whisper's detected spoken-word timing intervals.

    This prevents Whisper's well-known Hindi->Urdu Perso-Arabic script drift
    and proper-noun misspellings while preserving real speech pacing and pauses.
    """
    script_tokens = [tok for tok in re.split(r"\s+", (script_text or "").strip()) if tok]
    if not script_tokens:
        return whisper_words

    # Sanitize whisper word intervals so they are strictly positive and ordered
    clean_intervals: list[tuple[float, float]] = []
    for w in whisper_words:
        s = max(0.0, float(w.get("start", 0.0)))
        e = max(s + 0.05, float(w.get("end", s + 0.05)))
        if clean_intervals and s < clean_intervals[-1][0]:
            s = clean_intervals[-1][0]
            e = max(s + 0.05, e)
        clean_intervals.append((s, e))

    # Fallback if Whisper produced no word intervals at all
    if not clean_intervals:
        safe_dur = max(1.0, float(voice_duration))
        weights = [_word_phonetic_weight(tok) for tok in script_tokens]
        total_w = sum(weights) or 1.0
        cursor = 0.04
        usable = max(0.5, safe_dur - 0.08)
        aligned: list[dict] = []
        for tok, wt in zip(script_tokens, weights):
            dur = max(0.08, usable * (wt / total_w))
            end = min(safe_dur, cursor + dur)
            aligned.append({"word": tok, "start": round(cursor, 3), "end": round(end, 3)})
            cursor = end
        return aligned

    # Exact 1-to-1 match with Whisper's word count: reuse exact word boundaries
    if len(clean_intervals) == len(script_tokens):
        return [
            {
                "word": tok,
                "start": round(s, 3),
                "end": round(max(s + 0.08, e), 3),
            }
            for tok, (s, e) in zip(script_tokens, clean_intervals)
        ]

    # Piecewise-linear mapping across active spoken segments (preserves pauses)
    cum_speech: list[tuple[float, float, float, float]] = []
    acc = 0.0
    for s, e in clean_intervals:
        dur = max(0.05, e - s)
        cum_speech.append((acc, acc + dur, s, e))
        acc += dur
    total_speech = max(acc, 0.05)

    def map_speech_pos(pos: float) -> float:
        clamped = max(0.0, min(total_speech, pos))
        for c0, c1, s, e in cum_speech:
            if clamped <= c1 or c1 == total_speech:
                frac = (clamped - c0) / max(1e-6, c1 - c0)
                return s + frac * (e - s)
        return cum_speech[-1][3]

    weights = [_word_phonetic_weight(tok) for tok in script_tokens]
    total_weight = sum(weights) or 1.0
    w_acc = 0.0
    aligned_words: list[dict] = []
    prev_start = 0.0

    for tok, wt in zip(script_tokens, weights):
        p0 = (w_acc / total_weight) * total_speech
        w_acc += wt
        p1 = (w_acc / total_weight) * total_speech

        start = max(prev_start, map_speech_pos(p0))
        end = max(start + 0.08, map_speech_pos(p1))
        aligned_words.append(
            {
                "word": tok,
                "start": round(start, 3),
                "end": round(end, 3),
            }
        )
        prev_start = start

    return aligned_words


def main() -> None:
    update_status("downloading", 15, "Loading manifest & generating cinema LUTs...")
    generate_cube_luts()
    fetch_asset(MANIFEST_KEY, ROOT / "manifest.json")
    manifest = json.loads((ROOT / "manifest.json").read_text(encoding="utf-8"))
    settings = manifest["settings"]

    # Fetch any staged photos or videos from local studio or R2
    asset_keys = manifest.get("assetKeys", {})
    local_assets = {"imagen": {}, "flow": {}}
    img_exts = {".png", ".jpg", ".jpeg", ".webp", ".gif"}
    vid_exts = {".mp4", ".mov", ".webm", ".m4v"}
    for sc_id, key in asset_keys.get("imagenStills", {}).items():
        if not key:
            continue
        ext = Path(key).suffix.lower()
        dest = ASSETS / f"imagen_{sc_id}{ext if ext in img_exts else '.png'}"
        try:
            fetch_asset(key, dest)
            local_assets["imagen"][sc_id] = str(dest)
        except Exception as exc:
            print(f"[warn] Could not fetch image asset for {sc_id} ({key}): {exc}")
    for sc_id, key in asset_keys.get("flowClips", {}).items():
        if not key:
            continue
        ext = Path(key).suffix.lower()
        dest = ASSETS / f"flow_{sc_id}{ext if ext in vid_exts else '.mp4'}"
        try:
            fetch_asset(key, dest)
            local_assets["flow"][sc_id] = str(dest)
        except Exception as exc:
            print(f"[warn] Could not fetch video asset for {sc_id} ({key}): {exc}")

    # 1. TTS Synthesis (Kokoro Hindi, Kokoro English, OR Open-Source Kannada)
    update_status("tts", 32, f"Synthesizing voice ({settings['voiceProfile']})...")
    script_text = manifest["voice"]["fullScript"]
    speed = float(manifest["voice"].get("speakingSpeed", 1.05))
    voice_path = ROOT / "voice.wav"

    if settings["voiceProfile"] in ("hindi_kokoro", "english_kokoro"):
        from kokoro_onnx import Kokoro

        model_path = ensure_file(
            "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx",
            CACHE / "kokoro-v1.0.onnx",
        )
        voices_path = ensure_file(
            "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin",
            CACHE / "voices-v1.0.bin",
        )
        kokoro = Kokoro(str(model_path), str(voices_path))
        if settings["voiceProfile"] == "english_kokoro":
            eng_voice = str(settings.get("kokoroEnglishVoice") or "am_adam")
            kokoro_lang = "en-gb" if eng_voice.startswith("b") else "en-us"
            samples, sr = kokoro.create(
                script_text,
                voice=eng_voice,
                speed=speed,
                lang=kokoro_lang,
            )
        else:
            samples, sr = kokoro.create(
                script_text,
                voice=settings.get("kokoroHindiVoice", "hm_omega"),
                speed=speed,
                lang="hi",
            )
        sf.write(str(voice_path), samples, sr)
    else:
        import torch

        if settings.get("kannadaEngine") == "indic_parler_tts":
            from parler_tts import ParlerTTSForConditionalGeneration
            from transformers import AutoTokenizer

            model_id = "ai4bharat/indic-parler-tts"
            device = "cuda:0" if torch.cuda.is_available() else "cpu"
            tok = AutoTokenizer.from_pretrained(model_id)
            mdl = ParlerTTSForConditionalGeneration.from_pretrained(model_id).to(device)
            desc = "A dramatic, clear Indian studio narrator speaks in Kannada with crisp cinematic energy."
            prompt_ids = tok(desc, return_tensors="pt").input_ids.to(device)
            text_ids = tok(script_text, return_tensors="pt").input_ids.to(device)
            out = mdl.generate(input_ids=prompt_ids, prompt_input_ids=text_ids)
            sf.write(str(voice_path), out.cpu().numpy().squeeze(), mdl.config.sampling_rate)
        else:
            from transformers import VitsModel, VitsTokenizer

            model_id = "facebook/mms-tts-kan"
            tok = VitsTokenizer.from_pretrained(model_id)
            mdl = VitsModel.from_pretrained(model_id)
            with torch.no_grad():
                wav = mdl(**tok(script_text, return_tensors="pt")).waveform.squeeze().numpy()
            sf.write(str(voice_path), wav, mdl.config.sampling_rate)

    voice_info = sf.info(str(voice_path))
    voice_duration = float(voice_info.duration)

    # 2. Word-level timestamps via faster-whisper + ground-truth script alignment
    update_status("captions", 50, "Aligning word-level cinematic captions...")
    whisper = WhisperModel("base", device="cpu", compute_type="int8")
    vp = settings["voiceProfile"]
    if vp == "kannada_indic":
        lang_code = "kn"
        script_anchor = "ಇದು ಕನ್ನಡ ಲಿಪಿಯ ಸ್ಕ್ರಿಪ್ಟ್ ಆಗಿದೆ. "
    elif vp == "english_kokoro":
        lang_code = "en"
        script_anchor = "This is a cinematic English narration script. "
    else:
        lang_code = "hi"
        script_anchor = "यह हिंदी देवनागरी लिपि में स्क्रिप्ट है। "
    segments, _ = whisper.transcribe(
        str(voice_path),
        word_timestamps=True,
        language=lang_code,
        task="transcribe",
        initial_prompt=(script_anchor + script_text[:240]).strip(),
        condition_on_previous_text=False,
    )
    whisper_words = [
        {"word": w.word.strip(), "start": round(float(w.start), 3), "end": round(float(w.end), 3)}
        for seg in segments
        for w in (seg.words or [])
        if w.word.strip()
    ]
    words = align_script_words_to_audio(script_text, whisper_words, voice_duration)

    # 3. Audio & Beat Grid Sync
    update_status("beat_sync", 64, "Detecting beat grid & snapping scene cuts...")
    audio_cfg = manifest["audio"]
    target_bpm = int(audio_cfg.get("targetBpm", 128))
    total_dur = max(voice_duration + 0.8, 12.0)

    if audio_cfg["mode"] == "custom_r2_mp3" and audio_cfg.get("trackKey"):
        fetch_asset(audio_cfg["trackKey"], ROOT / "bgm.mp3")
        y, b_sr = librosa.load(str(ROOT / "bgm.mp3"), sr=22050, duration=total_dur)
        _, frames = librosa.beat.beat_track(y=y, sr=b_sr)
        beats = [round(float(x), 3) for x in librosa.frames_to_time(frames, sr=b_sr)]
    elif audio_cfg["mode"] == "ig_native_bpm_sync":
        beats = [round(i * (60.0 / target_bpm), 3) for i in range(int(total_dur * 3) + 10)]
    else:
        beats = synthesize_thriller_bed(total_dur, target_bpm)

    if not beats:
        beats = [round(i * (60.0 / target_bpm), 3) for i in range(int(total_dur * 3) + 10)]

    # Snap scenes to beat grid while stretching cleanly to match voiceDuration
    scenes = manifest["scenes"]
    raw_sum = sum(s["targetDurationSec"] for s in scenes) or total_dur
    scale_factor = total_dur / raw_sum
    cursor = 0.0
    sfx_sr = 24000
    sfx_mix = np.zeros(int((total_dur + 1.0) * sfx_sr), dtype=np.float32)

    for idx, sc in enumerate(scenes):
        scaled = sc["targetDurationSec"] * scale_factor
        if idx == len(scenes) - 1:
            end_sec = total_dur
        else:
            raw_end = cursor + scaled
            snapped = min(beats, key=lambda b: abs(b - raw_end))
            end_sec = max(cursor + 1.6, min(total_dur - 1.2, snapped))
        sc["startSec"] = round(cursor, 3)
        sc["endSec"] = round(end_sec, 3)

        cue = sc.get("sfxCue", "whoosh")
        if cue and cue != "none":
            wave = synthesize_sfx_cue(cue, sfx_sr)
            pos = int(cursor * sfx_sr)
            end_pos = min(len(sfx_mix), pos + len(wave))
            sfx_mix[pos:end_pos] += wave[: end_pos - pos]
        cursor = end_sec

    sf.write(str(ROOT / "sfx_mix.wav"), np.clip(sfx_mix, -0.95, 0.95), sfx_sr)

    render_props = {
        "jobId": JOB_ID,
        "durationSec": round(total_dur, 3),
        "fps": int(settings["cinematic"].get("targetFps", 60)),
        "manifest": manifest,
        "words": words,
        "beats": beats,
        "localAssets": local_assets,
    }
    (ROOT / "render_props.json").write_text(
        json.dumps(render_props, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    update_status("rendering", 75, f"Rendering 1080x1920 frames via {settings['videoEngine']}...")


if __name__ == "__main__":
    main()
