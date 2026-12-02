import React from "react";
import {
  AbsoluteFill,
  Img,
  OffthreadVideo,
  Sequence,
  interpolate,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";

export interface ReelCompProps {
  durationSec: number;
  fps: number;
  beats: number[];
  words: Array<{ word: string; start: number; end: number }>;
  localAssets?: {
    imagen?: Record<string, string>;
    flow?: Record<string, string>;
  };
  manifest: {
    scenes: Array<{
      id: string;
      startSec?: number;
      endSec?: number;
      targetDurationSec: number;
      visualType: string;
      headline: string;
      subtext?: string;
      chartData?: Array<{ label: string; value: number }>;
      cameraMove?: string;
    }>;
    settings: {
      cinematic: {
        beatShakeIntensity: number;
        captionStyle: string;
      };
    };
  };
}

export const ReelComposition: React.FC<ReelCompProps> = ({
  beats = [],
  words = [],
  manifest,
  localAssets = {},
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const currentSec = frame / fps;

  const shakeIntensity = (manifest.settings?.cinematic?.beatShakeIntensity ?? 70) / 100;
  const nearestBeatDist = beats.reduce(
    (min, b) => Math.min(min, Math.abs(b - currentSec)),
    999
  );
  const beatScale =
    nearestBeatDist < 0.08
      ? interpolate(nearestBeatDist, [0, 0.08], [1 + 0.032 * shakeIntensity, 1])
      : 1;

  const activeWordIndex = words.findIndex(
    (w) => currentSec >= w.start && currentSec <= w.end + 0.08
  );
  const chunkStart = activeWordIndex >= 0 ? Math.floor(activeWordIndex / 3) * 3 : -1;
  const visibleWords =
    chunkStart >= 0 ? words.slice(chunkStart, chunkStart + 3) : [];

  return (
    <AbsoluteFill
      style={{
        backgroundColor: "#04060c",
        color: "#f8fafc",
        fontFamily: "Inter, 'Noto Sans Devanagari', 'Noto Sans Kannada', sans-serif",
      }}
    >
      {/* Cinema Letterbox */}
      <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: 72, background: "#000", zIndex: 40 }} />
      <div style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: 72, background: "#000", zIndex: 40 }} />

      {manifest.scenes.map((sc, idx) => {
        const startSec = sc.startSec ?? idx * 4;
        const endSec = sc.endSec ?? startSec + sc.targetDurationSec;
        const from = Math.round(startSec * fps);
        const durationInFrames = Math.max(15, Math.round((endSec - startSec) * fps));
        const imgPath = localAssets.imagen?.[sc.id];
        const vidPath = localAssets.flow?.[sc.id];

        return (
          <Sequence key={sc.id} from={from} durationInFrames={durationInFrames}>
            <SceneView
              scene={sc}
              index={idx}
              beatScale={beatScale}
              imgPath={imgPath}
              vidPath={vidPath}
            />
          </Sequence>
        );
      })}

      {/* Safe-Zone Karaoke Captions */}
      {visibleWords.length > 0 && (
        <div
          style={{
            position: "absolute",
            left: 70,
            right: 70,
            bottom: 320,
            zIndex: 30,
            textAlign: "center",
            fontSize: 54,
            fontWeight: 900,
            lineHeight: 1.35,
          }}
        >
          {visibleWords.map((w, i) => {
            const active = currentSec >= w.start && currentSec <= w.end + 0.08;
            return (
              <span
                key={`${w.start}-${i}`}
                style={{
                  display: "inline-block",
                  margin: "0 6px",
                  padding: "4px 14px",
                  borderRadius: 14,
                  background: active ? "#f59e0b" : "rgba(10,14,26,0.8)",
                  color: active ? "#05070e" : "#ffffff",
                  transform: active ? "scale(1.08)" : "scale(1)",
                }}
              >
                {w.word}
              </span>
            );
          })}
        </div>
      )}
    </AbsoluteFill>
  );
};

const SceneView: React.FC<{
  scene: ReelCompProps["manifest"]["scenes"][number];
  index: number;
  beatScale: number;
  imgPath?: string;
  vidPath?: string;
}> = ({ scene, index, beatScale, imgPath, vidPath }) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const kenBurns = interpolate(frame, [0, durationInFrames], [1.03, 1.15]);

  return (
    <AbsoluteFill style={{ justifyContent: "center", alignItems: "center" }}>
      {vidPath ? (
        <OffthreadVideo
          src={vidPath}
          muted
          style={{ position: "absolute", width: "100%", height: "100%", objectFit: "cover" }}
        />
      ) : imgPath ? (
        <Img
          src={imgPath}
          style={{
            position: "absolute",
            width: "100%",
            height: "100%",
            objectFit: "cover",
            transform: `scale(${kenBurns})`,
          }}
        />
      ) : (
        <AbsoluteFill
          style={{
            background:
              index % 2 === 0
                ? "radial-gradient(circle at 20% 25%, rgba(99,102,241,0.42), transparent 55%), linear-gradient(170deg, #060913, #0f172a)"
                : "radial-gradient(circle at 75% 25%, rgba(239,68,68,0.36), transparent 55%), linear-gradient(175deg, #07060d, #111827)",
          }}
        />
      )}

      <AbsoluteFill
        style={{
          background:
            "linear-gradient(180deg, rgba(4,6,12,0.72) 0%, rgba(4,6,12,0.28) 45%, rgba(4,6,12,0.88) 100%)",
        }}
      />

      <div
        style={{
          position: "relative",
          zIndex: 12,
          width: 920,
          padding: 48,
          borderRadius: 36,
          background: "rgba(9,13,24,0.74)",
          border: "2px solid rgba(255,255,255,0.14)",
          boxShadow: "0 32px 90px rgba(0,0,0,0.65)",
          marginBottom: 160,
          transform: `scale(${beatScale})`,
        }}
      >
        <div
          style={{
            width: 110,
            height: 10,
            borderRadius: 999,
            background: "linear-gradient(90deg, #f59e0b, #6366f1)",
            marginBottom: 24,
          }}
        />
        <h1 style={{ fontSize: 66, lineHeight: 1.18, fontWeight: 900, margin: 0 }}>
          {scene.headline}
        </h1>
        {scene.subtext && (
          <p style={{ marginTop: 20, fontSize: 34, lineHeight: 1.4, color: "#cbd5e1", fontWeight: 700 }}>
            {scene.subtext}
          </p>
        )}
        {scene.visualType === "stat_chart" && Array.isArray(scene.chartData) && (
          <div style={{ marginTop: 28, display: "flex", flexDirection: "column", gap: 16 }}>
            {scene.chartData.map((d, i) => (
              <div
                key={i}
                style={{
                  display: "grid",
                  gridTemplateColumns: "220px 1fr 110px",
                  alignItems: "center",
                  gap: 14,
                  fontSize: 28,
                  fontWeight: 700,
                }}
              >
                <span>{d.label}</span>
                <div style={{ height: 24, borderRadius: 999, background: "rgba(255,255,255,0.1)", overflow: "hidden" }}>
                  <div
                    style={{
                      height: "100%",
                      width: `${Math.max(12, Math.min(100, d.value))}%`,
                      background: "linear-gradient(90deg, #6366f1, #fbbf24)",
                    }}
                  />
                </div>
                <b>{d.value}</b>
              </div>
            ))}
          </div>
        )}
      </div>
    </AbsoluteFill>
  );
};
