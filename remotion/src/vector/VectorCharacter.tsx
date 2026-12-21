import React from "react";
import { interpolate } from "remotion";
import { PacingState } from "./pacing";
import {
  CharacterExpression,
  CharacterProp,
  CrownType,
  FacialHairType,
  HairStyleType,
  RobeStyle,
  TilakType,
  VectorCharacterSpec,
} from "./types";

function darkenHex(hex: string, factor = 0.72): string {
  const clean = (hex || "#3B82F6").replace("#", "");
  if (clean.length !== 6) return "#1E3A8A";
  const r = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(0, 2), 16) * factor)));
  const g = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(2, 4), 16) * factor)));
  const b = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(4, 6), 16) * factor)));
  return `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${b.toString(16).padStart(2, "0")}`;
}

function renderCrown(
  crownType: CrownType,
  hairStyle: HairStyleType,
  accent: string,
  accentDark: string,
  hairColor: string,
  frame: number
) {
  switch (crownType) {
    case "kirit_mukut":
      return (
        <g>
          {/* Tall faceted golden Kirit Mukut (Vishnu/Brahma/Indra style) */}
          <polygon points="0,-168 -18,-105 0,-105" fill={accent} />
          <polygon points="0,-168 18,-105 0,-105" fill={accentDark} />
          <polygon points="-28,-132 -42,-82 -12,-82" fill={accent} />
          <polygon points="28,-132 42,-82 12,-82" fill={accentDark} />
          <polygon points="-46,-98 -56,-68 0,-68 0,-116" fill={accent} />
          <polygon points="46,-98 56,-68 0,-68 0,-116" fill={accentDark} />
          <rect x="-54" y="-74" width="108" height="14" rx="4" fill="#B91C1C" stroke={accent} strokeWidth="2.5" />
          {[-34, -17, 0, 17, 34].map((jx, i) => (
            <circle key={i} cx={jx} cy="-67" r="3.5" fill={i % 2 === 0 ? "#FDE047" : "#38BDF8"} />
          ))}
        </g>
      );
    case "three_tier_gold":
      return (
        <g>
          <polygon points="0,-160 -26,-116 0,-116" fill={accent} />
          <polygon points="0,-160 26,-116 0,-116" fill={accentDark} />
          <polygon points="-38,-116 0,-116 0,-90 -46,-90" fill={accent} />
          <polygon points="38,-116 0,-116 0,-90 46,-90" fill={accentDark} />
          <polygon points="-48,-90 0,-90 0,-66 -54,-66" fill={accent} />
          <polygon points="48,-90 0,-90 0,-66 54,-66" fill={accentDark} />
          <circle cx="0" cy="-136" r="5" fill="#FDE047" />
        </g>
      );
    case "jata_crescent":
      return (
        <g>
          {/* Shiva's matted hair bun + crescent moon */}
          <ellipse cx="0" cy="-108" rx="34" ry="26" fill={hairColor} />
          <path d="M 0 -134 A 34 26 0 0 1 0 -82 Z" fill={darkenHex(hairColor, 0.78)} />
          <ellipse cx="0" cy="-76" rx="50" ry="16" fill={hairColor} />
          <path d="M 16 -124 A 15 15 0 1 0 32 -106 A 12 12 0 1 1 16 -124 Z" fill="#F8FAFC" />
          <circle cx="-6" cy="-126" r="4" fill="#38BDF8" opacity={0.8 + Math.sin(frame * 0.15) * 0.2} />
        </g>
      );
    case "sage_bun":
      return (
        <g>
          <ellipse cx="0" cy="-96" rx="28" ry="22" fill={hairColor} />
          <ellipse cx="0" cy="-74" rx="48" ry="14" fill={hairColor} />
          <path d="M -20 -96 Q 0 -106 20 -96" fill="none" stroke={accent} strokeWidth="3" />
        </g>
      );
    case "halo_sun":
      return (
        <g>
          <circle
            cx="0"
            cy="-28"
            r="96"
            fill="none"
            stroke={accent}
            strokeWidth="4"
            strokeDasharray="14 10"
            opacity="0.7"
            transform={`rotate(${frame * 0.8} 0 -28)`}
          />
          <circle cx="0" cy="-28" r="82" fill={accent} opacity="0.16" />
        </g>
      );
    case "helmet":
      return (
        <g>
          <path d="M -52 -54 Q 0 -130 52 -54 Z" fill={accent} />
          <path d="M 0 -126 Q 52 -90 52 -54 L 0 -54 Z" fill={accentDark} />
          <polygon points="0,-148 -10,-112 10,-112" fill="#EF4444" />
        </g>
      );
    default:
      if (hairStyle === "bald") {
        return null;
      }
      if (hairStyle === "bun") {
        return (
          <g>
            <circle cx="0" cy="-78" r="20" fill={hairColor} />
            <path d="M -50 -52 Q 0 -90 50 -52 Q 34 -64 0 -64 Q -34 -64 -50 -52 Z" fill={hairColor} />
          </g>
        );
      }
      if (hairStyle === "long_wavy") {
        return (
          <g>
            <path d="M -54 -48 Q -64 10 -50 48 L -38 30 Z" fill={hairColor} />
            <path d="M 54 -48 Q 64 10 50 48 L 38 30 Z" fill={darkenHex(hairColor, 0.8)} />
            <path d="M -52 -52 Q 0 -92 52 -52 Q 36 -66 0 -66 Q -36 -66 -52 -52 Z" fill={hairColor} />
          </g>
        );
      }
      if (hairStyle === "short_parted") {
        return (
          <g>
            <path d="M -50 -50 Q -20 -88 18 -76 Q 48 -68 50 -50 Q 25 -64 -10 -60 Q -36 -60 -50 -50 Z" fill={hairColor} />
          </g>
        );
      }
      return (
        <g>
          <path d="M -50 -52 Q 0 -92 50 -52 Q 36 -66 0 -66 Q -36 -66 -50 -52 Z" fill={hairColor} />
        </g>
      );
  }
}

