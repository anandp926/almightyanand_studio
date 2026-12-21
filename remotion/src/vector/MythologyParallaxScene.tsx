import React from "react";
import { AbsoluteFill, interpolate, spring } from "remotion";
import { PacingState } from "./pacing";
import { MythologySvgElement, VectorPalette } from "./types";

export interface MythologyParallaxSceneProps {
  palette: VectorPalette;
  pacing: PacingState;
  motifTag?: string;
  svgElement?: MythologySvgElement;
}

export const MythologyParallaxScene: React.FC<MythologyParallaxSceneProps> = ({
  palette,
  pacing,
  motifTag,
  svgElement,
}) => {
  const {
    frame,
    fps,
    enter,
    cameraScale,
    cameraPanX,
    tiltX,
    tiltY,
    microBeatIndex,
    microBeatSpring,
    drawOffsetRatio,
    impactFlash,
  } = pacing;

  const isReverseWind = svgElement === "temple_flag_reverse_wind";
  const isShikharaDraw = svgElement === "kalinga_shikhara_draw";
  const isChakraGlow = svgElement === "chakra_aura_glow";
  const isSilhouetteGlow = svgElement === "temple_silhouette_glow";

  // Parallax shifts per depth layer (far < mid < near)
  const dir = microBeatIndex % 2 === 0 ? 1 : -1;
  const beatShift = interpolate(microBeatSpring, [0, 1], [0, dir * 16]);
  const farX = interpolate(frame, [0, 180], [-14, 14]) + beatShift * 0.35;
  const midX = interpolate(frame, [0, 180], [-28, 28]) + beatShift * 0.75;
  const nearX = interpolate(frame, [0, 180], [-44, 44]) + beatShift * 1.2;

  // Rotating sun / chakra aura
  const chakraRot = frame * (isChakraGlow ? 1.65 : 1.1);
  const innerChakraRot = -frame * 1.8;
  const auraPulse = 1 + Math.sin(frame * 0.12) * 0.08 + impactFlash * 0.2;

  // Fluttering temple flag: in reverse_wind, flag blows LEFT (-x) while wind streaks blow RIGHT (+x)
  const w1 = Math.sin(frame * (isReverseWind ? 0.34 : 0.24)) * (isReverseWind ? 18 : 14);
  const w2 = Math.cos(frame * (isReverseWind ? 0.42 : 0.31)) * (isReverseWind ? 22 : 18);
  const flagDir = isReverseWind ? -1 : 1;
  const flagPath = `M 540 468 Q ${540 + flagDir * 58} ${468 + w1} ${540 + flagDir * 124} ${476 + w2} L ${540 + flagDir * 108} ${506 + w2 * 0.6} Q ${540 + flagDir * 50} ${496 + w1 * 0.7} 540 508 Z`;

  // Floating embers (deterministic, no CSS keyframes)
  const embers = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
    const speed = 1.4 + (i % 3) * 0.55;
    const y = 1280 - ((frame * speed + i * 160) % 860);
    const x = 160 + ((i * 113) % 760) + Math.sin(frame * 0.08 + i) * 18;
    const opacity = interpolate(y, [420, 650, 1280], [0, 0.85, 0], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    });
    return { x, y, r: 3 + (i % 3) * 2, opacity };
  });

  const ringPop = spring({
    frame: Math.max(0, frame - 6),
    fps,
    config: { damping: 12, stiffness: 130 },
  });

  // Scene-specific framing: reverse_wind zooms onto spire/flag; silhouette_glow pulls out wide
  const sceneFocalTransform = isReverseWind
    ? "translate(540, 560) scale(1.26) translate(-540, -500)"
    : isSilhouetteGlow
      ? "translate(540, 880) scale(0.92) translate(-540, -880)"
      : "translate(0, 0)";

  return (
    <AbsoluteFill
      style={{
        background: `radial-gradient(circle at 50% 44%, ${palette.bgSecondary} 0%, ${palette.bgPrimary} 78%)`,
        overflow: "hidden",
        perspective: "1100px",
      }}
    >
      {/* 3D Camera Container */}
      <AbsoluteFill
        style={{
          transformStyle: "preserve-3d",
          transform: `translateX(${cameraPanX}px) scale(${cameraScale}) rotateX(${tiltX}deg) rotateY(${tiltY}deg)`,
        }}
      >
        {/* LAYER 1 (FAR): Celestial Glow, Chakra Aura, Blueprint Grid & Distant Mountain Silhouette */}
        <div
          style={{
            position: "absolute",
            inset: 0,
            transform: `translate3d(${farX}px, 0px, -80px)`,
          }}
        >
          <svg width="1080" height="1920" viewBox="0 0 1080 1920">
            <defs>
              <radialGradient id="mythSunGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor={palette.accent} stopOpacity={isChakraGlow || isSilhouetteGlow ? "0.8" : "0.58"} />
                <stop offset="48%" stopColor={palette.accentSecondary} stopOpacity="0.24" />
                <stop offset="100%" stopColor={palette.bgPrimary} stopOpacity="0" />
              </radialGradient>
              <linearGradient id="farMountainGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor={palette.bgSecondary} stopOpacity="0.95" />
                <stop offset="100%" stopColor={palette.bgPrimary} stopOpacity="1" />
              </linearGradient>
              <pattern id="kalingaBlueprintGrid" width="60" height="60" patternUnits="userSpaceOnUse">
                <path d="M 60 0 L 0 0 0 60" fill="none" stroke="#38BDF8" strokeWidth="1" opacity="0.22" />
              </pattern>
              <filter id="mythDropShadow" x="-20%" y="-20%" width="140%" height="140%">
                <feDropShadow dx="0" dy="8" stdDeviation="14" floodColor={palette.accent} floodOpacity="0.4" />
              </filter>
            </defs>

            {isShikharaDraw ? <rect width="1080" height="1920" fill="url(#kalingaBlueprintGrid)" /> : null}

            <g transform={sceneFocalTransform}>
              {/* Sun / Chakra Halo */}
              <circle cx="540" cy="700" r={400 * auraPulse * (isChakraGlow ? 1.22 : 1)} fill="url(#mythSunGlow)" />

              {/* Overhead Sun Rays for chakra_aura_glow */}
              {isChakraGlow
                ? Array.from({ length: 16 }).map((_, idx) => {
                    const angle = idx * 22.5 + frame * 0.3;
                    return (
                      <line
                        key={idx}
                        x1="540"
                        y1="700"
                        x2={540 + Math.cos((angle * Math.PI) / 180) * 520}
                        y2={700 + Math.sin((angle * Math.PI) / 180) * 520}
                        stroke={palette.accent}
                        strokeWidth="2.5"
                        opacity="0.28"
                      />
                    );
                  })
                : null}

              {/* Wind Lines blowing RIGHT (+x) opposite to LEFT-flying flag */}
              {isReverseWind
                ? [0, 1, 2, 3, 4].map((wi) => {
                    const wx = ((frame * 18 + wi * 210) % 1020) - 80;
                    const wy = 415 + wi * 42;
                    return (
                      <g key={wi} opacity="0.7">
                        <line
                          x1={wx}
                          y1={wy}
                          x2={wx + 145}
                          y2={wy - 6}
                          stroke="#38BDF8"
                          strokeWidth="3.5"
                          strokeLinecap="round"
                        />
                        <polygon
                          points={`${wx + 145},${wy - 12} ${wx + 162},${wy - 6} ${wx + 145},${wy}`}
                          fill="#38BDF8"
                        />
                      </g>
                    );
                  })
                : null}

              {/* Rotating Sudarshan / Dharma Chakra */}
              <g transform={`translate(540, 700) rotate(${chakraRot}) scale(${enter * ringPop})`} filter="url(#mythDropShadow)">
                <circle
                  cx="0"
                  cy="0"
                  r="235"
                  fill="none"
                  stroke={palette.accent}
                  strokeWidth={isChakraGlow ? "5" : "4"}
                  strokeDasharray="1480"
                  strokeDashoffset={1480 * drawOffsetRatio}
                  opacity={isShikharaDraw ? "0.35" : "0.82"}
                />
                <circle
                  cx="0"
                  cy="0"
                  r="185"
                  fill="none"
                  stroke={palette.accentSecondary}
                  strokeWidth="3"
                  strokeDasharray="18 12"
                  opacity={isShikharaDraw ? "0.3" : "0.72"}
                />
                {Array.from({ length: 12 }).map((_, idx) => {
                  const angle = (idx * 360) / 12;
                  return (
                    <g key={idx} transform={`rotate(${angle})`} opacity={isShikharaDraw ? 0.35 : 0.9}>
                      <line x1="0" y1="-185" x2="0" y2="-235" stroke={palette.accent} strokeWidth="5" strokeLinecap="round" />
                      <polygon points="-10,-235 10,-235 0,-268" fill={palette.accent} />
                    </g>
                  );
                })}
              </g>

              {/* Counter-rotating Inner Mandala */}
              <g transform={`translate(540, 700) rotate(${innerChakraRot}) scale(${enter})`} opacity={isShikharaDraw ? 0.3 : 1}>
                <circle
                  cx="0"
                  cy="0"
                  r="125"
                  fill="none"
                  stroke={palette.textPrimary}
                  strokeWidth="2.5"
                  strokeDasharray="785"
                  strokeDashoffset={785 * drawOffsetRatio}
                  opacity="0.5"
                />
              </g>
            </g>

            {/* Far Mountain Ridge */}
            <path
              d="M -60 1240 L 180 1050 L 380 1140 L 540 990 L 820 1120 L 1140 1010 L 1140 1920 L -60 1920 Z"
              fill="url(#farMountainGrad)"
              opacity="0.85"
            />
          </svg>
        </div>

        {/* LAYER 2 (MID): Temple Shikhara Silhouette, Blueprint Reveal, Birds & No-Shadow Ground */}
        <div
          style={{
            position: "absolute",
            inset: 0,
            transform: `translate3d(${midX}px, 0px, 0px)`,
          }}
        >
          <svg width="1080" height="1920" viewBox="0 0 1080 1920">
            <defs>
              <linearGradient id="templeGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor={isShikharaDraw ? "#0B162C" : "#1E1008"} />
                <stop offset="100%" stopColor={isShikharaDraw ? "#060B19" : "#090402"} />
              </linearGradient>
            </defs>

            <g transform={sceneFocalTransform}>
              {/* Flag Pole & Animated Fluttering Banner */}
              <line x1="540" y1="460" x2="540" y2="570" stroke={palette.accent} strokeWidth="6" strokeLinecap="round" />
              <circle cx="540" cy="456" r="9" fill={palette.accent} />
              <path d={flagPath} fill={palette.accentSecondary} stroke={palette.accent} strokeWidth="2.5" />

              {/* Animated Birds Curving Away from Spire on chakra_aura_glow */}
              {isChakraGlow
                ? [0, 1].map((bi) => {
                    const t = (frame % 75) / 75;
                    const side = bi === 0 ? -1 : 1;
                    const bx = 540 + side * interpolate(t, [0, 0.5, 1], [360, 150, 390]);
                    const by = interpolate(t, [0, 0.5, 1], [590 + bi * 40, 480 + bi * 35, 360 + bi * 20]);
                    const flap = Math.sin(frame * 0.45 + bi) * 7;
                    return (
                      <path
                        key={bi}
                        d={`M ${bx - 22} ${by + flap} Q ${bx - 10} ${by - 10} ${bx} ${by} Q ${bx + 10} ${by - 10} ${bx + 22} ${by + flap}`}
                        fill="none"
                        stroke="#F8FAFC"
                        strokeWidth="3.5"
                        strokeLinecap="round"
                      />
                    );
                  })
                : null}

              {/* Stepped Temple Shikhara Silhouette (lifted so base ends around y=1240, well above y=1536 captions) */}
              <g transform={`translate(0, ${interpolate(enter, [0, 1], [50, 0])})`}>
                {/* Blueprint height dimension line on kalinga_shikhara_draw */}
                {isShikharaDraw ? (
                  <g opacity="0.85">
                    <line x1="280" y1="560" x2="280" y2="1240" stroke="#38BDF8" strokeWidth="2.5" strokeDasharray="8 6" />
                    <line x1="265" y1="560" x2="295" y2="560" stroke="#38BDF8" strokeWidth="2.5" />
                    <line x1="265" y1="1240" x2="295" y2="1240" stroke="#38BDF8" strokeWidth="2.5" />
                    <text x="255" y="900" textAnchor="end" fill="#38BDF8" fontSize="22" fontWeight="800" fontFamily="system-ui">
                      214 FT
                    </text>
                  </g>
                ) : null}

                {/* Kalash & Amalaka */}
                <polygon points="540,550 518,595 562,595" fill={palette.accent} />
                <ellipse cx="540" cy="604" rx="34" ry="12" fill={palette.accent} opacity="0.9" />

                {/* Tiered Spire */}
                <path
                  d="M 496 615 L 584 615 L 616 705 L 464 705 Z"
                  fill="url(#templeGrad)"
                  fillOpacity={isShikharaDraw ? 0.45 : 1}
                  stroke={isShikharaDraw ? "#38BDF8" : palette.accent}
                  strokeWidth={isShikharaDraw || isSilhouetteGlow ? "4" : "3"}
                  strokeDasharray="460"
                  strokeDashoffset={isShikharaDraw ? 460 * drawOffsetRatio : 0}
                />
                <path
                  d="M 448 705 L 632 705 L 668 815 L 412 815 Z"
                  fill="url(#templeGrad)"
                  fillOpacity={isShikharaDraw ? 0.45 : 1}
                  stroke={isShikharaDraw ? "#38BDF8" : palette.accent}
                  strokeWidth={isShikharaDraw || isSilhouetteGlow ? "4" : "3"}
                  strokeDasharray="640"
                  strokeDashoffset={isShikharaDraw ? 640 * drawOffsetRatio : 0}
                />
                <path
                  d="M 395 815 L 685 815 L 726 945 L 354 945 Z"
                  fill="url(#templeGrad)"
                  fillOpacity={isShikharaDraw ? 0.45 : 1}
                  stroke={isShikharaDraw ? "#38BDF8" : palette.accent}
                  strokeWidth={isShikharaDraw || isSilhouetteGlow ? "4" : "3"}
                  strokeDasharray="860"
                  strokeDashoffset={isShikharaDraw ? 860 * drawOffsetRatio : 0}
                />

                {/* Sanctum Base & Glowing Garbhagriha Arch */}
                <rect
                  x="342"
                  y="945"
                  width="396"
                  height="295"
                  fill={isShikharaDraw ? "rgba(11, 22, 44, 0.55)" : "#0B0503"}
                  stroke={isShikharaDraw ? "#38BDF8" : palette.accent}
                  strokeWidth="3.5"
                  strokeDasharray="1382"
                  strokeDashoffset={isShikharaDraw ? 1382 * drawOffsetRatio : 0}
                />
                <path
                  d="M 480 1240 L 480 1095 Q 540 1020 600 1095 L 600 1240 Z"
                  fill={palette.accent}
                  opacity={0.22 + impactFlash * 0.4}
                />
                <path
                  d="M 480 1240 L 480 1095 Q 540 1020 600 1095 L 600 1240"
                  fill="none"
                  stroke={palette.accent}
                  strokeWidth="4"
                  strokeDasharray="540"
                  strokeDashoffset={540 * drawOffsetRatio}
                />

                {/* Side Mandapa Pillars */}
                <rect x="370" y="985" width="26" height="255" fill="#1C0F08" stroke={palette.accent} strokeWidth="1.5" opacity="0.85" />
                <rect x="684" y="985" width="26" height="255" fill="#1C0F08" stroke={palette.accent} strokeWidth="1.5" opacity="0.85" />

                {/* Glowing "NO SHADOW" Ground Indicator on chakra_aura_glow */}
                {isChakraGlow ? (
                  <g transform="translate(540, 1272)">
                    <ellipse
                      cx="0"
                      cy="0"
                      rx="250"
                      ry="28"
                      fill="none"
                      stroke="#10B981"
                      strokeWidth="3"
                      strokeDasharray="12 8"
                      opacity={0.7 + Math.sin(frame * 0.2) * 0.25}
                    />
                    <rect x="-110" y="-16" width="220" height="32" rx="16" fill="#064E3B" stroke="#10B981" strokeWidth="2" />
                    <text
                      x="0"
                      y="6"
                      textAnchor="middle"
                      fill="#A7F3D0"
                      fontSize="17"
                      fontWeight="900"
                      fontFamily="system-ui"
                      letterSpacing="1.6"
                    >
                      NO SHADOW ZONE
                    </text>
                  </g>
                ) : null}
              </g>

              {/* Motif Tag pill (kept at y=1298, hidden on zoomed reverse-wind & chakra-glow scenes) */}
              {motifTag && !isChakraGlow && !isReverseWind ? (
                <g transform="translate(540, 1298)">
                  <rect
                    x="-150"
                    y="-22"
                    width="300"
                    height="44"
                    rx="22"
                    fill="rgba(12, 6, 3, 0.9)"
                    stroke={palette.accent}
                    strokeWidth="2.5"
                  />
                  <text
                    x="0"
                    y="7"
                    textAnchor="middle"
                    fill={palette.accent}
                    fontSize="20"
                    fontWeight="800"
                    fontFamily="system-ui, -apple-system, sans-serif"
                    letterSpacing="2"
                  >
                    {motifTag.toUpperCase()}
                  </text>
                </g>
              ) : null}
            </g>
          </svg>
        </div>

        {/* LAYER 3 (NEAR): Floating Embers */}
        <div
          style={{
            position: "absolute",
            inset: 0,
            transform: `translate3d(${nearX}px, 0px, 60px)`,
          }}
        >
          <svg width="1080" height="1920" viewBox="0 0 1080 1920">
            {embers.map((e, i) => (
              <circle key={i} cx={e.x} cy={e.y} r={e.r} fill={palette.accent} opacity={e.opacity} />
            ))}
          </svg>
        </div>
      </AbsoluteFill>

      {/* Impact Flash Overlay on reveal / hit */}
      {impactFlash > 0.01 ? (
        <AbsoluteFill
          style={{
            backgroundColor: palette.accent,
            opacity: impactFlash * 0.22,
            pointerEvents: "none",
          }}
        />
      ) : null}
    </AbsoluteFill>
  );
};
