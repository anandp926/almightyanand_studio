import React from "react";
import {
  AbsoluteFill,
  Audio,
  Img,
  Sequence,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { CaptionChunk } from "./ViralShort";

export type VisualType =
  | "pulse_network"
  | "warning_shield"
  | "stat_counter"
  | "flow_diagram"
  | "mythic_aura"
  | "divine_clash"
  | "svg_rath"
  | "svg_hanuman"
  | "svg_krishna_arjun"
  | "custom_svg";

export interface CodeSceneItem {
  durationInFrames: number;
  role: string;
  badgeText: string;
  overlayText: string;
  visualType: VisualType;
  bgMediaSrc?: string;
  svgMarkup?: string;
  metricLabel?: string;
  metricValue?: number;
  metricSuffix?: string;
  steps?: string[];
  captionChunks: CaptionChunk[];
}

export interface CodeMotionProps {
  handle: string;
  audioSrc: string;
  scenes: CodeSceneItem[];
}

const ROLE_ACCENTS: Record<string, string> = {
  hook: "#F59E0B",
  build: "#38BDF8",
  reveal: "#10B981",
  cta: "#A855F7",
};

const CyberGrid: React.FC<{ accent: string }> = ({ accent }) => {
  const frame = useCurrentFrame();
  const offset = (frame * 1.5) % 80;
  return (
    <svg
      width="1080"
      height="1920"
      style={{ position: "absolute", inset: 0, opacity: 0.22 }}
    >
      <defs>
        <pattern id="grid" width="80" height="80" patternUnits="userSpaceOnUse" y={offset}>
          <path d="M 80 0 L 0 0 0 80" fill="none" stroke={accent} strokeWidth="1.2" />
        </pattern>
      </defs>
      <rect width="1080" height="1920" fill="url(#grid)" />
    </svg>
  );
};

const PulseNetworkGraphic: React.FC<{ accent: string; label: string }> = ({ accent, label }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pop = spring({ frame, fps, config: { damping: 12, stiffness: 140 } });
  const pulse = (frame % 45) / 45;
  const packetX = interpolate(pulse, [0, 1], [220, 860]);
  const packetY = interpolate(pulse, [0, 0.5, 1], [860, 720, 860]);

  return (
    <svg width="1080" height="1920" style={{ position: "absolute", inset: 0 }}>
      <defs>
        <radialGradient id="glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={accent} stopOpacity="0.35" />
          <stop offset="100%" stopColor={accent} stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="540" cy="860" r={360 * pop} fill="url(#glow)" />
      <path
        d="M 220 860 Q 540 620 860 860"
        fill="none"
        stroke={accent}
        strokeWidth="5"
        strokeDasharray="14 10"
        opacity="0.7"
      />
      <path
        d="M 220 860 Q 540 1080 860 860"
        fill="none"
        stroke="#38BDF8"
        strokeWidth="4"
        opacity="0.5"
      />
      {/* Left Phone / Sender Node */}
      <g transform={`translate(220, 860) scale(${pop})`}>
        <circle r="74" fill="#111827" stroke={accent} strokeWidth="5" />
        <rect x="-22" y="-36" width="44" height="72" rx="8" fill="none" stroke="#FFF" strokeWidth="4" />
        <circle cx="0" cy="24" r="3.5" fill="#FFF" />
      </g>
      {/* Center Server Node */}
      <g transform={`translate(540, 740) scale(${pop})`}>
        <circle r="86" fill="#0F172A" stroke="#10B981" strokeWidth="5" />
        <circle r={86 + pulse * 38} fill="none" stroke="#10B981" strokeWidth="2.5" opacity={1 - pulse} />
        <text x="0" y="10" textAnchor="middle" fill="#FFF" fontSize="28" fontWeight="900" fontFamily="system-ui">
          {label.slice(0, 8)}
        </text>
      </g>
      {/* Right Receiver Node */}
      <g transform={`translate(860, 860) scale(${pop})`}>
        <circle r="74" fill="#111827" stroke="#38BDF8" strokeWidth="5" />
        <path d="M -22 6 L -6 22 L 26 -14" fill="none" stroke="#10B981" strokeWidth="6" strokeLinecap="round" />
      </g>
      {/* Moving Data Packet */}
      <circle cx={packetX} cy={packetY} r="14" fill="#FFE500" />
    </svg>
  );
};

const WarningShieldGraphic: React.FC<{ accent: string }> = ({ accent }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pop = spring({ frame, fps, config: { damping: 11, stiffness: 150 } });
  const ring = (frame % 40) / 40;
  const ring2 = ((frame + 20) % 40) / 40;

  return (
    <svg width="1080" height="1920" style={{ position: "absolute", inset: 0 }}>
      <circle cx="540" cy="880" r={150 + ring * 220} fill="none" stroke="#EF4444" strokeWidth="4" opacity={1 - ring} />
      <circle cx="540" cy="880" r={150 + ring2 * 220} fill="none" stroke={accent} strokeWidth="3" opacity={1 - ring2} />
      <g transform={`translate(540, 880) scale(${pop * 1.15})`}>
        <path
          d="M 0 -170 L 145 -105 L 145 20 C 145 120 75 185 0 220 C -75 185 -145 120 -145 20 L -145 -105 Z"
          fill="#1E1B2E"
          stroke="#EF4444"
          strokeWidth="8"
        />
        <line x1="0" y1="-75" x2="0" y2="45" stroke="#FFE500" strokeWidth="18" strokeLinecap="round" />
        <circle cx="0" cy="95" r="12" fill="#FFE500" />
      </g>
    </svg>
  );
};

const StatCounterGraphic: React.FC<{ scene: CodeSceneItem; accent: string }> = ({ scene, accent }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const prog = spring({ frame, fps, config: { damping: 16, stiffness: 120 } });
  const target = scene.metricValue ?? 100;
  const val = Math.round(interpolate(prog, [0, 1], [0, target]));
  const bars = [0.35, 0.55, 0.45, 0.78, 0.95];

  return (
    <div
      style={{
        position: "absolute",
        top: 560,
        left: 90,
        right: 90,
        padding: "48px 42px",
        borderRadius: 32,
        backgroundColor: "rgba(15, 23, 42, 0.9)",
        border: `3px solid ${accent}`,
        boxShadow: `0 20px 60px rgba(0,0,0,0.65)`,
        transform: `scale(${0.92 + prog * 0.08})`,
      }}
    >
      <div style={{ color: "#94A3B8", fontSize: 28, fontWeight: 700, fontFamily: "system-ui", marginBottom: 12 }}>
        {scene.metricLabel || scene.badgeText}
      </div>
      <div style={{ color: "#FFE500", fontSize: 120, fontWeight: 900, fontFamily: "system-ui", lineHeight: 1 }}>
        {val}
        {scene.metricSuffix || ""}
      </div>
      <div style={{ display: "flex", alignItems: "flex-end", gap: 20, height: 150, marginTop: 36 }}>
        {bars.map((h, i) => {
          const barProg = spring({ frame: Math.max(0, frame - i * 4), fps, config: { damping: 14 } });
          return (
            <div
              key={i}
              style={{
                flex: 1,
                height: `${h * 100 * barProg}%`,
                borderRadius: 12,
                background: i === bars.length - 1 ? accent : "rgba(56, 189, 248, 0.45)",
              }}
            />
          );
        })}
      </div>
    </div>
  );
};

const FlowDiagramGraphic: React.FC<{ scene: CodeSceneItem; accent: string }> = ({ scene, accent }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const steps = (scene.steps && scene.steps.length > 0)
    ? scene.steps
    : [scene.overlayText || "KEY INSIGHT", scene.badgeText || "UPDATE"];

  return (
    <div
      style={{
        position: "absolute",
        top: 540,
        left: 84,
        right: 84,
        display: "flex",
        flexDirection: "column",
        gap: 28,
      }}
    >
      {steps.map((text, idx) => {
        const s = spring({ frame: Math.max(0, frame - idx * 6), fps, config: { damping: 14, stiffness: 150 } });
        const tx = interpolate(s, [0, 1], [-80, 0]);
        return (
          <div
            key={idx}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 24,
              padding: "28px 30px",
              borderRadius: 24,
              backgroundColor: "rgba(17, 24, 39, 0.92)",
              border: `3px solid ${idx === steps.length - 1 ? "#10B981" : accent}`,
              transform: `translateX(${tx}px)`,
              opacity: s,
            }}
          >
            <div
              style={{
                width: 56,
                height: 56,
                borderRadius: 28,
                backgroundColor: idx === steps.length - 1 ? "#10B981" : accent,
                color: "#080A12",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontWeight: 900,
                fontSize: 28,
                fontFamily: "system-ui",
                flexShrink: 0,
              }}
            >
              {idx + 1}
            </div>
            <div style={{ color: "#FFFFFF", fontSize: 34, fontWeight: 800, fontFamily: "system-ui" }}>{text}</div>
          </div>
        );
      })}
    </div>
  );
};

