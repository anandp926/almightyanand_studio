import React from "react";
import { AbsoluteFill, interpolate } from "remotion";
import { PacingState } from "./pacing";
import { LlmVectorSceneSpec, VectorPalette } from "./types";

function sanitizeSvgFragment(raw: string): string {
  if (!raw) return "";
  // Strip any script tags or inline event handlers
  return raw
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "")
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .trim();
}

export const LlmVectorScene: React.FC<{
  llmSpec: LlmVectorSceneSpec;
  palette: VectorPalette;
  pacing: PacingState;
}> = ({ llmSpec, palette, pacing }) => {
  const { frame, enter, cameraScale, cameraPanX, tiltX, tiltY, microBeatIndex, microBeatSpring, impactFlash } = pacing;

  const skyTop = llmSpec.skyTop || palette.bgPrimary || "#0F172A";
  const skyBottom = llmSpec.skyBottom || palette.bgSecondary || "#1E293B";
  const accent = llmSpec.accent || palette.accent || "#F59E0B";

  const dir = microBeatIndex % 2 === 0 ? 1 : -1;
  const beatShift = interpolate(microBeatSpring, [0, 1], [0, dir * 14]);
  const farX = interpolate(frame, [0, 180], [-14, 14]) + beatShift * 0.35;
  const midX = interpolate(frame, [0, 180], [-24, 24]) + beatShift * 0.75;
  const nearX = interpolate(frame, [0, 180], [-40, 40]) + beatShift * 1.25;

  // Subtle autonomous motion on the subject and foreground layers
  const subjectBobY = Math.sin(frame * 0.07) * 8 + interpolate(enter, [0, 1], [42, 0]);
  const subjectScale = 1 + Math.sin(frame * 0.05) * 0.015;
  const fgDriftY = Math.cos(frame * 0.06) * 6;

  const bgHtml = sanitizeSvgFragment(llmSpec.bgSvg || "");
  const subjectHtml = sanitizeSvgFragment(llmSpec.subjectSvg || "");
  const fgHtml = sanitizeSvgFragment(llmSpec.fgSvg || "");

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
        {/* FAR LAYER: LLM Background SVG */}
        <div style={{ position: "absolute", inset: 0, transform: `translate3d(${farX}px, 0px, -80px)` }}>
          <svg width="1080" height="1920" viewBox="0 0 1080 1920">
            <g dangerouslySetInnerHTML={{ __html: bgHtml }} />
          </svg>
        </div>

        {/* MID LAYER: LLM Subject / Characters / Focal Props SVG */}
        <div
          style={{
            position: "absolute",
            inset: 0,
            transform: `translate3d(${midX}px, ${subjectBobY}px, 0px) scale(${subjectScale})`,
          }}
        >
          <svg width="1080" height="1920" viewBox="0 0 1080 1920">
            <g dangerouslySetInnerHTML={{ __html: subjectHtml }} />
          </svg>
        </div>

        {/* NEAR LAYER: LLM Foreground / Lighting / Particles SVG */}
        {fgHtml ? (
          <div style={{ position: "absolute", inset: 0, transform: `translate3d(${nearX}px, ${fgDriftY}px, 60px)` }}>
            <svg width="1080" height="1920" viewBox="0 0 1080 1920">
              <g dangerouslySetInnerHTML={{ __html: fgHtml }} />
            </svg>
          </div>
        ) : null}
      </AbsoluteFill>

      {/* Optional Interactive Progress / Clue Pill (top-right under handle) */}
      {llmSpec.progressLabel ? (
        <div
          style={{
            position: "absolute",
            top: 262,
            right: 64,
            padding: "6px 16px",
            borderRadius: 999,
            background: "rgba(15, 23, 42, 0.82)",
            border: `1.5px solid ${accent}`,
            color: accent,
            fontFamily: "system-ui, -apple-system, sans-serif",
            fontWeight: 800,
            fontSize: 18,
            letterSpacing: 1.4,
          }}
        >
          {llmSpec.progressLabel}
        </div>
      ) : null}

      {impactFlash > 0.01 ? (
        <AbsoluteFill style={{ backgroundColor: accent, opacity: impactFlash * 0.22, pointerEvents: "none" }} />
      ) : null}
    </AbsoluteFill>
  );
};
