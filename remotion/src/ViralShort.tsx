import React from "react";
import {
  AbsoluteFill,
  Audio,
  Img,
  OffthreadVideo,
  Sequence,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";

export interface CaptionChunk {
  startFrame: number;
  endFrame: number;
  text: string;
}

export interface SceneItem {
  durationInFrames: number;
  role: string;
  badgeText: string;
  overlayText: string;
  mediaSrc: string;
  isVideo: boolean;
  captionChunks: CaptionChunk[];
}

export interface ViralShortProps {
  handle: string;
  audioSrc: string;
  scenes: SceneItem[];
}

const ROLE_ACCENTS: Record<string, string> = {
  hook: "#F59E0B",
  build: "#6366F1",
  reveal: "#10B981",
  cta: "#3B82F6",
};

const resolveSrc = (src: string) => {
  if (!src) return "";
  if (src.startsWith("http://") || src.startsWith("https://")) return src;
  return staticFile(src);
};

const SceneView: React.FC<{ scene: SceneItem; handle: string; sceneIndex: number; progressStart: number; progressEnd: number }> = ({
  scene,
  handle,
  sceneIndex,
  progressStart,
  progressEnd,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const accent = ROLE_ACCENTS[scene.role] || "#F59E0B";

  // Spring entrance for badge & headline
  const enter = spring({
    frame,
    fps,
    config: { damping: 14, stiffness: 160, mass: 0.7 },
  });
  const headerY = interpolate(enter, [0, 1], [-28, 0]);
  const headerOpacity = interpolate(enter, [0, 1], [0, 1]);

  // Alternating cinematic Ken Burns motion so consecutive cuts always feel alive
  const dur = Math.max(1, scene.durationInFrames);
  const mode = sceneIndex % 4;
  const maxZoom = scene.role === "hook" || scene.role === "reveal" ? 1.15 : 1.10;
  const zoom =
    mode === 1
      ? interpolate(frame, [0, dur], [maxZoom, 1.02], { extrapolateRight: "clamp" })
      : interpolate(frame, [0, dur], [1.02, maxZoom], { extrapolateRight: "clamp" });
  const panX =
    mode === 2
      ? interpolate(frame, [0, dur], [-26, 26], { extrapolateRight: "clamp" })
      : mode === 3
        ? interpolate(frame, [0, dur], [26, -26], { extrapolateRight: "clamp" })
        : 0;
  const panY =
    mode === 0
      ? interpolate(frame, [0, dur], [14, -14], { extrapolateRight: "clamp" })
      : 0;

  // Quick flash & impact camera shake on hook / reveal cuts for anime impact
  const isActionCut = scene.role === "reveal" || scene.role === "hook";
  const shakeDecay = scene.role === "reveal" && frame < 12 ? (12 - frame) / 12 : 0;
  const shakeX = shakeDecay > 0 ? Math.sin(frame * 2.9) * 14 * shakeDecay : 0;
  const shakeY = shakeDecay > 0 ? Math.cos(frame * 3.7) * 9 * shakeDecay : 0;
  const flashOpacity =
    isActionCut && frame < 7
      ? interpolate(frame, [0, 7], [scene.role === "reveal" ? 0.38 : 0.22, 0], { extrapolateRight: "clamp" })
      : 0;
  const speedlineOpacity =
    isActionCut && frame < 32
      ? interpolate(frame, [0, 8, 32], [0.42, 0.32, 0], { extrapolateRight: "clamp" })
      : 0;
  const emberCount = isActionCut ? 22 : 14;
  const rimPulse = scene.role === "reveal" ? 0.14 + Math.sin(frame * 0.25) * 0.08 : 0;

  const progress = interpolate(frame, [0, dur], [progressStart, progressEnd], {
    extrapolateRight: "clamp",
  });

  const activeChunk = scene.captionChunks.find(
    (c) => frame >= c.startFrame && frame < c.endFrame
  );
  const words = activeChunk ? activeChunk.text.split(/\s+/).filter(Boolean) : [];
  const chunkLen = activeChunk ? Math.max(1, activeChunk.endFrame - activeChunk.startFrame) : 1;
  const activeWordIdx = activeChunk
    ? Math.min(
        words.length - 1,
        Math.floor(((frame - activeChunk.startFrame) / chunkLen) * words.length)
      )
    : -1;

  const mediaUrl = resolveSrc(scene.mediaSrc);

  return (
    <AbsoluteFill style={{ backgroundColor: "#080A12", overflow: "hidden" }}>
      {/* Background media with alternating Ken Burns motion + reveal camera shake */}
      <AbsoluteFill
        style={{
          transform: `translate(${panX + shakeX}px, ${panY + shakeY}px) scale(${zoom + shakeDecay * 0.03})`,
        }}
      >
        {mediaUrl ? (
          scene.isVideo ? (
            <OffthreadVideo
              src={mediaUrl}
              muted
              style={{ width: "100%", height: "100%", objectFit: "cover" }}
            />
          ) : (
            <Img
              src={mediaUrl}
              style={{
                width: "100%",
                height: "100%",
                objectFit: "cover",
                filter: "contrast(1.1) saturate(1.2)",
              }}
            />
          )
        ) : null}
      </AbsoluteFill>

      {/* Atmospheric anime embers / floating sparks (0-cost motion layer) */}
      <svg
        width="1080"
        height="1920"
        viewBox="0 0 1080 1920"
        style={{ position: "absolute", inset: 0, pointerEvents: "none" }}
      >
        {Array.from({ length: emberCount }).map((_, i) => {
          const seed = (sceneIndex + 1) * 97 + i * 31;
          const baseX = ((seed * 47) % 1020) + 30;
          const speed = 2.8 + (i % 5) * 0.9;
          const yOffset = (frame * speed + seed * 19) % 2100;
          const y = 2000 - yOffset;
          const x = baseX + Math.sin(frame * 0.06 + i * 1.7) * (20 + (i % 3) * 14);
          const r = 2.5 + (i % 4) * 1.8;
          const flicker = 0.35 + Math.abs(Math.sin(frame * 0.14 + i * 2.1)) * 0.55;
          const color = i % 3 === 0 ? "#FFE57F" : i % 2 === 0 ? "#FF9E2C" : "#FF5722";
          return (
            <g key={i} opacity={flicker}>
              <circle cx={x} cy={y} r={r * 2.6} fill={color} opacity={0.18} />
              <circle cx={x} cy={y} r={r} fill={color} />
            </g>
          );
        })}

        {/* Perimeter anime speedlines on hook & reveal cuts */}
        {speedlineOpacity > 0.02 && (
          <g opacity={speedlineOpacity} transform={`rotate(${Math.sin(frame * 0.8) * 1.2} 540 960)`}>
            {Array.from({ length: 28 }).map((_, i) => {
              const angle = (i / 28) * Math.PI * 2 + (sceneIndex % 3) * 0.11;
              const innerR = 470 + (i % 4) * 65;
              const outerR = 1280;
              const x1 = 540 + Math.cos(angle) * innerR;
              const y1 = 960 + Math.sin(angle) * innerR;
              const x2 = 540 + Math.cos(angle) * outerR;
              const y2 = 960 + Math.sin(angle) * outerR;
              return (
                <line
                  key={i}
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke={i % 2 === 0 ? "#FFF8E1" : accent}
                  strokeWidth={i % 3 === 0 ? 5 : 2.5}
                  strokeLinecap="round"
                />
              );
            })}
          </g>
        )}
      </svg>

      {/* Subtle reveal rim glow */}
      {rimPulse > 0.01 && (
        <AbsoluteFill
          style={{
            boxShadow: `inset 0 0 140px 28px ${accent}`,
            opacity: rimPulse,
            pointerEvents: "none",
          }}
        />
      )}

      {/* Subtle anime vignette */}
      <AbsoluteFill
        style={{
          background:
            "radial-gradient(circle at 50% 42%, rgba(0,0,0,0) 48%, rgba(4,6,12,0.58) 100%)",
          pointerEvents: "none",
        }}
      />

      {/* Top & bottom smooth gradients */}
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          height: 400,
          background: "linear-gradient(to bottom, rgba(8,10,18,0.85), rgba(8,10,18,0))",
        }}
      />
      <div
        style={{
          position: "absolute",
          bottom: 0,
          left: 0,
          right: 0,
          height: 540,
          background: "linear-gradient(to top, rgba(8,10,18,0.9), rgba(8,10,18,0))",
        }}
      />

      {/* Top retention progress bar */}
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          height: 8,
          backgroundColor: "rgba(255,255,255,0.16)",
        }}
      >
        <div
          style={{
            height: "100%",
            width: `${Math.min(100, Math.max(0, progress * 100))}%`,
            background: `linear-gradient(90deg, ${accent}, #FFE500)`,
          }}
        />
      </div>

      {/* Top safe-zone header */}
      <div
        style={{
          position: "absolute",
          top: 120,
          left: 68,
          right: 68,
          transform: `translateY(${headerY}px)`,
          opacity: headerOpacity,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 22, marginBottom: 22 }}>
          <div
            style={{
              padding: "10px 26px",
              borderRadius: 16,
              backgroundColor: "rgba(20,24,38,0.92)",
              border: `3px solid ${accent}`,
              color: accent,
              fontFamily: "system-ui, -apple-system, sans-serif",
              fontWeight: 800,
              fontSize: 24,
              letterSpacing: 1.5,
            }}
          >
            {scene.badgeText}
          </div>
          <div
            style={{
              color: "#E2E8F0",
              fontFamily: "system-ui, -apple-system, sans-serif",
              fontWeight: 600,
              fontSize: 24,
            }}
          >
            {handle}
          </div>
        </div>
        <div
          style={{
            color: "#FFFFFF",
            fontFamily: "system-ui, -apple-system, sans-serif",
            fontWeight: 900,
            fontSize: 50,
            lineHeight: 1.15,
            textShadow: "0 4px 14px rgba(0,0,0,0.85)",
          }}
        >
          {scene.overlayText}
        </div>
      </div>

      {/* CapCut-style word-by-word pop captions */}
      {words.length > 0 && (
        <div
          style={{
            position: "absolute",
            bottom: 360,
            left: 64,
            right: 64,
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "center",
            gap: "10px 16px",
          }}
        >
          {words.map((word, idx) => {
            const isActive = idx === activeWordIdx;
            return (
              <span
                key={`${idx}-${word}`}
                style={{
                  fontFamily: "system-ui, -apple-system, sans-serif",
                  fontWeight: 900,
                  fontSize: 60,
                  lineHeight: 1.18,
                  color: isActive ? "#FFE500" : "#FFFFFF",
                  transform: isActive ? "scale(1.1)" : "scale(1.0)",
                  transition: "transform 80ms ease-out",
                  textShadow:
                    "-3px -3px 0 #000, 3px -3px 0 #000, -3px 3px 0 #000, 3px 3px 0 #000, " +
                    "0 -3px 0 #000, 0 3px 0 #000, -3px 0 0 #000, 3px 0 0 #000, " +
                    "0 6px 18px rgba(0,0,0,0.95)",
                }}
              >
                {word}
              </span>
            );
          })}
        </div>
      )}

      {/* Reveal impact flash */}
      {flashOpacity > 0.01 && (
        <AbsoluteFill
          style={{
            backgroundColor: "#FFFFFF",
            opacity: flashOpacity,
            pointerEvents: "none",
          }}
        />
      )}
    </AbsoluteFill>
  );
};

export const ViralShort: React.FC<ViralShortProps> = ({ handle, audioSrc, scenes }) => {
  const totalFrames = Math.max(
    1,
    scenes.reduce((acc, s) => acc + Math.max(1, s.durationInFrames), 0)
  );
  let offset = 0;
  const audioUrl = resolveSrc(audioSrc);

  return (
    <AbsoluteFill style={{ backgroundColor: "#080A12" }}>
      {audioUrl ? <Audio src={audioUrl} /> : null}
      {scenes.map((scene, idx) => {
        const dur = Math.max(1, scene.durationInFrames);
        const from = offset;
        const pStart = from / totalFrames;
        const pEnd = (from + dur) / totalFrames;
        offset += dur;
        return (
          <Sequence key={idx} from={from} durationInFrames={dur}>
            <SceneView
              scene={scene}
              handle={handle}
              sceneIndex={idx}
              progressStart={pStart}
              progressEnd={pEnd}
            />
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
};
