import React from "react";
import { AbsoluteFill, interpolate } from "remotion";
import { PacingState } from "./pacing";
import { VectorCharacter } from "./VectorCharacter";
import {
  BackdropType,
  DynamicVectorSceneSpec,
  FocalObjectType,
  LightingElementType,
  ParticleType,
  VectorPalette,
} from "./types";

function renderLighting(lighting: LightingElementType, accent: string, frame: number, impactFlash: number) {
  switch (lighting) {
    case "fire_pillar_left": {
      const flicker = Math.sin(frame * 0.25) * 14;
      return (
        <g>
          <defs>
            <linearGradient id="firePillarGrad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#EA580C" stopOpacity="0.2" />
              <stop offset="50%" stopColor="#FEF08A" stopOpacity="0.98" />
              <stop offset="100%" stopColor="#EA580C" stopOpacity="0.2" />
            </linearGradient>
          </defs>
          {/* Outer atmospheric orange glow */}
          <ellipse cx="220" cy="960" rx={320 + impactFlash * 80} ry="960" fill="#F97316" opacity="0.24" />
          {/* Wavy fire column */}
          <path
            d={`M 120 0 Q ${165 + flicker} 480 ${110 - flicker} 960 Q ${160 + flicker} 1440 120 1920 L 290 1920 Q ${250 - flicker} 1440 ${300 + flicker} 960 Q ${250 - flicker} 480 290 0 Z`}
            fill="#DC2626"
            opacity="0.72"
          />
          <path
            d={`M 160 0 Q ${185 + flicker * 0.6} 480 ${150 - flicker * 0.6} 960 Q ${185 + flicker * 0.6} 1440 160 1920 L 250 1920 Q ${225 - flicker * 0.6} 1440 ${255 + flicker * 0.6} 960 Q ${225 - flicker * 0.6} 480 250 0 Z`}
            fill="url(#firePillarGrad)"
          />
        </g>
      );
    }
    case "sun_halo":
      return (
        <g>
          <circle cx="540" cy="760" r={390 + Math.sin(frame * 0.1) * 18} fill={accent} opacity="0.16" />
          <circle
            cx="540"
            cy="760"
            r="310"
            fill="none"
            stroke={accent}
            strokeWidth="3"
            strokeDasharray="16 14"
            opacity="0.45"
            transform={`rotate(${frame * 0.45} 540 760)`}
          />
        </g>
      );
    case "moon_glow":
      return (
        <g>
          <circle cx="780" cy="480" r="145" fill="#E0F2FE" opacity="0.18" />
          <circle cx="780" cy="480" r="78" fill="#F8FAFC" opacity="0.88" />
        </g>
      );
    case "lightning_bolt": {
      const flash = frame % 28 < 4 ? 0.95 : 0.25;
      return (
        <g opacity={flash}>
          <polygon points="820,160 740,560 810,560 720,980 880,490 800,490" fill="#FEF08A" />
        </g>
      );
    }
    case "divine_portal":
      return (
        <g transform="translate(540, 820)">
          <circle cx="0" cy="0" r="320" fill={accent} opacity="0.14" />
          <circle
            cx="0"
            cy="0"
            r="260"
            fill="none"
            stroke={accent}
            strokeWidth="5"
            strokeDasharray="24 12"
            transform={`rotate(${frame * 1.1})`}
          />
          <circle
            cx="0"
            cy="0"
            r="205"
            fill="none"
            stroke="#38BDF8"
            strokeWidth="3"
            strokeDasharray="14 10"
            transform={`rotate(${-frame * 1.6})`}
          />
        </g>
      );
    default:
      return null;
  }
}

