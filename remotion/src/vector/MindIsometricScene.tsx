import React from "react";
import { AbsoluteFill, interpolate, spring } from "remotion";
import { PacingState } from "./pacing";
import { VectorPalette } from "./types";

export interface MindIsometricSceneProps {
  palette: VectorPalette;
  pacing: PacingState;
  nodeLabels?: string[];
}

interface NeuralNode {
  id: string;
  x: number;
  y: number;
  label: string;
  radius: number;
}

const DEFAULT_LABELS = ["FOCUS", "DOPAMINE", "MEMORY", "TRIGGER", "HABIT"];

export const MindIsometricScene: React.FC<MindIsometricSceneProps> = ({
  palette,
  pacing,
  nodeLabels,
}) => {
  const { frame, fps, enter, cameraScale, tiltX, tiltY, microBeatIndex, microBeatSpring, drawOffsetRatio, impactFlash } =
    pacing;

  const labels = nodeLabels && nodeLabels.length > 0 ? nodeLabels : DEFAULT_LABELS;

  // Isometric plane tilt shifts subtly every 1.5s
  const isoRotateX = 48 + tiltX * 1.6;
  const isoRotateZ = -24 + tiltY * 1.4;
  const isoFloatY = Math.sin(frame * 0.07) * 10;

  // Positioned in mid-frame, slightly right-biased so lower-left host zone stays clear
  const nodes: NeuralNode[] = [
    { id: "core", x: 585, y: 920, label: labels[0] || "CORE", radius: 44 },
    { id: "n1", x: 410, y: 760, label: labels[1] || "SIGNAL", radius: 32 },
    { id: "n2", x: 770, y: 750, label: labels[2] || "MEMORY", radius: 32 },
    { id: "n3", x: 790, y: 1085, label: labels[3] || "TRIGGER", radius: 34 },
    { id: "n4", x: 470, y: 1110, label: labels[4] || "ACTION", radius: 30 },
  ];

  const edges: Array<[number, number, string]> = [
    [0, 1, "M 585 920 Q 490 810 410 760"],
    [0, 2, "M 585 920 Q 685 805 770 750"],
    [0, 3, "M 585 920 Q 715 985 790 1085"],
    [0, 4, "M 585 920 Q 510 1020 470 1110"],
    [1, 2, "M 410 760 Q 590 675 770 750"],
    [2, 3, "M 770 750 Q 830 920 790 1085"],
  ];

  // Active node cycles every 1.5s (45 frames)
  const activeNodeIdx = microBeatIndex % nodes.length;
  const pulseCycle = (frame % 45) / 45;

  const gridPop = spring({
    frame,
    fps,
    config: { damping: 15, stiffness: 120 },
  });

  return (
    <AbsoluteFill
      style={{
        background: `radial-gradient(circle at 58% 46%, ${palette.bgSecondary} 0%, ${palette.bgPrimary} 80%)`,
        overflow: "hidden",
        perspective: "1200px",
      }}
    >
      {/* 2.5D Isometric Neural Floor Grid (CSS 3D, zero WebGL) */}
      <div
        style={{
          position: "absolute",
          left: 110,
          top: 560,
          width: 920,
          height: 860,
          transformStyle: "preserve-3d",
          transform: `scale(${cameraScale * gridPop}) translateY(${isoFloatY}px) rotateX(${isoRotateX}deg) rotateZ(${isoRotateZ}deg)`,
          opacity: 0.42,
        }}
      >
        <svg width="920" height="860" viewBox="0 0 920 860">
          <defs>
            <pattern id="isoGridPattern" width="64" height="64" patternUnits="userSpaceOnUse">
              <path d="M 64 0 L 0 0 0 64" fill="none" stroke={palette.accent} strokeWidth="1.6" opacity="0.55" />
            </pattern>
          </defs>
          <rect
            x="20"
            y="20"
            width="880"
            height="820"
            rx="36"
            fill="url(#isoGridPattern)"
            stroke={palette.accent}
            strokeWidth="3"
          />
          <rect
            x="100"
            y="100"
            width="720"
            height="660"
            rx="28"
            fill="none"
            stroke={palette.accentSecondary}
            strokeWidth="2"
            strokeDasharray="16 10"
          />
        </svg>
      </div>

      {/* Foreground 2.5D Brain & Neural Pathway SVG Layer */}
      <AbsoluteFill
        style={{
          transformStyle: "preserve-3d",
          transform: `scale(${cameraScale}) rotateX(${tiltX}deg) rotateY(${tiltY}deg)`,
        }}
      >
        <svg width="1080" height="1920" viewBox="0 0 1080 1920">
          <defs>
            <radialGradient id="mindGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor={palette.accent} stopOpacity="0.45" />
              <stop offset="55%" stopColor={palette.accentSecondary} stopOpacity="0.16" />
              <stop offset="100%" stopColor={palette.bgPrimary} stopOpacity="0" />
            </radialGradient>
            <filter id="mindNodeShadow" x="-30%" y="-30%" width="160%" height="160%">
              <feDropShadow dx="0" dy="6" stdDeviation="10" floodColor={palette.accent} floodOpacity="0.55" />
            </filter>
          </defs>

          {/* Ambient Neural Glow */}
          <circle cx="595" cy="920" r={330 * enter} fill="url(#mindGlow)" />

          {/* Stylized Geometric Brain Silhouette */}
          <g transform={`translate(595, 920) scale(${enter})`} opacity="0.28">
            <path
              d="M -180 -40 C -210 -150 -80 -230 0 -205 C 85 -235 215 -145 185 -35 C 225 45 170 155 75 160 C 35 190 -35 190 -75 160 C -175 155 -220 45 -180 -40 Z"
              fill={palette.bgSecondary}
              stroke={palette.accent}
              strokeWidth="4"
              strokeDasharray="1280"
              strokeDashoffset={1280 * drawOffsetRatio}
            />
            <line x1="0" y1="-200" x2="0" y2="175" stroke={palette.accentSecondary} strokeWidth="2.5" strokeDasharray="10 8" />
          </g>

          {/* Neural Pathways with strokeDashoffset draw-on + traveling signal packets */}
          {edges.map(([fromIdx, toIdx, d], idx) => {
            const isHot = fromIdx === activeNodeIdx || toIdx === activeNodeIdx;
            const nA = nodes[fromIdx];
            const nB = nodes[toIdx];
            const t = ((frame * 0.025 + idx * 0.23) % 1);
            const sigX = interpolate(t, [0, 1], [nA.x, nB.x]);
            const sigY = interpolate(t, [0, 1], [nA.y, nB.y]);

            return (
              <g key={idx}>
                <path
                  d={d}
                  fill="none"
                  stroke={isHot ? palette.accent : palette.accentSecondary}
                  strokeWidth={isHot ? 6 : 3.5}
                  strokeDasharray="480"
                  strokeDashoffset={480 * drawOffsetRatio}
                  opacity={isHot ? 0.92 : 0.48}
                  strokeLinecap="round"
                />
                <circle cx={sigX} cy={sigY} r={isHot ? 9 : 6} fill="#FFE500" opacity={0.9} />
              </g>
            );
          })}

          {/* Pulsing Highlight Nodes */}
          {nodes.map((node, idx) => {
            const isActive = idx === activeNodeIdx;
            const nodeScale = isActive ? interpolate(microBeatSpring, [0, 1], [1.26, 1.08]) : 1.0;
            const ringR = node.radius + pulseCycle * 36;
            const ringOpacity = isActive ? 1 - pulseCycle : 0.25;

            return (
              <g
                key={node.id}
                transform={`translate(${node.x}, ${node.y}) scale(${enter * nodeScale})`}
                filter={isActive ? "url(#mindNodeShadow)" : undefined}
              >
                {/* Expanding Pulse Ring */}
                <circle
                  cx="0"
                  cy="0"
                  r={ringR}
                  fill="none"
                  stroke={isActive ? palette.accent : palette.accentSecondary}
                  strokeWidth={isActive ? 3.5 : 1.8}
                  opacity={ringOpacity}
                />
                {/* 2.5D Isometric Base Shadow */}
                <ellipse cx="0" cy="12" rx={node.radius} ry={node.radius * 0.62} fill="#020617" opacity="0.7" />
                {/* Main Node Disc */}
                <circle
                  cx="0"
                  cy="0"
                  r={node.radius}
                  fill={palette.bgPrimary}
                  stroke={isActive ? palette.accent : palette.accentSecondary}
                  strokeWidth={isActive ? 5 : 3}
                />
                <text
                  x="0"
                  y="6"
                  textAnchor="middle"
                  fill={isActive ? "#FFE500" : palette.textPrimary}
                  fontSize={isActive ? "19" : "16"}
                  fontWeight="900"
                  fontFamily="system-ui, -apple-system, sans-serif"
                  letterSpacing="1"
                >
                  {node.label.slice(0, 9)}
                </text>
              </g>
            );
          })}
        </svg>
      </AbsoluteFill>

      {/* Impact Flash on reveal / hit */}
      {impactFlash > 0.01 ? (
        <AbsoluteFill
          style={{
            backgroundColor: palette.accentSecondary,
            opacity: impactFlash * 0.2,
            pointerEvents: "none",
          }}
        />
      ) : null}
    </AbsoluteFill>
  );
};
