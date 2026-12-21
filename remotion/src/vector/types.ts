import { CaptionChunk } from "../ViralShort";

export type BeatRole = "hook" | "build" | "reveal" | "cta";
export type VectorTemplate = "mythology_parallax" | "mind_isometric" | "dynamic_vector" | "llm_vector";
export type SfxKind = "whoosh" | "hit" | "none";
export type CameraMotion = "push_in" | "parallax_pan_left" | "shake_zoom" | "slow_pull_out";
export type MythologySvgElement =
  | "temple_flag_reverse_wind"
  | "kalinga_shikhara_draw"
  | "chakra_aura_glow"
  | "temple_silhouette_glow";

export type CrownType =
  | "none"
  | "kirit_mukut"
  | "jata_crescent"
  | "three_tier_gold"
  | "sage_bun"
  | "halo_sun"
  | "helmet";

export type TilakType = "none" | "tripundra" | "urdhva_pundra" | "bindi" | "third_eye";
export type FacialHairType = "none" | "white_beard" | "dark_beard" | "mustache";
export type CharacterExpression = "calm" | "angry" | "shocked" | "determined" | "smirk" | "wise";
export type RobeStyle = "royal_cloak" | "tiger_skin" | "sage_dhoti" | "modern_suit" | "armor";
export type CharacterProp =
  | "none"
  | "trishul"
  | "chakra"
  | "lotus"
  | "veena"
  | "bow"
  | "scroll"
  | "fire_orb"
  | "brain_glow"
  | "coin_stack";
export type CharacterPose = "standing" | "floating" | "meditating" | "pointing" | "arms_raised";
export type CharacterPosition = "center" | "left" | "right";
export type HairStyleType = "default" | "bun" | "short_parted" | "long_wavy" | "bald";

export interface VectorCharacterSpec {
  name: string;
  role?: "deity" | "sage" | "warrior" | "human" | "spirit" | "abstract_avatar";
  skinColor: string;
  outfitColor: string;
  accentColor: string;
  crownType?: CrownType;
  hairStyle?: HairStyleType;
  glasses?: boolean;
  headCount?: 1 | 3 | 4;
  tilakType?: TilakType;
  facialHair?: FacialHairType;
  expression?: CharacterExpression;
  robeStyle?: RobeStyle;
  prop?: CharacterProp;
  pose?: CharacterPose;
  position?: CharacterPosition;
  scale?: number;
  isSpeaking?: boolean;
}

export type BackdropType =
  | "cosmic_mountains"
  | "fire_pillar"
  | "temple_courtyard"
  | "celestial_palace"
  | "ocean_waves"
  | "neural_grid"
  | "city_skyline"
  | "forest_night";

export type LightingElementType =
  | "none"
  | "fire_pillar_left"
  | "sun_halo"
  | "lightning_bolt"
  | "moon_glow"
  | "divine_portal";

export type ParticleType = "none" | "embers" | "stars" | "lotus_petals" | "rain" | "data_nodes";

export type FocalObjectType =
  | "none"
  | "lingam_of_fire"
  | "chakra_wheel"
  | "scales_of_karma"
  | "ancient_scroll"
  | "brain_network";

export interface VectorEnvironmentSpec {
  skyTop?: string;
  skyBottom?: string;
  backdrop?: BackdropType;
  lightingElement?: LightingElementType;
  particles?: ParticleType;
  focalObject?: FocalObjectType;
}

export interface LlmVectorSceneSpec {
  skyTop?: string;
  skyBottom?: string;
  accent?: string;
  bgSvg: string;
  subjectSvg: string;
  fgSvg?: string;
  progressLabel?: string;
}

export interface DynamicVectorSceneSpec {
  environment: VectorEnvironmentSpec;
  characters: VectorCharacterSpec[];
}

export interface VectorPalette {
  bgPrimary: string;
  bgSecondary: string;
  accent: string;
  accentSecondary: string;
  textPrimary: string;
  glow: string;
}

export interface BeatMarker {
  /** Timestamp in seconds from the start of the video */
  timeSec: number;
  role: BeatRole;
  sfx?: SfxKind;
  intensity?: number;
}