function renderTilak(tilakType: TilakType, accent: string, frame: number) {
  switch (tilakType) {
    case "urdhva_pundra":
      return (
        <g>
          <path d="M -7 -54 L -5 -30 L 0 -26 L 5 -30 L 7 -54 L 3 -54 L 2 -33 L -2 -33 L -3 -54 Z" fill="#F8FAFC" />
          <line x1="0" y1="-50" x2="0" y2="-32" stroke="#EF4444" strokeWidth="2.5" />
        </g>
      );
    case "tripundra":
      return (
        <g>
          {[-49, -43, -37].map((y, idx) => (
            <line key={idx} x1="-18" y1={y} x2="18" y2={y} stroke="#F8FAFC" strokeWidth="3" strokeLinecap="round" />
          ))}
          <circle cx="0" cy="-43" r="3.5" fill="#EF4444" />
        </g>
      );
    case "third_eye":
      return (
        <g>
          <ellipse cx="0" cy="-42" rx="7" ry="11" fill="#FEF08A" stroke="#EF4444" strokeWidth="2" />
          <circle cx="0" cy="-42" r="3.5" fill="#EF4444" opacity={0.85 + Math.sin(frame * 0.2) * 0.15} />
        </g>
      );
    case "bindi":
      return <circle cx="0" cy="-42" r="5" fill={accent} />;
    default:
      return null;
  }
}

function renderFacialHair(facialHair: FacialHairType, hairColor: string) {
  if (facialHair === "none") return null;
  const beardFill = facialHair === "white_beard" ? "#E2E8F0" : hairColor;
  const beardDark = darkenHex(beardFill, 0.8);
  if (facialHair === "mustache") {
    return (
      <path d="M -22 14 Q -10 6 0 13 Q 10 6 22 14 Q 10 18 0 15 Q -10 18 -22 14 Z" fill={beardFill} />
    );
  }
  return (
    <g>
      <path d="M -36 4 Q -32 48 0 64 Q 32 48 36 4 L 22 16 L 0 22 L -22 16 Z" fill={beardFill} />
      <path d="M 0 22 L 22 16 L 36 4 Q 32 48 0 64 Z" fill={beardDark} />
      <path d="M -20 12 Q -9 6 0 12 Q 9 6 20 12" fill="none" stroke={beardDark} strokeWidth="4" strokeLinecap="round" />
    </g>
  );
}