function renderBackdrop(backdrop: BackdropType, accent: string, skyBottom: string) {
  switch (backdrop) {
    case "cosmic_mountains":
    case "fire_pillar":
      return (
        <g>
          <path d="M 0 1320 L 210 1060 L 430 1240 L 710 980 L 940 1190 L 1080 1090 L 1080 1920 L 0 1920 Z" fill="#1E1B4B" opacity="0.72" />
          <path d="M 0 1450 L 290 1230 L 540 1390 L 820 1180 L 1080 1340 L 1080 1920 L 0 1920 Z" fill="#0F172A" opacity="0.88" />
        </g>
      );
    case "temple_courtyard":
      return (
        <g>
          {/* Layered Indian Temple Shikhar & Stepped Gopuram */}
          <polygon points="540,460 455,660 625,660" fill="#1E1B4B" stroke={accent} strokeWidth="2.5" opacity="0.72" />
          <polygon points="540,540 410,770 670,770" fill="#172554" stroke={accent} strokeWidth="2.5" opacity="0.78" />
          <rect x="360" y="770" width="360" height="120" rx="6" fill="#0F172A" stroke={accent} strokeWidth="2" opacity="0.82" />
          <rect x="330" y="890" width="420" height="490" fill="#0F172A" stroke={accent} strokeWidth="2" opacity="0.85" />
          {/* Sanctum Archway + Pillars */}
          <path d="M 470 1290 L 470 1050 Q 540 970 610 1050 L 610 1290 Z" fill={accent} opacity="0.16" stroke={accent} strokeWidth="2" />
          <rect x="210" y="920" width="36" height="420" fill="#1E293B" stroke={accent} strokeWidth="1.5" opacity="0.75" />
          <rect x="834" y="920" width="36" height="420" fill="#1E293B" stroke={accent} strokeWidth="1.5" opacity="0.75" />
          <rect x="0" y="1380" width="1080" height="540" fill="#090D16" />
        </g>
      );
    case "celestial_palace":
      return (
        <g>
          <ellipse cx="260" cy="1260" rx="240" ry="52" fill="#E0E7FF" opacity="0.16" />
          <ellipse cx="820" cy="1210" rx="260" ry="56" fill="#E0E7FF" opacity="0.16" />
          <path d="M 420 1180 L 420 820 Q 540 710 660 820 L 660 1180 Z" fill="#1E1B4B" stroke={accent} strokeWidth="2.5" opacity="0.6" />
          <rect x="180" y="960" width="46" height="340" fill="#312E81" stroke={accent} strokeWidth="2" opacity="0.78" />
          <rect x="854" y="960" width="46" height="340" fill="#312E81" stroke={accent} strokeWidth="2" opacity="0.78" />
        </g>
      );
    case "ocean_waves":
      return (
        <g>
          <path d="M 0 1340 Q 270 1260 540 1340 T 1080 1340 L 1080 1920 L 0 1920 Z" fill="#0C4A6E" opacity="0.75" />
          <path d="M 0 1440 Q 270 1360 540 1440 T 1080 1440 L 1080 1920 L 0 1920 Z" fill="#082F49" opacity="0.9" />
        </g>
      );
    case "neural_grid":
      return (
        <g opacity="0.32">
          {Array.from({ length: 12 }).map((_, i) => (
            <line key={`h-${i}`} x1="0" y1={400 + i * 110} x2="1080" y2={400 + i * 110} stroke={accent} strokeWidth="1.5" />
          ))}
          {Array.from({ length: 10 }).map((_, i) => (
            <line key={`v-${i}`} x1={108 * i} y1="350" x2={108 * i} y2="1700" stroke={accent} strokeWidth="1.5" />
          ))}
        </g>
      );
    case "city_skyline":
      return (
        <g fill="#0F172A" opacity="0.88">
          {[80, 190, 310, 450, 610, 740, 890].map((bx, i) => (
            <rect key={i} x={bx} y={1020 + (i % 3) * 90} width="105" height="900" stroke={accent} strokeWidth="1.5" />
          ))}
        </g>
      );
    default:
      return (
        <g>
          <path d="M 0 1380 Q 540 1240 1080 1380 L 1080 1920 L 0 1920 Z" fill={skyBottom} opacity="0.55" />
        </g>
      );
  }
}

