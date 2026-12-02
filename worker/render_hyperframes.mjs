import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

const ROOT = process.cwd();
const props = JSON.parse(fs.readFileSync(path.join(ROOT, "render_props.json"), "utf-8"));
const { durationSec, fps, manifest, words, beats, localAssets } = props;
const cin = manifest.settings.cinematic;

const projDir = path.join(ROOT, "hf_project");
fs.rmSync(projDir, { recursive: true, force: true });
fs.mkdirSync(path.join(projDir, "assets"), { recursive: true });

// Copy local Imagen/Flow assets into hf_project/assets for clean relative serving
const sceneMediaMap = {};
for (const sc of manifest.scenes) {
  const imgSrc = localAssets?.imagen?.[sc.id];
  const vidSrc = localAssets?.flow?.[sc.id];
  if (vidSrc && fs.existsSync(vidSrc)) {
    const destName = `assets/flow_${sc.id}${path.extname(vidSrc) || ".mp4"}`;
    fs.copyFileSync(vidSrc, path.join(projDir, destName));
    sceneMediaMap[sc.id] = { type: "video", src: destName };
  } else if (imgSrc && fs.existsSync(imgSrc)) {
    const destName = `assets/imagen_${sc.id}${path.extname(imgSrc) || ".png"}`;
    fs.copyFileSync(imgSrc, path.join(projDir, destName));
    sceneMediaMap[sc.id] = { type: "image", src: destName };
  }
}

