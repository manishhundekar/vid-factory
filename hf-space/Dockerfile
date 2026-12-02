FROM python:3.11-slim

RUN apt-get update && apt-get install -y --no-install-recommends \
    ffmpeg libsndfile1 nodejs npm git fonts-noto-core fonts-noto-extra \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY worker/ /app/worker/
COPY hf-space/app.py /app/app.py

RUN pip install --no-cache-dir fastapi uvicorn kokoro-onnx faster-whisper librosa boto3 soundfile numpy transformers torch \
    && pip install --no-cache-dir git+https://github.com/huggingface/parler-tts.git || true

RUN cd /app/worker && npm install && npx playwright install chromium --with-deps

EXPOSE 7860
CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "7860"]