function renderProp(prop: CharacterProp, accent: string, frame: number) {
  const pulse = 1 + Math.sin(frame * 0.14) * 0.08;
  switch (prop) {
    case "trishul":
      return (
        <g transform="translate(115, -20)">
          <line x1="0" y1="-150" x2="0" y2="210" stroke={accent} strokeWidth="7" strokeLinecap="round" />
          <path d="M -26 -110 Q -28 -155 0 -175 Q 28 -155 26 -110" fill="none" stroke={accent} strokeWidth="6" strokeLinecap="round" />
          <polygon points="0,-195 -8,-160 8,-160" fill="#FDE047" />
        </g>
      );
    case "chakra":
      return (
        <g transform={`translate(118, -60) scale(${pulse}) rotate(${frame * 3.2})`}>
          <circle cx="0" cy="0" r="38" fill="none" stroke="#FDE047" strokeWidth="5" />
          <circle cx="0" cy="0" r="10" fill="#F59E0B" />
          {Array.from({ length: 12 }).map((_, i) => {
            const a = (i * 30 * Math.PI) / 180;
            return (
              <polygon
                key={i}
                points={`${Math.cos(a) * 38},${Math.sin(a) * 38} ${Math.cos(a + 0.14) * 52},${Math.sin(a + 0.14) * 52} ${Math.cos(a - 0.14) * 38},${Math.sin(a - 0.14) * 38}`}
                fill="#FDE047"
              />
            );
          })}
        </g>
      );
    case "lotus":
      return (
        <g transform={`translate(105, 10) scale(${pulse})`}>
          <path d="M 0 -32 Q 16 -10 0 12 Q -16 -10 0 -32 Z" fill="#F472B6" />
          <path d="M -4 -24 Q -32 -14 -26 10 Q -10 12 -4 10 Z" fill="#EC4899" />
          <path d="M 4 -24 Q 32 -14 26 10 Q 10 12 4 10 Z" fill="#DB2777" />
        </g>
      );
    case "fire_orb":
      return (
        <g transform={`translate(108, -20) scale(${pulse})`}>
          <circle cx="0" cy="0" r="34" fill="#F97316" opacity="0.35" />
          <circle cx="0" cy="0" r="22" fill="#FBBF24" />
          <circle cx="0" cy="0" r="11" fill="#FEF08A" />
        </g>
      );
    case "scroll":
      return (
        <g transform="translate(104, 18) rotate(-12)">
          <rect x="-26" y="-18" width="52" height="36" rx="4" fill="#FEF3C7" stroke={accent} strokeWidth="3" />
          <line x1="-16" y1="-6" x2="16" y2="-6" stroke="#92400E" strokeWidth="2.5" />
          <line x1="-16" y1="4" x2="12" y2="4" stroke="#92400E" strokeWidth="2.5" />
        </g>
      );
    case "bow":
      return (
        <g transform="translate(-112, -10)">
          <path d="M 10 -120 Q -42 0 10 120" fill="none" stroke={accent} strokeWidth="7" strokeLinecap="round" />
          <line x1="10" y1="-120" x2="10" y2="120" stroke="#F8FAFC" strokeWidth="2" />
        </g>
      );
    case "brain_glow":
      return (
        <g transform={`translate(110, -40) scale(${pulse})`}>
          <circle cx="0" cy="0" r="32" fill="#38BDF8" opacity="0.22" />
          <ellipse cx="-8" cy="0" rx="14" ry="18" fill="#38BDF8" opacity="0.85" />
          <ellipse cx="8" cy="0" rx="14" ry="18" fill="#818CF8" opacity="0.85" />
        </g>
      );
    case "coin_stack":
      return (
        <g transform="translate(108, 20)">
          {[0, -10, -20, -30].map((y, i) => (
            <ellipse key={i} cx="0" cy={y} rx="22" ry="7" fill="#F59E0B" stroke="#FEF08A" strokeWidth="2" />
          ))}
        </g>
      );
    default:
      return null;
  }
}