function renderFocalObject(focal: FocalObjectType, accent: string, frame: number) {
  switch (focal) {
    case "lingam_of_fire":
      return (
        <g transform="translate(540, 1080)">
          <ellipse cx="0" cy="140" rx="160" ry="34" fill="#1E293B" stroke={accent} strokeWidth="3" />
          <rect x="-52" y="-120" width="104" height="260" rx="52" fill="#F97316" stroke="#FEF08A" strokeWidth="4" />
          <rect x="-26" y="-95" width="52" height="210" rx="26" fill="#FEF08A" opacity="0.7" />
        </g>
      );
    case "chakra_wheel":
      return (
        <g transform={`translate(540, 760) rotate(${frame * 2.1})`}>
          <circle cx="0" cy="0" r="175" fill={accent} opacity="0.08" />
          <circle cx="0" cy="0" r="145" fill="none" stroke={accent} strokeWidth="8" />
          <circle cx="0" cy="0" r="96" fill="none" stroke="#FDE047" strokeWidth="3.5" strokeDasharray="10 8" />
          <circle cx="0" cy="0" r="28" fill="#F59E0B" stroke="#FEF08A" strokeWidth="3" />
          {Array.from({ length: 12 }).map((_, i) => {
            const a = (i * 30 * Math.PI) / 180;
            return <line key={i} x1="0" y1="0" x2={Math.cos(a) * 145} y2={Math.sin(a) * 145} stroke={accent} strokeWidth="4" />;
          })}
        </g>
      );
    case "scales_of_karma":
      return (
        <g transform="translate(540, 760)">
          <line x1="0" y1="-80" x2="0" y2="140" stroke={accent} strokeWidth="6" />
          <line x1="-150" y1="-60" x2="150" y2="-60" stroke={accent} strokeWidth="6" />
          <polygon points="-150,-60 -195,40 -105,40" fill="none" stroke="#38BDF8" strokeWidth="3" />
          <polygon points="150,-60 105,40 195,40" fill="none" stroke="#F472B6" strokeWidth="3" />
        </g>
      );
    case "brain_network": {
      const pulse = 1 + Math.sin(frame * 0.14) * 0.06;
      const nodes = [
        [-70, -45], [0, -75], [70, -45], [-85, 25], [0, 15], [85, 25], [-40, 75], [40, 75],
      ];
      return (
        <g transform={`translate(540, 730) scale(${pulse})`}>
          <circle cx="0" cy="0" r="145" fill="#38BDF8" opacity="0.12" />
          <circle cx="-42" cy="-10" r="68" fill="none" stroke="#38BDF8" strokeWidth="3.5" opacity="0.7" />
          <circle cx="42" cy="-10" r="68" fill="none" stroke="#A855F7" strokeWidth="3.5" opacity="0.7" />
          {nodes.map(([nx, ny], idx) => (
            <g key={idx}>
              <line x1="0" y1="0" x2={nx} y2={ny} stroke="#38BDF8" strokeWidth="2" opacity="0.55" />
              <circle cx={nx} cy={ny} r="7" fill={idx % 2 === 0 ? "#FDE047" : "#38BDF8"} />
            </g>
          ))}
        </g>
      );
    }
    default:
      return null;
  }
}

function renderParticles(particles: ParticleType, accent: string, frame: number) {
  if (particles === "none") return null;
  return (
    <g>
      {Array.from({ length: 14 }).map((_, i) => {
        const speed = 1.4 + (i % 4) * 0.55;
        const y =
          particles === "rain"
            ? (frame * speed * 4 + i * 140) % 1920
            : 1560 - ((frame * speed + i * 150) % 1200);
        const x = 90 + ((i * 137) % 900) + Math.sin(frame * 0.06 + i) * 22;
        const opacity = interpolate(y, [360, 680, 1560], [0, 0.85, 0], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        });
        if (particles === "rain") {
          return <line key={i} x1={x} y1={y} x2={x - 8} y2={y + 28} stroke="#38BDF8" strokeWidth="2.5" opacity={0.5} />;
        }
        return (
          <circle
            key={i}
            cx={x}
            cy={y}
            r={particles === "stars" ? 2.5 + (i % 2) * 1.5 : 3.5 + (i % 3) * 2}
            fill={particles === "lotus_petals" ? "#F472B6" : particles === "data_nodes" ? "#38BDF8" : accent}
            opacity={opacity}
          />
        );
      })}
    </g>
  );
}