const MythicAuraGraphic: React.FC<{ accent: string }> = ({ accent }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pop = spring({ frame, fps, config: { damping: 14, stiffness: 100 } });
  const rot1 = frame * 0.6;
  const rot2 = -frame * 0.9;
  const pulse = (frame % 50) / 50;
  const embers = [
    { x: 240, y: 1200, s: 1.1, d: 0 },
    { x: 420, y: 1320, s: 0.8, d: 10 },
    { x: 680, y: 1260, s: 1.3, d: 18 },
    { x: 840, y: 1180, s: 0.9, d: 7 },
    { x: 540, y: 1350, s: 1.4, d: 24 },
  ];

  return (
    <svg width="1080" height="1920" style={{ position: "absolute", inset: 0 }}>
      <defs>
        <radialGradient id="auraGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#F59E0B" stopOpacity="0.48" />
          <stop offset="55%" stopColor="#DC2626" stopOpacity="0.18" />
          <stop offset="100%" stopColor="#05070E" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="540" cy="880" r={460 * pop} fill="url(#auraGlow)" />
      {/* Rotating sacred mandala rings */}
      <g transform={`translate(540, 880) rotate(${rot1}) scale(${pop})`}>
        <circle r="290" fill="none" stroke="#F59E0B" strokeWidth="3" strokeDasharray="24 16" opacity="0.7" />
        <polygon points="0,-240 208,120 -208,120" fill="none" stroke="#FBBF24" strokeWidth="3" opacity="0.6" />
        <polygon points="0,240 208,-120 -208,-120" fill="none" stroke="#F59E0B" strokeWidth="3" opacity="0.6" />
      </g>
      <g transform={`translate(540, 880) rotate(${rot2}) scale(${pop})`}>
        <circle r="195" fill="none" stroke="#EF4444" strokeWidth="4" strokeDasharray="10 14" opacity="0.8" />
      </g>
      {/* Expanding aura shockwave */}
      <circle cx="540" cy="880" r={160 + pulse * 260} fill="none" stroke="#FFE500" strokeWidth="3" opacity={1 - pulse} />
      {/* Center glowing Om / Emblem */}
      <g transform={`translate(540, 880) scale(${pop})`}>
        <circle r="92" fill="#1A0E0A" stroke="#FFE500" strokeWidth="5" />
        <text x="0" y="26" textAnchor="middle" fill="#FFE500" fontSize="82" fontWeight="900" fontFamily="system-ui">
          ॐ
        </text>
      </g>
      {/* Rising golden embers */}
      {embers.map((e, i) => {
        const ey = e.y - ((frame + e.d) * 5) % 620;
        const eo = interpolate(ey, [620, 900, 1350], [0, 0.9, 0.2], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
        return <circle key={i} cx={e.x + Math.sin((frame + i) * 0.1) * 18} cy={ey} r={6 * e.s} fill="#FFE500" opacity={eo} />;
      })}
      {_unusedAccent(accent)}
    </svg>
  );
};

function _unusedAccent(_a: string) {
  return null;
}

const DivineClashGraphic: React.FC<{ accent: string }> = ({ accent }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pop = spring({ frame, fps, config: { damping: 10, stiffness: 180 } });
  const flash = Math.max(0, 1 - frame / 12);

  return (
    <svg width="1080" height="1920" style={{ position: "absolute", inset: 0 }}>
      {/* Impact flash */}
      <rect width="1080" height="1920" fill="#FFE500" opacity={flash * 0.18} />
      {/* Radiating golden rays */}
      <g transform={`translate(540, 880) scale(${pop})`}>
        {Array.from({ length: 12 }).map((_, i) => (
          <line
            key={i}
            x1="0"
            y1="-130"
            x2="0"
            y2="-380"
            stroke={i % 2 === 0 ? "#FFE500" : accent}
            strokeWidth={i % 2 === 0 ? "5" : "3"}
            opacity="0.55"
            transform={`rotate(${i * 30 + frame * 0.4})`}
          />
        ))}
        {/* Stylized Gada / Banner Emblem */}
        <circle r="135" fill="#140C08" stroke="#FFE500" strokeWidth="6" />
        <line x1="0" y1="-85" x2="0" y2="85" stroke="#FFE500" strokeWidth="14" strokeLinecap="round" />
        <circle cx="0" cy="-42" r="38" fill="#F59E0B" stroke="#FFE500" strokeWidth="5" />
      </g>
    </svg>
  );
};


const SvgRathGraphic: React.FC<{ accent: string }> = ({ accent }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pop = spring({ frame, fps, config: { damping: 14, stiffness: 120 } });
  const wheelRot = frame * 6;
  const flagWave = Math.sin(frame * 0.22) * 14;
  const arrowX = ((frame * 26) % 900) + 50;

  return (
    <svg width="1080" height="1920" style={{ position: "absolute", inset: 0 }}>
      <defs>
        <radialGradient id="rathGlow" cx="50%" cy="55%" r="50%">
          <stop offset="0%" stopColor={accent} stopOpacity="0.38" />
          <stop offset="100%" stopColor="#05070E" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="540" cy="960" r={420 * pop} fill="url(#rathGlow)" />
      {/* Flying fiery arrows hitting the rath */}
      <line x1={arrowX - 120} y1="780" x2={arrowX} y2="830" stroke="#EF4444" strokeWidth="6" strokeLinecap="round" opacity="0.85" />
      <line x1={arrowX - 180} y1="900" x2={arrowX - 60} y2="920" stroke="#F97316" strokeWidth="5" strokeLinecap="round" opacity="0.75" />
      {/* Ground line */}
      <line x1="120" y1="1120" x2="960" y2="1120" stroke={accent} strokeWidth="4" opacity="0.45" />
      {/* War Chariot (Rath) */}
      <g transform={`translate(540, 960) scale(${pop})`}>
        {/* Flagpole & Kapi Dhwaja */}
        <line x1="-60" y1="40" x2="-60" y2="-320" stroke="#FBBF24" strokeWidth="8" />
        <path
          d={`M -56 -315 Q 40 ${-295 + flagWave} 130 ${-275 - flagWave} L -56 -220 Z`}
          fill="#EA580C"
          stroke="#FFE500"
          strokeWidth="4"
        />
        {/* Chariot Body */}
        <path d="M -170 40 L -130 -90 L 140 -90 L 190 40 Z" fill="#1E1B2E" stroke="#F59E0B" strokeWidth="6" />
        <path d="M -120 -90 L 10 -175 L 120 -90" fill="none" stroke="#FFE500" strokeWidth="5" />
        {/* Spinning Spoked Wheels */}
        {[-100, 110].map((wx, idx) => (
          <g key={idx} transform={`translate(${wx}, 75) rotate(${wheelRot})`}>
            <circle r="85" fill="#0F172A" stroke="#F59E0B" strokeWidth="8" />
            <circle r="18" fill="#FFE500" />
            {[0, 45, 90, 135].map((a) => (
              <line key={a} x1="0" y1="-82" x2="0" y2="82" stroke="#FBBF24" strokeWidth="4" transform={`rotate(${a})`} />
            ))}
          </g>
        ))}
      </g>
    </svg>
  );
};

const SvgKrishnaArjunGraphic: React.FC<{ accent: string }> = ({ accent }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pop = spring({ frame, fps, config: { damping: 14, stiffness: 130 } });
  const chakraRot = frame * 4;

  return (
    <svg width="1080" height="1920" style={{ position: "absolute", inset: 0 }}>
      {/* Sudarshan Halo behind Shri Krishna */}
      <g transform={`translate(390, 810) rotate(${chakraRot}) scale(${pop})`}>
        <circle r="145" fill="none" stroke="#38BDF8" strokeWidth="5" strokeDasharray="18 12" opacity="0.85" />
        <circle r="115" fill="none" stroke="#FFE500" strokeWidth="3" opacity="0.7" />
      </g>
      {/* Shri Krishna Silhouette (Left, Blue Aura) */}
      <g transform={`translate(390, 880) scale(${pop})`}>
        {/* Crown + Peacock feather */}
        <path d="M -25 -140 L 0 -185 L 25 -140 Z" fill="#FFE500" />
        <ellipse cx="14" cy="-195" rx="14" ry="22" fill="#10B981" stroke="#38BDF8" strokeWidth="3" />
        <circle cx="0" cy="-95" r="46" fill="#0F172A" stroke="#38BDF8" strokeWidth="5" />
        <path d="M -70 110 C -70 -20 70 -20 70 110 Z" fill="#0F172A" stroke="#38BDF8" strokeWidth="5" />
      </g>
      {/* Arjun Silhouette with Bow (Right, Gold Aura) */}
      <g transform={`translate(700, 895) scale(${pop})`}>
        <circle cx="0" cy="-95" r="44" fill="#111827" stroke={accent} strokeWidth="5" />
        <path d="M -68 100 C -68 -20 68 -20 68 100 Z" fill="#111827" stroke={accent} strokeWidth="5" />
        {/* Gandiva Bow */}
        <path d="M 55 -165 Q 155 -20 55 125" fill="none" stroke="#FFE500" strokeWidth="8" strokeLinecap="round" />
        <line x1="55" y1="-165" x2="55" y2="125" stroke="#FFF" strokeWidth="2.5" opacity="0.8" />
        <line x1="-10" y1="-20" x2="140" y2="-20" stroke="#FFE500" strokeWidth="6" strokeLinecap="round" />
      </g>
    </svg>
  );
};

const SvgHanumanGraphic: React.FC<{ accent: string }> = ({ accent }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pop = spring({ frame, fps, config: { damping: 11, stiffness: 160 } });
  const shock = (frame % 35) / 35;

  return (
    <svg width="1080" height="1920" style={{ position: "absolute", inset: 0 }}>
      <defs>
        <radialGradient id="hanumanFire" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FFE500" stopOpacity="0.6" />
          <stop offset="50%" stopColor="#EA580C" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#05070E" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="540" cy="870" r={450 * pop} fill="url(#hanumanFire)" />
      <circle cx="540" cy="870" r={150 + shock * 290} fill="none" stroke="#FFE500" strokeWidth="4" opacity={1 - shock} />
      {/* Hanuman ji Heroic Silhouette + Gada */}
      <g transform={`translate(540, 900) scale(${pop * 1.15})`}>
        {/* Crown */}
        <path d="M -34 -165 L 0 -225 L 34 -165 Z" fill="#FFE500" />
        {/* Head */}
        <circle cx="0" cy="-115" r="52" fill="#1C0F0A" stroke="#FFE500" strokeWidth="5" />
        {/* Muscular Shoulders & Torso */}
        <path d="M -125 60 C -115 -55 115 -55 125 60 L 85 160 L -85 160 Z" fill="#1C0F0A" stroke="#F59E0B" strokeWidth="6" />
        {/* Flying Saffron Cape */}
        <path d="M -95 -30 Q -210 60 -170 200 L -80 140 Z" fill="#EA580C" opacity="0.85" />
        <path d="M 95 -30 Q 210 60 170 200 L 80 140 Z" fill="#EA580C" opacity="0.85" />
        {/* Golden Gada (Mace) */}
        <line x1="115" y1="80" x2="175" y2="-130" stroke="#FFE500" strokeWidth="14" strokeLinecap="round" />
        <circle cx="182" cy="-148" r="42" fill="#F59E0B" stroke="#FFE500" strokeWidth="6" />
      </g>
      {_unusedAccent(accent)}
    </svg>
  );
};


const CustomSvgGraphic: React.FC<{ svgMarkup?: string; accent: string; hasBg?: boolean }> = ({ svgMarkup, accent, hasBg }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pop = spring({ frame, fps, config: { damping: 13, stiffness: 130 } });
  const floatY = Math.sin(frame * 0.08) * 10;

  if (!svgMarkup) return null;
  if (hasBg) {
    return (
      <div
        style={{
          position: "absolute",
          top: 390,
          right: 64,
          width: 320,
          height: 290,
          padding: 24,
          borderRadius: 28,
          backgroundColor: "rgba(10, 14, 26, 0.72)",
          border: `2px solid ${accent}88`,
          boxShadow: "0 16px 40px rgba(0,0,0,0.55)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          transform: `translateY(${floatY}px) scale(${pop})`,
        }}
        dangerouslySetInnerHTML={{ __html: svgMarkup }}
      />
    );
  }
  return (
    <div
      style={{
        position: "absolute",
        top: 470,
        left: 90,
        right: 90,
        height: 820,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        transform: `translateY(${floatY}px) scale(${pop})`,
        filter: `drop-shadow(0 0 28px ${accent}55)`,
      }}
      dangerouslySetInnerHTML={{ __html: svgMarkup }}
    />
  );
};

const CodeSceneView: React.FC<{ scene: CodeSceneItem; handle: string }> = ({ scene, handle }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const accent = ROLE_ACCENTS[scene.role] || "#F59E0B";

  const enter = spring({ frame, fps, config: { damping: 14, stiffness: 160 } });
  const headerY = interpolate(enter, [0, 1], [-28, 0]);

  const activeChunk = scene.captionChunks.find((c) => frame >= c.startFrame && frame < c.endFrame);
  const words = activeChunk ? activeChunk.text.split(/\s+/).filter(Boolean) : [];
  const chunkLen = activeChunk ? Math.max(1, activeChunk.endFrame - activeChunk.startFrame) : 1;
  const activeWordIdx = activeChunk
    ? Math.min(words.length - 1, Math.floor(((frame - activeChunk.startFrame) / chunkLen) * words.length))
    : -1;

  const zoom = interpolate(frame, [0, scene.durationInFrames], [1.0, 1.1], {
    extrapolateRight: "clamp",
  });

  return (
    <AbsoluteFill
      style={{
        background: "radial-gradient(circle at 50% 45%, #111827 0%, #05070E 100%)",
        overflow: "hidden",
      }}
    >
      {scene.bgMediaSrc ? (
        <AbsoluteFill style={{ transform: `scale(${zoom})` }}>
          <Img
            src={staticFile(scene.bgMediaSrc)}
            style={{ width: "100%", height: "100%", objectFit: "cover", filter: "contrast(1.08) saturate(1.15)" }}
          />
          <div style={{ position: "absolute", inset: 0, backgroundColor: "rgba(5, 7, 14, 0.58)" }} />
        </AbsoluteFill>
      ) : null}
      <CyberGrid accent={accent} />
      {scene.visualType === "pulse_network" && <PulseNetworkGraphic accent={accent} label={scene.badgeText || "CORE"} />}
      {scene.visualType === "warning_shield" && <WarningShieldGraphic accent={accent} />}
      {scene.visualType === "stat_counter" && <StatCounterGraphic scene={scene} accent={accent} />}
      {scene.visualType === "flow_diagram" && <FlowDiagramGraphic scene={scene} accent={accent} />}
      {scene.visualType === "mythic_aura" && <MythicAuraGraphic accent={accent} />}
      {scene.visualType === "divine_clash" && <DivineClashGraphic accent={accent} />}
      {scene.visualType === "svg_rath" && <SvgRathGraphic accent={accent} />}
      {scene.visualType === "svg_krishna_arjun" && <SvgKrishnaArjunGraphic accent={accent} />}
      {scene.visualType === "svg_hanuman" && <SvgHanumanGraphic accent={accent} />}
      {scene.visualType === "custom_svg" && <CustomSvgGraphic svgMarkup={scene.svgMarkup} accent={accent} hasBg={Boolean(scene.bgMediaSrc)} />}

      {/* Top safe-zone header */}
      <div
        style={{
          position: "absolute",
          top: 120,
          left: 68,
          right: 68,
          transform: `translateY(${headerY}px)`,
          opacity: enter,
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
          <div style={{ color: "#E2E8F0", fontFamily: "system-ui", fontWeight: 600, fontSize: 24 }}>{handle}</div>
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
                  textShadow:
                    "-3px -3px 0 #000, 3px -3px 0 #000, -3px 3px 0 #000, 3px 3px 0 #000, " +
                    "0 -3px 0 #000, 0 3px 0 #000, -3px 0 0 #000, 3px 0 0 #000, " +
                    "0 6px 16px rgba(0,0,0,0.95)",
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

export const CodeMotionShort: React.FC<CodeMotionProps> = ({ handle, audioSrc, scenes }) => {
  let offset = 0;
  const audioUrl = audioSrc ? staticFile(audioSrc) : "";
  return (
    <AbsoluteFill style={{ backgroundColor: "#05070E" }}>
      {audioUrl ? <Audio src={audioUrl} /> : null}
      {scenes.map((scene, idx) => {
        const from = offset;
        offset += Math.max(1, scene.durationInFrames);
        return (
          <Sequence key={idx} from={from} durationInFrames={Math.max(1, scene.durationInFrames)}>
            <CodeSceneView scene={scene} handle={handle} />
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
};