function escapeHtml(s = "") {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// Build non-overlapping scenes on Track 1
let prevSceneEnd = 0;
const normalizedScenes = manifest.scenes.map((sc, idx) => {
  const start = Math.max(prevSceneEnd, Number((sc.startSec ?? idx * 4).toFixed(3)));
  const rawEnd = Number((sc.endSec ?? start + sc.targetDurationSec).toFixed(3));
  const end = idx === manifest.scenes.length - 1
    ? Math.max(start + 0.5, Number(durationSec))
    : Math.max(start + 0.5, rawEnd);
  prevSceneEnd = end;
  return { ...sc, start, end, dur: Number((end - start).toFixed(3)) };
});

const scenesHtml = normalizedScenes
  .map((sc, idx) => {
    const media = sceneMediaMap[sc.id];
    const bgHtml = media
      ? media.type === "video"
        ? `<video class="bg-media" src="${media.src}" muted playsinline></video>`
        : `<img class="bg-media kenburns-img" data-move="${sc.cameraMove || "dolly_in"}" data-sstart="${sc.start}" data-sdur="${sc.dur}" src="${media.src}" />`
      : `<div class="bg-procedural bg-variant-${idx % 3}"></div>`;

    const chartHtml =
      sc.visualType === "stat_chart" && Array.isArray(sc.chartData)
        ? `<div class="chart-box">${sc.chartData
            .map((d) => {
              const w = Math.max(12, Math.min(100, Number(d.value) || 50));
              return `<div class="bar-row"><span>${escapeHtml(d.label)}</span><div class="bar-track"><div class="bar-fill" style="width:${w}%"></div></div><b>${escapeHtml(d.value)}</b></div>`;
            })
            .join("")}</div>`
        : "";

    return `
    <section id="sc_${idx}" class="clip scene" data-start="${sc.start}" data-duration="${sc.dur}" data-end="${sc.end}" data-track-index="1">
      ${bgHtml}
      <div class="cinema-scrim"></div>
      <div class="hud-top">
        <span class="badge-live">&#9679; INDIA PULSE</span>
        <span class="scene-idx">0${idx + 1}</span>
      </div>
      <div class="card-stage">
        <div class="accent-bar"></div>
        <h1 class="headline">${escapeHtml(sc.headline)}</h1>
        ${sc.subtext ? `<p class="subtext">${escapeHtml(sc.subtext)}</p>` : ""}
        ${chartHtml}
      </div>
    </section>`;
  })
  .join("\n");

// Build strictly non-overlapping 3-word karaoke chunks on Track 2
const rawChunks = [];
for (let i = 0; i < words.length; i += 3) {
  const chunk = words.slice(i, i + 3);
  if (chunk.length === 0) continue;
  rawChunks.push({
    start: Number(chunk[0].start),
    end: Number(chunk[chunk.length - 1].end),
    words: chunk,
  });
}

const wordChunks = [];
let prevCapEnd = 0;
for (let i = 0; i < rawChunks.length; i++) {
  const c = rawChunks[i];
  const nextStart = i + 1 < rawChunks.length ? rawChunks[i + 1].start : Number(durationSec);
  const start = Number(Math.max(prevCapEnd + 0.005, c.start).toFixed(3));
  const maxEnd = nextStart > start + 0.08 ? nextStart - 0.005 : start + 0.08;
  const end = Number(Math.min(Math.max(start + 0.08, c.end + 0.06), maxEnd).toFixed(3));
  const duration = Number(Math.max(0.08, end - start).toFixed(3));
  prevCapEnd = end;
  wordChunks.push({ start, end, duration, words: c.words });
}

const captionsHtml = wordChunks
  .map(
    (c) => `
    <div class="clip caption-burst" data-start="${c.start}" data-end="${c.end}" data-duration="${c.duration}" data-track-index="2">
      ${c.words.map((w) => `<span class="cap-word" data-wstart="${w.start}" data-wend="${w.end}">${escapeHtml(w.word)}</span>`).join(" ")}
    </div>`
  )
  .join("\n");

const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <link rel="icon" href="data:," />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@700;900&family=Noto+Sans+Devanagari:wght@700;900&family=Noto+Sans+Kannada:wght@700;900&display=swap" rel="stylesheet" />
  <script src="https://cdn.jsdelivr.net/npm/gsap@3.12.5/dist/gsap.min.js"></script>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body, #root {
      width: 1080px; height: 1920px; overflow: hidden;
      background: #04060c; color: #f8fafc;
      font-family: 'Inter', 'Noto Sans Devanagari', 'Noto Sans Kannada', sans-serif;
    }
    #root { position: relative; }
    .scene {
      position: absolute; inset: 0; width: 1080px; height: 1920px;
      display: flex; flex-direction: column; justify-content: center; align-items: center;
      overflow: hidden;
    }
    .bg-media {
      position: absolute; inset: -40px; width: 1160px; height: 2000px;
      object-fit: cover; filter: contrast(1.1) saturate(1.08);
    }
    .bg-procedural {
      position: absolute; inset: 0;
      background: radial-gradient(circle at 20% 25%, rgba(99,102,241,0.42), transparent 55%),
                  radial-gradient(circle at 80% 75%, rgba(245,158,11,0.32), transparent 52%),
                  linear-gradient(170deg, #060913 0%, #0f172a 100%);
    }
    .bg-variant-1 {
      background: radial-gradient(circle at 75% 20%, rgba(239,68,68,0.36), transparent 52%),
                  radial-gradient(circle at 20% 80%, rgba(34,211,238,0.28), transparent 50%),
                  linear-gradient(175deg, #07060d 0%, #111827 100%);
    }
    .bg-variant-2 {
      background: radial-gradient(circle at 50% 30%, rgba(16,185,129,0.32), transparent 55%),
                  linear-gradient(180deg, #050811 0%, #0b1324 100%);
    }
    .cinema-scrim {
      position: absolute; inset: 0;
      background: linear-gradient(180deg, rgba(4,6,12,0.72) 0%, rgba(4,6,12,0.28) 45%, rgba(4,6,12,0.88) 100%);
    }
    .letterbox-top, .letterbox-bot {
      position: absolute; left: 0; right: 0; height: 72px; background: #000; z-index: 40;
    }
    .letterbox-top { top: 0; } .letterbox-bot { bottom: 0; }
    .hud-top {
      position: absolute; top: 135px; left: 72px; right: 72px; z-index: 15;
      display: flex; justify-content: space-between; align-items: center;
    }
    .badge-live {
      background: rgba(239,68,68,0.22); border: 2px solid rgba(248,113,113,0.7);
      color: #fecaca; padding: 10px 22px; border-radius: 999px;
      font-size: 26px; font-weight: 900; letter-spacing: 0.08em;
    }
    .scene-idx { font-size: 32px; font-weight: 900; color: rgba(251,191,36,0.85); }
    .card-stage {
      position: relative; z-index: 12; width: 920px; padding: 48px;
      border-radius: 36px; background: rgba(9, 13, 24, 0.72);
      border: 2px solid rgba(255,255,255,0.14);
      box-shadow: 0 32px 90px rgba(0,0,0,0.65);
      margin-bottom: 160px;
    }
    .accent-bar {
      width: 110px; height: 10px; border-radius: 999px;
      background: linear-gradient(90deg, #f59e0b, #6366f1); margin-bottom: 24px;
    }
    .headline {
      font-size: 68px; line-height: 1.18; font-weight: 900;
      letter-spacing: -0.02em; text-shadow: 0 8px 28px rgba(0,0,0,0.8);
    }
    .subtext {
      margin-top: 22px; font-size: 36px; line-height: 1.4; color: #cbd5e1; font-weight: 700;
    }
    .chart-box { margin-top: 32px; display: flex; flex-direction: column; gap: 18px; }
    .bar-row { display: grid; grid-template-columns: 220px 1fr 110px; align-items: center; gap: 16px; font-size: 28px; font-weight: 700; }
    .bar-track { height: 26px; background: rgba(255,255,255,0.1); border-radius: 999px; overflow: hidden; }
    .bar-fill { height: 100%; background: linear-gradient(90deg, #6366f1, #fbbf24); border-radius: 999px; }
    .caption-burst {
      position: absolute; left: 70px; right: 70px; bottom: 320px; z-index: 30;
      text-align: center; font-size: 56px; font-weight: 900; line-height: 1.3;
      text-shadow: 0 6px 24px rgba(0,0,0,0.95), 0 0 4px #000;
    }
    .cap-word {
      display: inline-block; padding: 4px 12px; border-radius: 14px;
      background: rgba(10, 14, 26, 0.78); color: #ffffff;
    }
  </style>
</head>
<body>
  <div id="root" data-composition-id="reel-comp" data-start="0" data-duration="${durationSec}" data-width="1080" data-height="1920" data-fps="${fps}">
    <div class="letterbox-top"></div>
    <div class="letterbox-bot"></div>
    ${scenesHtml}
    ${captionsHtml}
  </div>
  <script>
    const beats = ${JSON.stringify(beats)};
    const shakeAmt = ${Number(cin.beatShakeIntensity || 70) / 100};
    const totalDur = ${Number(durationSec)};

    function applyFrameAt(t) {
      document.querySelectorAll('.kenburns-img').forEach(img => {
        const s = Number(img.dataset.sstart), d = Math.max(0.5, Number(img.dataset.sdur));
        const p = Math.max(0, Math.min(1, (t - s) / d));
        const sc = 1.02 + p * 0.13;
        img.style.transform = 'scale(' + sc.toFixed(4) + ')';
      });

      const nearest = beats.reduce((a, b) => Math.abs(b - t) < Math.abs(a - t) ? b : a, 999);
      const dist = Math.abs(nearest - t);
      const beatScale = dist < 0.08 ? 1 + (0.03 * shakeAmt * (1 - dist / 0.08)) : 1;
      document.querySelectorAll('.card-stage').forEach(el => {
        el.style.transform = 'scale(' + beatScale.toFixed(4) + ')';
      });

      document.querySelectorAll('.cap-word').forEach(el => {
        const ws = Number(el.dataset.wstart), we = Number(el.dataset.wend);
        if (t >= ws && t <= we) {
          el.style.background = '#f59e0b';
          el.style.color = '#05070e';
          el.style.transform = 'scale(1.08)';
        } else {
          el.style.background = 'rgba(10,14,26,0.78)';
          el.style.color = '#ffffff';
          el.style.transform = 'scale(1)';
        }
      });
    }

    // Register a real paused GSAP timeline as required by HyperFrames getTimeline('reel-comp').duration()
    window.__timelines = window.__timelines || {};
    const driver = { t: 0 };
    const tl = gsap.timeline({ paused: true });
    tl.to(driver, {
      t: totalDur,
      duration: totalDur,
      ease: 'none',
      onUpdate: () => applyFrameAt(driver.t),
    }, 0);

    document.querySelectorAll('.scene').forEach((sc) => {
      const s = Number(sc.dataset.start);
      const card = sc.querySelector('.card-stage');
      if (card) {
        tl.fromTo(card, { y: 42, opacity: 0.15 }, { y: 0, opacity: 1, duration: 0.35, ease: 'power3.out' }, s);
      }
    });

    window.__timelines['reel-comp'] = tl;
    applyFrameAt(0);
  </script>
</body>
</html>`;

fs.writeFileSync(path.join(projDir, "index.html"), html, "utf-8");
console.log("Rendering via HyperFrames CLI (PRODUCER_FORCE_SCREENSHOT=true)...");
execSync(
  `npx hyperframes render hf_project --output raw_render.mp4 --fps ${fps} --quality high`,
  {
    cwd: ROOT,
    stdio: "inherit",
    env: { ...process.env, PRODUCER_FORCE_SCREENSHOT: "true" },
  }
);