export const DynamicVectorScene: React.FC<{
  sceneSpec: DynamicVectorSceneSpec;
  palette: VectorPalette;
  pacing: PacingState;
  shotType?: string;
}> = ({ sceneSpec, palette, pacing, shotType }) => {
  const { frame, cameraScale, cameraPanX, tiltX, tiltY, microBeatIndex, microBeatSpring, impactFlash } = pacing;
  const env = sceneSpec.environment || {};
  const skyTop = env.skyTop || "#1E1B4B";
  const skyBottom = env.skyBottom || "#7C2D12";
  const backdrop = env.backdrop || "cosmic_mountains";
  const lighting = env.lightingElement || "sun_halo";
  const particles = env.particles || "embers";
  const focal = env.focalObject || "none";
  const characters = sceneSpec.characters || [];

  const dir = microBeatIndex % 2 === 0 ? 1 : -1;
  const beatShift = interpolate(microBeatSpring, [0, 1], [0, dir * 14]);
  const farX = interpolate(frame, [0, 180], [-14, 14]) + beatShift * 0.35;
  const midX = interpolate(frame, [0, 180], [-24, 24]) + beatShift * 0.75;
  const nearX = interpolate(frame, [0, 180], [-38, 38]) + beatShift * 1.15;

  const positionX = (pos?: string, idx = 0, total = 1) => {
    if (pos === "left") return 310;
    if (pos === "right") return 770;
    if (pos === "center") return 540;
    if (total === 2) return idx === 0 ? 330 : 750;
    if (total === 3) return [240, 540, 840][idx] ?? 540;
    return 540;
  };

  return (
    <AbsoluteFill
      style={{
        background: `linear-gradient(180deg, ${skyTop} 0%, ${skyBottom} 100%)`,
        overflow: "hidden",
        perspective: "1100px",
      }}
    >
      <AbsoluteFill
        style={{
          transformStyle: "preserve-3d",
          transform: `translateX(${cameraPanX}px) scale(${cameraScale}) rotateX(${tiltX}deg) rotateY(${tiltY}deg)`,
        }}
      >
        {/* FAR LAYER: Sky Lighting & Backdrop */}
        <div style={{ position: "absolute", inset: 0, transform: `translate3d(${farX}px, 0px, -80px)` }}>
          <svg width="1080" height="1920" viewBox="0 0 1080 1920">
            {renderLighting(lighting, palette.accent, frame, impactFlash)}
            {renderBackdrop(backdrop, palette.accent, skyBottom)}
          </svg>
        </div>

        {/* MID LAYER: Focal Object & Rigged Vector Characters */}
        <div style={{ position: "absolute", inset: 0, transform: `translate3d(${midX}px, 0px, 0px)` }}>
          <svg width="1080" height="1920" viewBox="0 0 1080 1920">
            <g transform={shotType === "object_closeup" ? "translate(540, 860) scale(1.38) translate(-540, -860)" : undefined}>
              {renderFocalObject(
                focal !== "none"
                  ? focal
                  : characters.length === 0
                    ? backdrop === "neural_grid"
                      ? "brain_network"
                      : backdrop === "city_skyline" || backdrop === "ocean_waves"
                        ? "scales_of_karma"
                        : "chakra_wheel"
                    : "none",
                palette.accent,
                frame
              )}
            </g>
            {characters.map((ch, idx) => {
              const effectivePos =
                shotType === "object_closeup" && characters.length === 1
                  ? "left"
                  : shotType === "split_reveal" && characters.length === 1 && !ch.position
                    ? "right"
                    : ch.position;
              const baseScale =
                ch.scale ??
                (shotType === "object_closeup" ? 0.8 : shotType === "character_medium" ? 1.12 : 1.0);
              const effectiveScale = characters.length > 1 && idx % 2 === 1 ? baseScale * 0.93 : baseScale;
              return (
                <VectorCharacter
                  key={`${ch.name}-${idx}`}
                  spec={{ ...ch, scale: effectiveScale }}
                  pacing={pacing}
                  x={positionX(effectivePos, idx, characters.length)}
                  y={characters.length > 1 ? 1050 : 1020}
                />
              );
            })}
            {/* Grounded Foreground Horizon / Stage (prevents floating mid-torso cutouts) */}
            <path d="M 0 1290 Q 540 1250 1080 1290 L 1080 1920 L 0 1920 Z" fill="#090D16" opacity="0.98" />
            <path d="M 0 1290 Q 540 1250 1080 1290" fill="none" stroke={palette.accent} strokeWidth="3" opacity="0.55" />
          </svg>
        </div>

        {/* NEAR LAYER: Particles */}
        <div style={{ position: "absolute", inset: 0, transform: `translate3d(${nearX}px, 0px, 60px)` }}>
          <svg width="1080" height="1920" viewBox="0 0 1080 1920">
            {renderParticles(particles, palette.accent, frame)}
          </svg>
        </div>
      </AbsoluteFill>

      {impactFlash > 0.01 ? (
        <AbsoluteFill style={{ backgroundColor: palette.accent, opacity: impactFlash * 0.22, pointerEvents: "none" }} />
      ) : null}
    </AbsoluteFill>
  );
};
