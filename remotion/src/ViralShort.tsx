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

const SceneView: React.FC<{ scene: SceneItem; handle: string }> = ({ scene, handle }) => {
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

  // Dynamic zoom: punchier on hook & reveal
  const maxZoom = scene.role === "hook" || scene.role === "reveal" ? 1.14 : 1.08;
  const zoom = interpolate(frame, [0, scene.durationInFrames], [1.0, maxZoom], {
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
      {/* Background media */}
      <AbsoluteFill style={{ transform: `scale(${zoom})` }}>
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
                filter: "contrast(1.08) saturate(1.18)",
              }}
            />
          )
        ) : null}
      </AbsoluteFill>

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
          height: 520,
          background: "linear-gradient(to top, rgba(8,10,18,0.88), rgba(8,10,18,0))",
        }}
      />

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
                  WebkitTextStroke: "3px #000000",
                  textShadow: "0 5px 14px rgba(0,0,0,0.95)",
                }}
              >
                {word}
              </span>
            );
          })}
        </div>
      )}
    </AbsoluteFill>
  );
};

export const ViralShort: React.FC<ViralShortProps> = ({ handle, audioSrc, scenes }) => {
  let offset = 0;
  const audioUrl = resolveSrc(audioSrc);

  return (
    <AbsoluteFill style={{ backgroundColor: "#080A12" }}>
      {audioUrl ? <Audio src={audioUrl} /> : null}
      {scenes.map((scene, idx) => {
        const from = offset;
        offset += Math.max(1, scene.durationInFrames);
        return (
          <Sequence key={idx} from={from} durationInFrames={Math.max(1, scene.durationInFrames)}>
            <SceneView scene={scene} handle={handle} />
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
};
