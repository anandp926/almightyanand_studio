import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { BeatRole, CameraMotion } from "./types";

export interface PacingState {
  frame: number;
  fps: number;
  /** Spring entrance 0 -> 1 at scene start */
  enter: number;
  /** Continuous camera push-in / pull-out scale */
  cameraScale: number;
  /** Horizontal camera pan in px */
  cameraPanX: number;
  /** CSS 3D perspective tilt in degrees */
  tiltX: number;
  tiltY: number;
  /** 1.5s (45-frame) micro-beat index (0, 1, 2, ...) */
  microBeatIndex: number;
  /** Smooth 0 -> 1 spring triggered on every 1.5s micro-beat */
  microBeatSpring: number;
  /** SVG strokeDashoffset normalized multiplier (1 -> 0 draw-on) */
  drawOffsetRatio: number;
  /** Deterministic damped screen-shake offset in px */
  shakeX: number;
  shakeY: number;
  /** 0..1 flash/glow intensity on impact beats */
  impactFlash: number;
}

const MICRO_BEAT_FRAMES = 45; // 1.5s at 30fps

export function usePacingMotion(
  durationInFrames: number,
  role: BeatRole,
  framesSinceHit: number | null,
  cameraMotion?: CameraMotion
): PacingState {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const enter = spring({
    frame,
    fps,
    config: { damping: 13, stiffness: 155, mass: 0.75 },
  });

  // Camera scale & pan driven by cameraMotion preset (defaulting by role)
  const dur = Math.max(1, durationInFrames);
  let cameraScale = 1.0;
  let cameraPanX = 0;
  if (cameraMotion === "slow_pull_out") {
    cameraScale = interpolate(frame, [0, dur], [1.13, 1.0], { extrapolateRight: "clamp" });
  } else if (cameraMotion === "parallax_pan_left") {
    cameraScale = interpolate(frame, [0, dur], [1.05, 1.09], { extrapolateRight: "clamp" });
    cameraPanX = interpolate(frame, [0, dur], [24, -24], { extrapolateRight: "clamp" });
  } else if (cameraMotion === "shake_zoom") {
    cameraScale = interpolate(frame, [0, dur], [1.02, 1.15], { extrapolateRight: "clamp" });
  } else {
    const targetScale = role === "hook" || role === "reveal" ? 1.12 : 1.07;
    cameraScale = interpolate(frame, [0, dur], [1.0, targetScale], { extrapolateRight: "clamp" });
  }

  // 1.5-second (45 frame) micro-beat state shift
  const microBeatIndex = Math.floor(frame / MICRO_BEAT_FRAMES);
  const frameInMicroBeat = frame % MICRO_BEAT_FRAMES;
  const microBeatSpring = spring({
    frame: frameInMicroBeat,
    fps,
    config: { damping: 14, stiffness: 140, mass: 0.8 },
  });

  // Subtle alternating 3D camera drift that shifts every 1.5s
  const dir = microBeatIndex % 2 === 0 ? 1 : -1;
  const tiltX = interpolate(microBeatSpring, [0, 1], [dir * 1.4, -dir * 1.4]) + Math.sin(frame * 0.04) * 0.8;
  const tiltY = interpolate(microBeatSpring, [0, 1], [-dir * 2.2, dir * 2.2]) + Math.cos(frame * 0.035) * 1.0;

  // SVG strokeDashoffset draw-on over first 36 frames
  const drawOffsetRatio = interpolate(frame, [0, 36], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  // Screen-shake & impact flash on reveal start or explicit hit marker
  const hitAge =
    framesSinceHit !== null && framesSinceHit >= 0
      ? framesSinceHit
      : role === "reveal"
        ? frame
        : role === "hook" && frame < 12
          ? frame
          : 999;

  const shakeDecay = hitAge < 16 ? Math.pow(1 - hitAge / 16, 2) : 0;
  const amp = role === "reveal" ? 14 : 9;
  const shakeX = shakeDecay * amp * Math.sin(hitAge * 2.7);
  const shakeY = shakeDecay * amp * Math.cos(hitAge * 3.3);
  const impactFlash = hitAge < 12 ? interpolate(hitAge, [0, 12], [0.85, 0], { extrapolateRight: "clamp" }) : 0;

  return {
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
    shakeX,
    shakeY,
    impactFlash,
  };
}
