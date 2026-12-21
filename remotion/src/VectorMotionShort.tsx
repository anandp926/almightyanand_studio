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
import { DynamicVectorScene } from "./vector/DynamicVectorScene";
import { LlmVectorScene } from "./vector/LlmVectorScene";
import { MindIsometricScene } from "./vector/MindIsometricScene";
import { MythologyParallaxScene } from "./vector/MythologyParallaxScene";
import { usePacingMotion } from "./vector/pacing";
import { BeatMarker, VectorMotionProps, VectorSceneItem, resolvePalette } from "./vector/types";

const resolveAudioSrc = (src: string) => {
  if (!src) return "";
  if (src.startsWith("http://") || src.startsWith("https://")) return src;
  return staticFile(src);
};

function collectHitFrames(props: VectorMotionProps, fps: number): number[] {
  const frames: number[] = [];
  if (props.beatTimings) {
    for (const t of props.beatTimings.hit || []) {
      frames.push(Math.round(t * fps));
    }
    for (const t of props.beatTimings.reveal || []) {
      frames.push(Math.round(t * fps));
    }
  }
  if (props.beatMarkers) {
    for (const m of props.beatMarkers as BeatMarker[]) {
      if (m.role === "reveal" || m.sfx === "hit") {
        frames.push(Math.round(m.timeSec * fps));
      }
    }
  }
  return frames;
}