const SingleHead: React.FC<{
  skinColor: string;
  skinDark: string;
  accentColor: string;
  accentDark: string;
  crownType: CrownType;
  hairStyle: HairStyleType;
  glasses: boolean;
  showEarrings: boolean;
  tilakType: TilakType;
  facialHair: FacialHairType;
  expression: CharacterExpression;
  isSpeaking: boolean;
  frame: number;
  isSideHead?: boolean;
}> = ({
  skinColor,
  skinDark,
  accentColor,
  accentDark,
  crownType,
  hairStyle,
  glasses,
  showEarrings,
  tilakType,
  facialHair,
  expression,
  isSpeaking,
  frame,
  isSideHead = false,
}) => {
  // Natural blink every ~95 frames
  const blinkCycle = frame % 95;
  const eyeScaleY = blinkCycle >= 90 && blinkCycle <= 93 ? 0.12 : 1;

  // Mouth animation when speaking
  const mouthOpen = isSpeaking ? 4 + Math.abs(Math.sin(frame * 0.45)) * 7 : 0;

  // Eyebrow tilt from expression
  const browTilt =
    expression === "angry" || expression === "determined" ? 6 : expression === "shocked" ? -6 : 0;

  const hairColor = facialHair === "white_beard" ? "#CBD5E1" : "#1E293B";

  return (
    <g>
      {/* Ears (+ Golden Earrings only for royal/mythic characters) */}
      {!isSideHead ? (
        <g>
          <polygon points="-50,-22 -64,-16 -60,8 -48,6" fill={skinColor} />
          <polygon points="50,-22 64,-16 60,8 48,6" fill={skinDark} />
          {showEarrings ? (
            <>
              <circle cx="-56" cy="15" r="9" fill="none" stroke={accentColor} strokeWidth="3.5" />
              <circle cx="56" cy="15" r="9" fill="none" stroke={accentColor} strokeWidth="3.5" />
            </>
          ) : null}
        </g>
      ) : null}

      {/* Faceted Head (50/50 Kurzgesagt split light/shadow) */}
      <polygon points="-48,-58 0,-64 0,40 -38,24" fill={skinColor} />
      <polygon points="48,-58 0,-64 0,40 38,24" fill={skinDark} />

      {/* Crown / Hair */}
      {renderCrown(crownType, hairStyle, accentColor, accentDark, hairColor, frame)}

      {/* Tilak */}
      {renderTilak(tilakType, accentColor, frame)}

      {/* Eyebrows */}
      <line
        x1="-34"
        y1={-28 - browTilt * 0.4}
        x2="-10"
        y2={-28 + browTilt * 0.6}
        stroke="#0F172A"
        strokeWidth="5"
        strokeLinecap="round"
      />
      <line
        x1="10"
        y1={-28 + browTilt * 0.6}
        x2="34"
        y2={-28 - browTilt * 0.4}
        stroke="#0F172A"
        strokeWidth="5"
        strokeLinecap="round"
      />

      {/* Anime Cel-Shaded Eyes (lash + iris + specular highlight) */}
      <g transform={`translate(-22, -13) scale(1, ${eyeScaleY})`}>
        <path d="M -12 -2 Q 0 -10 12 -2 Q 11 7 0 8 Q -11 7 -12 -2 Z" fill="#FFFFFF" />
        <circle cx="0" cy="0" r="5.4" fill={expression === "angry" ? "#DC2626" : "#2563EB"} />
        <circle cx="0" cy="0.5" r="2.6" fill="#0F172A" />
        <circle cx="-2.1" cy="-2.2" r="1.8" fill="#FFFFFF" />
        <circle cx="2" cy="2" r="0.9" fill="#FFFFFF" opacity="0.8" />
        <path d="M -13 -2 Q 0 -11 13 -2" fill="none" stroke="#0F172A" strokeWidth="2.8" strokeLinecap="round" />
      </g>
      <g transform={`translate(22, -13) scale(1, ${eyeScaleY})`}>
        <path d="M -12 -2 Q 0 -10 12 -2 Q 11 7 0 8 Q -11 7 -12 -2 Z" fill="#FFFFFF" />
        <circle cx="0" cy="0" r="5.4" fill={expression === "angry" ? "#DC2626" : "#2563EB"} />
        <circle cx="0" cy="0.5" r="2.6" fill="#0F172A" />
        <circle cx="-2.1" cy="-2.2" r="1.8" fill="#FFFFFF" />
        <circle cx="2" cy="2" r="0.9" fill="#FFFFFF" opacity="0.8" />
        <path d="M -13 -2 Q 0 -11 13 -2" fill="none" stroke="#0F172A" strokeWidth="2.8" strokeLinecap="round" />
      </g>

      {/* Optional Glasses */}
      {glasses ? (
        <g stroke="#E2E8F0" strokeWidth="3" fill="none">
          <circle cx="-22" cy="-14" r="14" />
          <circle cx="22" cy="-14" r="14" />
          <line x1="-8" y1="-14" x2="8" y2="-14" />
        </g>
      ) : null}

      {/* Nose */}
      <polygon points="0,-16 -5,4 0,6" fill={skinDark} opacity="0.55" />

      {/* Facial Hair */}
      {renderFacialHair(facialHair, hairColor)}

      {/* Mouth */}
      {isSpeaking ? (
        <ellipse cx="0" cy="17" rx="9" ry={Math.max(3, mouthOpen * 0.8)} fill="#F8FAFC" stroke="#0F172A" strokeWidth="2" />
      ) : expression === "shocked" ? (
        <circle cx="0" cy="17" r="6" fill="#0F172A" stroke="#F8FAFC" strokeWidth="1.5" />
      ) : expression === "smirk" || expression === "wise" ? (
        <path d="M -12 16 Q 0 23 14 14" fill="none" stroke="#F8FAFC" strokeWidth="3" strokeLinecap="round" />
      ) : expression === "angry" ? (
        <path d="M -12 20 Q 0 13 12 20" fill="none" stroke="#FCA5A5" strokeWidth="3" strokeLinecap="round" />
      ) : (
        <path d="M -11 17 Q 0 21 11 17" fill="none" stroke="#E2E8F0" strokeWidth="2.8" strokeLinecap="round" />
      )}
    </g>
  );
};

