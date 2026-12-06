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
    productionMode?: "cinematic_world" | "real_news" | "character_film";
    scenes: Array<{
      id: string;
      startSec?: number;
      endSec?: number;
      targetDurationSec: number;
      visualType: string;
      mediaKind?: "photo" | "video";
      sceneRole?: string;
      overlayMode?: "clean_cinema" | "lower_third" | "card";
      headline: string;
      subtext?: string;
      spokenLine?: string;
      speakerName?: string;
      mediaSourceCredit?: string;
      useClipAudio?: boolean;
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

function computeCameraTransform(
  move: string | undefined,
  p: number,
  sec: number,
  isVideo: boolean
): string {
  const m = (move || "dolly_in").toLowerCase();
  const k = isVideo ? 0.35 : 1.0;

  if (m === "static_lock") return "scale(1.01)";
  if (m === "dolly_out") {
    const sc = 1.02 + (1 - p) * 0.13 * k;
    return `scale(${sc.toFixed(4)})`;
  }
  if (m === "pan_left") {
    const sc = 1.06 + 0.06 * k;
    const tx = (36 - p * 72) * k;
    return `translate3d(${tx.toFixed(1)}px, 0, 0) scale(${sc.toFixed(4)})`;
  }
  if (m === "pan_right") {
    const sc = 1.06 + 0.06 * k;
    const tx = (-36 + p * 72) * k;
    return `translate3d(${tx.toFixed(1)}px, 0, 0) scale(${sc.toFixed(4)})`;
  }
  if (m === "handheld_push") {
    const sc = 1.03 + p * 0.1 * k;
    const dx = Math.sin(sec * 2.1) * 9 * k;
    const dy = Math.cos(sec * 1.5) * 6 * k;
    return `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(${sc.toFixed(4)})`;
  }
  if (m === "whip_zoom") {
    const sc =
      p < 0.18
        ? 1.02 + 0.2 * (1 - p / 0.18) * k
        : 1.02 + (p - 0.18) * 0.09 * k;
    return `scale(${sc.toFixed(4)})`;
  }
  const sc = 1.02 + p * 0.13 * k;
  return `scale(${sc.toFixed(4)})`;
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

  const captionStyle =
    manifest.settings?.cinematic?.captionStyle || "cinematic_subtitle";
  const productionMode = manifest.productionMode || "cinematic_world";
  const shakeIntensity =
    (manifest.settings?.cinematic?.beatShakeIntensity ?? 70) / 100;
  const nearestBeatDist = beats.reduce(
    (min, b) => Math.min(min, Math.abs(b - currentSec)),
    999
  );
  const beatScale =
    nearestBeatDist < 0.08
      ? interpolate(nearestBeatDist, [0, 0.08], [1 + 0.025 * shakeIntensity, 1])
      : 1;

  const chunkSize = captionStyle === "cinematic_subtitle" ? 5 : 3;
  const activeWordIndex = words.findIndex(
    (w) => currentSec >= w.start && currentSec <= w.end + 0.08
  );
  const chunkStart =
    activeWordIndex >= 0
      ? Math.floor(activeWordIndex / chunkSize) * chunkSize
      : -1;
  const visibleWords =
    chunkStart >= 0 ? words.slice(chunkStart, chunkStart + chunkSize) : [];

  return (
    <AbsoluteFill
      style={{
        backgroundColor: "#04060c",
        color: "#f8fafc",
        fontFamily:
          "Inter, 'Noto Sans Devanagari', 'Noto Sans Kannada', sans-serif",
      }}
    >
      {/* Cinema Letterbox */}
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          height: 68,
          background: "#000",
          zIndex: 40,
        }}
      />
      <div
        style={{
          position: "absolute",
          bottom: 0,
          left: 0,
          right: 0,
          height: 68,
          background: "#000",
          zIndex: 40,
        }}
      />

      {manifest.scenes.map((sc, idx) => {
        const startSec = sc.startSec ?? idx * 4;
        const endSec = sc.endSec ?? startSec + sc.targetDurationSec;
        const from = Math.round(startSec * fps);
        const durationInFrames = Math.max(
          15,
          Math.round((endSec - startSec) * fps)
        );
        const imgPath = localAssets.imagen?.[sc.id];
        const vidPath = localAssets.flow?.[sc.id];

        return (
          <Sequence key={sc.id} from={from} durationInFrames={durationInFrames}>
            <SceneView
              scene={sc}
              index={idx}
              totalScenes={manifest.scenes.length}
              productionMode={productionMode}
              beatScale={beatScale}
              imgPath={imgPath}
              vidPath={vidPath}
            />
          </Sequence>
        );
      })}

      {/* Safe-Zone Subtitles (Cinematic Subtitle OR Karaoke Pop) */}
      {visibleWords.length > 0 && (
        <div
          style={{
            position: "absolute",
            left: 74,
            right: 74,
            bottom: 255,
            zIndex: 30,
            textAlign: "center",
            fontSize: captionStyle === "cinematic_subtitle" ? 46 : 54,
            fontWeight: captionStyle === "cinematic_subtitle" ? 700 : 900,
            lineHeight: 1.38,
            textShadow:
              "0 4px 16px rgba(0,0,0,0.98), 0 1px 4px rgba(0,0,0,0.98)",
          }}
        >
          {visibleWords.map((w, i) => {
            const active = currentSec >= w.start && currentSec <= w.end + 0.08;
            if (captionStyle === "cinematic_subtitle") {
              return (
                <span
                  key={`${w.start}-${i}`}
                  style={{
                    display: "inline-block",
                    margin: "0 5px",
                    color: active ? "#fbbf24" : "rgba(255,255,255,0.92)",
                    transform: active ? "scale(1.04)" : "scale(1)",
                  }}
                >
                  {w.word}
                </span>
              );
            }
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
  totalScenes: number;
  productionMode: "cinematic_world" | "real_news" | "character_film";
  beatScale: number;
  imgPath?: string;
  vidPath?: string;
}> = ({
  scene,
  index,
  totalScenes,
  productionMode,
  beatScale,
  imgPath,
  vidPath,
}) => {
  const frame = useCurrentFrame();
  const { durationInFrames, fps } = useVideoConfig();
  const progress = Math.max(0, Math.min(1, frame / Math.max(1, durationInFrames)));
  const sec = frame / Math.max(1, fps);

  // Smooth 0.35s cinematic cross-dissolve on shot entry
  const fadeFrames = Math.max(4, Math.round(0.35 * fps));
  const sceneOpacity =
    index > 0
      ? interpolate(frame, [0, fadeFrames], [0.15, 1], {
          extrapolateRight: "clamp",
        })
      : 1;

  const preferPhoto = scene.mediaKind === "photo";
  const showPhoto = preferPhoto ? Boolean(imgPath) : !vidPath && Boolean(imgPath);
  const showVideo = preferPhoto ? !imgPath && Boolean(vidPath) : Boolean(vidPath);
  const hasMedia = showPhoto || showVideo;

  let overlayMode = scene.overlayMode;
  if (!overlayMode) {
    if (
      !hasMedia ||
      scene.visualType === "stat_chart" ||
      scene.visualType === "hook_card" ||
      scene.visualType === "news_cutout"
    ) {
      overlayMode = "card";
    } else if (productionMode === "real_news") {
      overlayMode = "lower_third";
    } else {
      overlayMode = "clean_cinema";
    }
  }
  if (!hasMedia) overlayMode = "card";

  const camTransform = computeCameraTransform(
    scene.cameraMove,
    progress,
    sec,
    showVideo
  );

  return (
    <AbsoluteFill
      style={{
        justifyContent: "center",
        alignItems: "center",
        opacity: sceneOpacity,
      }}
    >
      {showVideo && vidPath ? (
        <OffthreadVideo
          src={vidPath}
          muted={!scene.useClipAudio}
          style={{
            position: "absolute",
            width: "100%",
            height: "100%",
            objectFit: "cover",
            transform: camTransform,
          }}
        />
      ) : showPhoto && imgPath ? (
        <Img
          src={imgPath}
          style={{
            position: "absolute",
            width: "100%",
            height: "100%",
            objectFit: "cover",
            transform: camTransform,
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
            overlayMode === "card"
              ? "linear-gradient(180deg, rgba(4,6,12,0.72) 0%, rgba(4,6,12,0.28) 45%, rgba(4,6,12,0.88) 100%)"
              : overlayMode === "clean_cinema"
              ? "radial-gradient(circle at 50% 44%, transparent 56%, rgba(0,0,0,0.46) 100%), linear-gradient(180deg, rgba(0,0,0,0.28) 0%, transparent 16%, transparent 72%, rgba(0,0,0,0.72) 100%)"
              : "linear-gradient(180deg, rgba(4,6,12,0.52) 0%, rgba(4,6,12,0.02) 22%, rgba(4,6,12,0.04) 58%, rgba(4,6,12,0.84) 100%)",
        }}
      />

      {/* Top Safe-Zone Counter (hidden in Clean Cinema) & Source Credit */}
      {(overlayMode !== "clean_cinema" || scene.mediaSourceCredit) && (
        <div
          style={{
            position: "absolute",
            top: 118,
            left: 64,
            right: 64,
            zIndex: 18,
            display: "flex",
            justifyContent:
              overlayMode === "clean_cinema" ? "flex-end" : "space-between",
            alignItems: "center",
            gap: 20,
          }}
        >
          {overlayMode !== "clean_cinema" && (
            <div
              style={{
                fontSize: 24,
                fontWeight: 900,
                letterSpacing: "0.08em",
                color: "rgba(251,191,36,0.92)",
                background: "rgba(6, 9, 16, 0.56)",
                border: "1px solid rgba(255,255,255,0.12)",
                padding: "8px 18px",
                borderRadius: 10,
              }}
            >
              {String(index + 1).padStart(2, "0")} /{" "}
              {String(totalScenes).padStart(2, "0")}
            </div>
          )}
          {scene.mediaSourceCredit && (
            <div
              style={{
                maxWidth: 680,
                fontSize: 22,
                fontWeight: 700,
                color: "#f1f5f9",
                background: "rgba(6, 9, 16, 0.68)",
                border: "1px solid rgba(255,255,255,0.15)",
                padding: "7px 16px",
                borderRadius: 8,
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {scene.mediaSourceCredit}
            </div>
          )}
        </div>
      )}

      {overlayMode === "card" ? (
        <div
          style={{
            position: "relative",
            zIndex: 12,
            width: 920,
            padding: 48,
            borderRadius: 28,
            background: "rgba(9,13,24,0.76)",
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
          {scene.speakerName && (
            <div
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 10,
                marginBottom: 12,
                fontSize: 24,
                fontWeight: 900,
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                color: "#fbbf24",
              }}
            >
              <span
                style={{
                  width: 12,
                  height: 12,
                  borderRadius: 999,
                  background: "#ef4444",
                  display: "inline-block",
                }}
              />
              {scene.speakerName}
            </div>
          )}
          <h1
            style={{
              fontSize: 66,
              lineHeight: 1.18,
              fontWeight: 900,
              margin: 0,
            }}
          >
            {scene.headline}
          </h1>
          {scene.subtext && (
            <p
              style={{
                marginTop: 20,
                fontSize: 34,
                lineHeight: 1.4,
                color: "#cbd5e1",
                fontWeight: 700,
              }}
            >
              {scene.subtext}
            </p>
          )}
          {scene.visualType === "stat_chart" &&
            Array.isArray(scene.chartData) && (
              <div
                style={{
                  marginTop: 28,
                  display: "flex",
                  flexDirection: "column",
                  gap: 16,
                }}
              >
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
                    <div
                      style={{
                        height: 24,
                        borderRadius: 999,
                        background: "rgba(255,255,255,0.1)",
                        overflow: "hidden",
                      }}
                    >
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
      ) : overlayMode === "lower_third" ? (
        <div
          style={{
            position: "absolute",
            left: 64,
            right: 64,
            bottom: 480,
            zIndex: 16,
            padding: "24px 30px",
            borderLeft: "8px solid #f59e0b",
            borderRadius: "0 18px 18px 0",
            background:
              "linear-gradient(90deg, rgba(6, 9, 18, 0.86) 0%, rgba(6, 9, 18, 0.56) 100%)",
            boxShadow: "0 18px 50px rgba(0,0,0,0.45)",
          }}
        >
          {scene.speakerName && (
            <div
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 10,
                marginBottom: 10,
                fontSize: 24,
                fontWeight: 900,
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                color: "#fbbf24",
              }}
            >
              <span
                style={{
                  width: 12,
                  height: 12,
                  borderRadius: 999,
                  background: "#ef4444",
                  display: "inline-block",
                }}
              />
              {scene.speakerName}
            </div>
          )}
          <h2
            style={{
              fontSize: 46,
              lineHeight: 1.18,
              fontWeight: 900,
              margin: 0,
              color: "#ffffff",
            }}
          >
            {scene.headline}
          </h2>
          {(scene.spokenLine || scene.subtext) && (
            <p
              style={{
                marginTop: 10,
                fontSize: 28,
                lineHeight: 1.32,
                color: "#e2e8f0",
                fontWeight: 700,
                marginBottom: 0,
              }}
            >
              {scene.spokenLine ? `"${scene.spokenLine}"` : scene.subtext}
            </p>
          )}
        </div>
      ) : null}
    </AbsoluteFill>
  );
};