const VectorSceneView: React.FC<{
  scene: VectorSceneItem;
  sceneStartFrame: number;
  hitFrames: number[];
  handle: string;
  pillar: string;
  rootPalette?: VectorMotionProps["palette"];
}> = ({ scene, sceneStartFrame, hitFrames, handle, pillar, rootPalette }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const globalFrame = sceneStartFrame + frame;
  const palette = resolvePalette(pillar, rootPalette, scene.palette);

  // Find most recent hit frame relative to global timeline
  let framesSinceHit: number | null = null;
  for (const hf of hitFrames) {
    const diff = globalFrame - hf;
    if (diff >= 0 && (framesSinceHit === null || diff < framesSinceHit)) {
      framesSinceHit = diff;
    }
  }
  if (scene.sfx === "hit" && frame < 16) {
    framesSinceHit = framesSinceHit === null ? frame : Math.min(framesSinceHit, frame);
  }

  const pacing = usePacingMotion(scene.durationInFrames, scene.role, framesSinceHit, scene.cameraMotion);

  // Top header entrance
  const headerY = interpolate(pacing.enter, [0, 1], [-24, 0]);

  // Upper-third (y = 18%..30% => 345px..576px) kinetic pop-in
  const upperPop = spring({
    frame: Math.max(0, frame - 4),
    fps,
    config: { damping: 12, stiffness: 170, mass: 0.7 },
  });
  const upperScale = interpolate(upperPop, [0, 1], [0.78, 1]) + (pacing.microBeatIndex % 2 === 1 ? 0.03 : 0);
  const animatedStat =
    scene.statValue !== undefined ? Math.round(scene.statValue * Math.min(1, upperPop)) : null;
  const effectiveKeyword = scene.keywordPop || scene.upperBadge?.label;
  const effectiveStatText =
    animatedStat !== null ? `${animatedStat}${scene.statSuffix || ""}` : scene.upperBadge?.stat || null;
  const effectiveStatLabel = animatedStat !== null ? scene.statLabel : scene.upperBadge ? scene.upperBadge.label : undefined;

  // Word-by-word captions in y = 78%..81% (bottom: 360px)
  const activeChunk = scene.captionChunks.find((c) => frame >= c.startFrame && frame < c.endFrame);
  const words = activeChunk ? activeChunk.text.split(/\s+/).filter(Boolean) : [];
  const chunkLen = activeChunk ? Math.max(1, activeChunk.endFrame - activeChunk.startFrame) : 1;
  const activeWordIdx = activeChunk
    ? Math.min(words.length - 1, Math.floor(((frame - activeChunk.startFrame) / chunkLen) * words.length))
    : -1;

  return (
    <AbsoluteFill
      style={{
        backgroundColor: palette.bgPrimary,
        overflow: "hidden",
        transform: `translate(${pacing.shakeX}px, ${pacing.shakeY}px)`,
      }}
    >
      {/* Visual Layer: Per-Scene Cinematic Media (Hybrid Movie Mode) or Vector SVG Template */}
      {scene.bgMediaSrc ? (
        <AbsoluteFill
          style={{
            perspective: "1100px",
            overflow: "hidden",
          }}
        >
          <AbsoluteFill
            style={{
              transform: `translateX(${pacing.cameraPanX}px) scale(${pacing.cameraScale}) rotateX(${pacing.tiltX * 0.65}deg) rotateY(${pacing.tiltY * 0.65}deg)`,
            }}
          >
            {scene.isVideo ? (
              <OffthreadVideo
                src={resolveAudioSrc(scene.bgMediaSrc)}
                muted
                style={{ width: "100%", height: "100%", objectFit: "cover" }}
              />
            ) : (
              <Img
                src={resolveAudioSrc(scene.bgMediaSrc)}
                style={{
                  width: "100%",
                  height: "100%",
                  objectFit: "cover",
                  filter: "contrast(1.12) saturate(1.14)",
                }}
              />
            )}
          </AbsoluteFill>
          {/* Floating Atmospheric Embers over movie art */}
          <svg width="1080" height="1920" viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
            {[0, 1, 2, 3, 4, 5].map((i) => {
              const y = 1480 - ((frame * (1.3 + (i % 3) * 0.5) + i * 210) % 1050);
              const x = 140 + ((i * 173) % 800) + Math.sin(frame * 0.08 + i) * 20;
              const op = interpolate(y, [430, 700, 1480], [0, 0.75, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
              return <circle key={i} cx={x} cy={y} r={3 + (i % 2) * 2} fill={palette.accent} opacity={op} />;
            })}
          </svg>
          {pacing.impactFlash > 0.01 ? (
            <AbsoluteFill style={{ backgroundColor: palette.accent, opacity: pacing.impactFlash * 0.24, pointerEvents: "none" }} />
          ) : null}
        </AbsoluteFill>
      ) : scene.template === "llm_vector" || scene.llmSpec ? (
        <LlmVectorScene
          llmSpec={scene.llmSpec || { bgSvg: "", subjectSvg: "" }}
          palette={palette}
          pacing={pacing}
        />
      ) : scene.template === "dynamic_vector" || scene.sceneSpec ? (
        <DynamicVectorScene
          sceneSpec={scene.sceneSpec || { environment: {}, characters: [] }}
          palette={palette}
          pacing={pacing}
          shotType={scene.shotType}
        />
      ) : scene.template === "mythology_parallax" ? (
        <MythologyParallaxScene
          palette={palette}
          pacing={pacing}
          motifTag={scene.motifTag}
          svgElement={scene.svgElement}
        />
      ) : (
        <MindIsometricScene palette={palette} pacing={pacing} nodeLabels={scene.nodeLabels} />
      )}

      {/* Cinematic Atmospheric Vignette & Anamorphic Light Sweep */}
      <AbsoluteFill
        style={{
          background:
            "radial-gradient(ellipse at 50% 45%, rgba(0,0,0,0) 46%, rgba(0,0,0,0.52) 100%)",
          pointerEvents: "none",
        }}
      />
      <div
        style={{
          position: "absolute",
          top: 0,
          bottom: 0,
          left: `${interpolate((frame % 120) / 120, [0, 1], [-40, 120])}%`,
          width: "32%",
          background: `linear-gradient(90deg, transparent 0%, ${palette.glow} 50%, transparent 100%)`,
          opacity: 0.14,
          transform: "skewX(-18deg)",
          pointerEvents: "none",
        }}
      />

      {/* Top & Bottom Safe-Zone Vignettes */}
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          height: 360,
          background: `linear-gradient(to bottom, ${palette.bgPrimary}E6 0%, ${palette.bgPrimary}00 100%)`,
          pointerEvents: "none",
        }}
      />
      <div
        style={{
          position: "absolute",
          bottom: 0,
          left: 0,
          right: 0,
          height: 480,
          background: `linear-gradient(to top, ${palette.bgPrimary}EB 0%, ${palette.bgPrimary}00 100%)`,
          pointerEvents: "none",
        }}
      />

      {/* Single Clean Upper-Third Header (y = 12%..20% => top: 210px..360px) */}
      <div
        style={{
          position: "absolute",
          top: 210,
          left: 64,
          right: 64,
          transform: `translateY(${headerY}px) scale(${upperScale})`,
          opacity: pacing.enter,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, marginBottom: 14 }}>
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 12,
              padding: "10px 24px",
              borderRadius: 16,
              background: `linear-gradient(135deg, ${palette.bgSecondary}F2, ${palette.bgPrimary}F2)`,
              border: `2.5px solid ${palette.accent}`,
              boxShadow: `0 8px 24px ${palette.glow}`,
            }}
          >
            <svg width="20" height="20" viewBox="0 0 24 24">
              <polygon points="12,2 22,12 12,22 2,12" fill={palette.accent} />
            </svg>
            <span
              style={{
                color: palette.accent,
                fontFamily: "system-ui, -apple-system, sans-serif",
                fontWeight: 900,
                fontSize: 25,
                letterSpacing: 1.5,
              }}
            >
              {effectiveKeyword || scene.badgeText}
            </span>
          </div>
          <div
            style={{
              color: "#CBD5E1",
              fontFamily: "system-ui, -apple-system, sans-serif",
              fontWeight: 700,
              fontSize: 22,
            }}
          >
            {handle}
          </div>
        </div>

        <div
          style={{
            color: palette.textPrimary,
            fontFamily: "system-ui, -apple-system, sans-serif",
            fontWeight: 900,
            fontSize: animatedStat !== null ? 54 : 50,
            lineHeight: 1.12,
            textShadow: "0 4px 16px rgba(0,0,0,0.9)",
          }}
        >
          {effectiveStatText || scene.overlayText}
        </div>
      </div>

      {/* Burnt-in Caption Safe-Zone Band: y = 80% (top: 1536px) */}
      {words.length > 0 && (
        <div
          style={{
            position: "absolute",
            top: 1536,
            left: 56,
            right: 56,
            display: "inline-flex",
            flexWrap: "wrap",
            justifyContent: "center",
            alignItems: "center",
            gap: "12px 18px",
          }}
        >
          {words.map((word, idx) => {
            const isActive = idx === activeWordIdx;
            return (
              <span
                key={`${idx}-${word}`}
                style={{
                  display: "inline-block",
                  marginRight: 6,
                  fontFamily: "system-ui, -apple-system, sans-serif",
                  fontWeight: 900,
                  fontSize: 52,
                  lineHeight: 1.2,
                  color: isActive ? "#FFE500" : "#FFFFFF",
                  transform: isActive ? "scale(1.08)" : "scale(1.0)",
                  transformOrigin: "center",
                  textShadow:
                    "-3px -3px 0 #000, 3px -3px 0 #000, -3px 3px 0 #000, 3px 3px 0 #000, " +
                    "0 -3px 0 #000, 0 3px 0 #000, -3px 0 0 #000, 3px 0 0 #000, " +
                    "0 5px 14px rgba(0,0,0,0.95)",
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

export const VectorMotionShort: React.FC<VectorMotionProps> = (props) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const audioUrl = resolveAudioSrc(props.audioSrc);
  const hitFrames = collectHitFrames(props, fps);
  const hostSrc = props.hostOverlay?.enabled && props.hostOverlay?.poseSrc ? resolveAudioSrc(props.hostOverlay.poseSrc) : "";
  const hostBobY = Math.sin((frame / fps) * ((2 * Math.PI) / 2.6)) * 5;

  let offset = 0;
  return (
    <AbsoluteFill style={{ backgroundColor: "#060812" }}>
      {audioUrl ? <Audio src={audioUrl} /> : null}
      {props.scenes.map((scene, idx) => {
        const from = offset;
        const duration = Math.max(1, scene.durationInFrames);
        offset += duration;
        return (
          <Sequence key={idx} from={from} durationInFrames={duration}>
            <VectorSceneView
              scene={scene}
              sceneStartFrame={from}
              hitFrames={hitFrames}
              handle={props.handle}
              pillar={props.pillar}
              rootPalette={props.palette}
            />
          </Sequence>
        );
      })}
      {hostSrc ? (
        <div
          style={{
            position: "absolute",
            left: 28,
            bottom: 530,
            height: 410,
            transform: `translateY(${hostBobY}px)`,
            pointerEvents: "none",
          }}
        >
          <Img
            src={hostSrc}
            style={{
              height: "100%",
              width: "auto",
              objectFit: "contain",
              filter: "drop-shadow(0 10px 24px rgba(0,0,0,0.65))",
            }}
          />
        </div>
      ) : null}
    </AbsoluteFill>
  );
};