export const VectorCharacter: React.FC<{
  spec: VectorCharacterSpec;
  pacing: PacingState;
  x: number;
  y: number;
}> = ({ spec, pacing, x, y }) => {
  const { frame, enter } = pacing;
  const skin = spec.skinColor || "#3B82F6";
  const skinDark = darkenHex(skin, 0.72);
  const outfit = spec.outfitColor || "#1E3A8A";
  const outfitDark = darkenHex(outfit, 0.68);
  const accent = spec.accentColor || "#F59E0B";
  const accentDark = darkenHex(accent, 0.74);

  const headCount = spec.headCount || 1;
  const crownType: CrownType = spec.crownType || "none";
  const hairStyle: HairStyleType = spec.hairStyle || "default";
  const glasses = Boolean(spec.glasses);
  const tilakType: TilakType = spec.tilakType || "none";
  const facialHair: FacialHairType = spec.facialHair || "none";
  const expression: CharacterExpression = spec.expression || "calm";
  const robeStyle: RobeStyle = spec.robeStyle || "modern_suit";
  const isMythicRoyal =
    robeStyle === "royal_cloak" ||
    robeStyle === "tiger_skin" ||
    crownType === "kirit_mukut" ||
    crownType === "three_tier_gold" ||
    crownType === "jata_crescent";
  const prop: CharacterProp = spec.prop || "none";
  const pose = spec.pose || "standing";

  const scale = spec.scale ?? 1.0;
  const bobY = pose === "floating" || pose === "meditating" ? Math.sin(frame * 0.08) * 10 : Math.sin(frame * 0.06) * 3;
  const slideY = interpolate(enter, [0, 1], [65, 0]);
  const armRaise = pose === "arms_raised" ? -38 : pose === "pointing" ? -18 : 0;

  return (
    <g transform={`translate(${x}, ${y + bobY + slideY}) scale(${scale})`}>
      {/* Subtle Divine Aura Behind Character */}
      <circle cx="0" cy="-60" r="145" fill={accent} opacity={0.11 + Math.sin(frame * 0.1) * 0.03} />

      {/* Neck */}
      <polygon points="-22,30 0,30 0,72 -28,72" fill={skin} />
      <polygon points="22,30 0,30 0,72 28,72" fill={skinDark} />

      {/* Shoulders & Torso / Cloak (50/50 split shading) */}
      <g>
        <polygon points="-28,68 0,64 0,430 -150,430 -116,96" fill={outfit} />
        <polygon points="28,68 0,64 0,430 150,430 116,96" fill={outfitDark} />

        {/* Era-appropriate neckline & outfit details */}
        {robeStyle === "modern_suit" ? (
          <g>
            {/* White shirt V-neck, tie, and blazer lapels */}
            <polygon points="-24,68 24,68 0,152" fill="#F8FAFC" />
            <polygon points="-6,76 6,76 8,142 0,152 -8,142" fill={accent} />
            <polygon points="-28,68 -52,102 -12,152 -24,68" fill={darkenHex(outfit, 0.58)} />
            <polygon points="28,68 52,102 12,152 24,68" fill={darkenHex(outfit, 0.48)} />
          </g>
        ) : robeStyle === "sage_dhoti" ? (
          <g>
            <path d="M -86 92 L 62 240" stroke={accent} strokeWidth="22" strokeLinecap="round" opacity="0.9" />
          </g>
        ) : robeStyle === "armor" ? (
          <g>
            <polygon points="-68,94 68,94 46,210 -46,210" fill={accent} opacity="0.28" stroke={accent} strokeWidth="3" />
          </g>
        ) : (
          <g>
            <path d="M -116 96 L -28 68 L 28 68 L 116 96" fill="none" stroke={accent} strokeWidth="6" strokeLinejoin="round" />
            <path d="M -32 72 Q 0 112 32 72" fill="none" stroke={accent} strokeWidth="5" />
          </g>
        )}

        {/* Vertical Robe Folds */}
        {robeStyle === "royal_cloak" ? (
          <g opacity="0.55">
            <line x1="-68" y1="110" x2="-82" y2="330" stroke={accent} strokeWidth="2.5" strokeDasharray="8 10" />
            <line x1="68" y1="110" x2="82" y2="330" stroke={accent} strokeWidth="2.5" strokeDasharray="8 10" />
            <line x1="-34" y1="112" x2="-40" y2="330" stroke={outfitDark} strokeWidth="4" />
            <line x1="34" y1="112" x2="40" y2="330" stroke={darkenHex(outfitDark, 0.75)} strokeWidth="4" />
          </g>
        ) : robeStyle === "tiger_skin" ? (
          <g opacity="0.65">
            {[-50, -15, 25, 55].map((tx, idx) => (
              <ellipse key={idx} cx={tx} cy={150 + (idx % 2) * 45} rx="14" ry="8" fill="#1E293B" />
            ))}
          </g>
        ) : null}

        {/* Left & Right Arms (cuffs only on royal/armor) */}
        <g transform={`translate(-108, 110) rotate(${armRaise})`}>
          <rect x="-18" y="0" width="32" height="125" rx="14" fill={robeStyle === "modern_suit" ? outfit : skin} />
          {isMythicRoyal ? <rect x="-20" y="96" width="36" height="12" rx="4" fill={accent} /> : null}
          {robeStyle === "modern_suit" ? <circle cx="-2" cy="128" r="13" fill={skin} /> : null}
        </g>
        <g transform={`translate(108, 110) rotate(${-armRaise})`}>
          <rect x="-14" y="0" width="32" height="125" rx="14" fill={robeStyle === "modern_suit" ? outfitDark : skinDark} />
          {isMythicRoyal ? <rect x="-16" y="96" width="36" height="12" rx="4" fill={accentDark} /> : null}
          {robeStyle === "modern_suit" ? <circle cx="2" cy="128" r="13" fill={skinDark} /> : null}
        </g>
      </g>

      {/* Prop */}
      {renderProp(prop, accent, frame)}

      {/* Multi-Head Support (1, 3, or 4 heads like Lord Brahma) */}
      {headCount >= 3 ? (
        <g>
          <g transform="translate(-76, 8) scale(0.76)">
            <SingleHead
              skinColor={skin}
              skinDark={skinDark}
              accentColor={accent}
              accentDark={accentDark}
              crownType={crownType}
              hairStyle={hairStyle}
              glasses={glasses}
              showEarrings={isMythicRoyal}
              tilakType={tilakType}
              facialHair={facialHair}
              expression={expression}
              isSpeaking={false}
              frame={frame}
              isSideHead
            />
          </g>
          <g transform="translate(76, 8) scale(0.76)">
            <SingleHead
              skinColor={skin}
              skinDark={skinDark}
              accentColor={accent}
              accentDark={accentDark}
              crownType={crownType}
              hairStyle={hairStyle}
              glasses={glasses}
              showEarrings={isMythicRoyal}
              tilakType={tilakType}
              facialHair={facialHair}
              expression={expression}
              isSpeaking={false}
              frame={frame}
              isSideHead
            />
          </g>
        </g>
      ) : null}

      {/* Center / Primary Head */}
      <SingleHead
        skinColor={skin}
        skinDark={skinDark}
        accentColor={accent}
        accentDark={accentDark}
        crownType={crownType}
        hairStyle={hairStyle}
        glasses={glasses}
        showEarrings={isMythicRoyal}
        tilakType={tilakType}
        facialHair={facialHair}
        expression={expression}
        isSpeaking={Boolean(spec.isSpeaking)}
        frame={frame}
      />
    </g>
  );
};