export interface VectorSceneItem {
  id?: string;
  durationInFrames: number;
  role: BeatRole;
  template: VectorTemplate;
  badgeText: string;
  overlayText: string;
  /** Upper-third kinetic keyword or fact callout (y = 18%..30%) */
  keywordPop?: string;
  /** Optional animated stat counter in upper-third */
  statValue?: number;
  statLabel?: string;
  statSuffix?: string;
  /** Optional upperBadge object ({ label, stat }) */
  upperBadge?: { label: string; stat: string };
  /** Camera motion preset */
  cameraMotion?: CameraMotion;
  /** Specific SVG focal element for MythologyParallaxScene */
  svgElement?: MythologySvgElement;
  /** Scene-level SFX trigger ("whoosh" on cut, "hit" on reveal) */
  sfx?: SfxKind;
  /** Optional custom node/pathway labels for MindIsometricScene */
  nodeLabels?: string[];
  /** Optional subtitle/sanskrit/motif tag for MythologyParallaxScene */
  motifTag?: string;
  /** Optional per-scene cinematic artwork or B-roll video path (Hybrid Movie Mode) */
  bgMediaSrc?: string;
  isVideo?: boolean;
  /** Optional per-scene palette override */
  palette?: Partial<VectorPalette>;
  /** Shot framing preset */
  shotType?: "character_medium" | "two_shot" | "object_closeup" | "split_reveal" | string;
  /** LLM-generated dynamic vector scene & character specification */
  sceneSpec?: DynamicVectorSceneSpec;
  /** 100% LLM-authored 3-layer SVG scene (zero hardcoded presets) */
  llmSpec?: LlmVectorSceneSpec;
  captionChunks: CaptionChunk[];
}

export interface VectorMotionProps {
  videoId?: string;
  title: string;
  handle: string;
  pillar: "mythology" | "mythic" | "psychology" | "mystery" | string;
  audioSrc: string;
  palette?: Partial<VectorPalette>;
  /** Optional host PNG overlay in lower-left safe zone */
  hostOverlay?: {
    enabled: boolean;
    position?: "bottom-left" | string;
    poseSrc?: string;
  };
  /** Beat markers in seconds for screen-shake, flash, and reveal triggers */
  beatTimings?: {
    hook?: number[];
    build?: number[];
    reveal?: number[];
    cta?: number[];
    whoosh?: number[];
    hit?: number[];
  };
  beatMarkers?: BeatMarker[];
  scenes: VectorSceneItem[];
}

export const PILLAR_PALETTES: Record<string, VectorPalette> = {
  mythology: {
    bgPrimary: "#140A05",
    bgSecondary: "#2B1408",
    accent: "#F59E0B",
    accentSecondary: "#EF4444",
    textPrimary: "#FFFBEB",
    glow: "rgba(245, 158, 11, 0.45)",
  },
  mythic: {
    bgPrimary: "#140A05",
    bgSecondary: "#2B1408",
    accent: "#F59E0B",
    accentSecondary: "#EF4444",
    textPrimary: "#FFFBEB",
    glow: "rgba(245, 158, 11, 0.45)",
  },
  psychology: {
    bgPrimary: "#060B19",
    bgSecondary: "#0F1D3A",
    accent: "#38BDF8",
    accentSecondary: "#A855F7",
    textPrimary: "#F8FAFC",
    glow: "rgba(56, 189, 248, 0.45)",
  },
  mystery: {
    bgPrimary: "#070612",
    bgSecondary: "#17112E",
    accent: "#10B981",
    accentSecondary: "#F43F5E",
    textPrimary: "#F1F5F9",
    glow: "rgba(16, 185, 129, 0.42)",
  },
};

export function resolvePalette(
  pillar: string,
  rootPalette?: Partial<VectorPalette>,
  scenePalette?: Partial<VectorPalette>
): VectorPalette {
  const base = PILLAR_PALETTES[pillar.toLowerCase()] || PILLAR_PALETTES.psychology;
  return {
    ...base,
    ...(rootPalette || {}),
    ...(scenePalette || {}),
  };
}
