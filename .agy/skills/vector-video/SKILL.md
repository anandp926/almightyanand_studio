---
name: "vector-video"
description: >
  CPU-safe 2D/3D vector motion rendering mode (VectorMotionShort) for 9:16
  YouTube Shorts & Instagram Reels (1080x1920, 30fps) covering mythology,
  psychology, and mystery topics.
---

# Vector Video (`vector_motion`) Skill

## Activation

- **Config**: Set `"active": "vector_motion"` in `configs/visual_style.json`, or set `VISUAL_STYLE=vector_motion` / `RENDER_STYLE=vector_motion` with `RENDER_ENGINE=remotion`.
- **Auto-trigger**: `agents/remotion_renderer.py` also selects `VectorMotionShort` automatically when any `shot_card` sets `template` to `mythology_parallax` or `mind_isometric`.
- **CPU-Safe Rendering**: Uses layered inline `<svg>` and CSS 3D `perspective` / `rotateX` / `rotateY` transforms (no WebGL, no CSS `@keyframes`) driven strictly by `useCurrentFrame()`, `interpolate()`, and `spring()`.

## Safe-Zone Rules (1080x1920, 30fps)

| Zone | Coordinates / Band | Purpose |
| :--- | :--- | :--- |
| **Top Header** | `y: 100px – 320px` | Role badge, `@handle`, and main `overlayText` |
| **Upper-Third Kinetic** | `y = 18% – 30%` (`345px – 576px`) | `keywordPop` vector badge and animated `statValue` counter |
| **Focal Vector Stage** | `y: 540px – 1390px` (right-biased) | `MythologyParallaxScene` or `MindIsometricScene` |
| **Host PNG Clear Zone** | Lower-left (`x < 440px, y > 1250px`) | Kept uncluttered for `assets/character/` overlay |
| **Caption Band** | `y = 78% – 81%` (`bottom: 360px`, `MarginV=360`) | Burnt-in Hinglish word-pop captions |

## `inputProps` Schema (`VectorMotionProps`)

```json
{
  "title": "Hidden Temple Mystery",
  "handle": "@almightyanand",
  "pillar": "mythology",
  "audioSrc": "job_id/mix.mp3",
  "palette": {
    "accent": "#F59E0B",
    "accentSecondary": "#EF4444"
  },
  "beatTimings": {
    "hook": [0.0],
    "build": [2.2],
    "reveal": [6.5],
    "cta": [11.0],
    "whoosh": [2.05, 6.35, 10.85],
    "hit": [6.5]
  },
  "scenes": [
    {
      "durationInFrames": 66,
      "role": "hook",
      "template": "mythology_parallax",
      "badgeText": "MYSTERY",
      "overlayText": "700 SAAL PURANA RAAZ",
      "keywordPop": "ZERO GRAVITY?",
      "statValue": 700,
      "statLabel": "YEARS OLD",
      "statSuffix": "+",
      "motifTag": "SANATANA ARCHIVE",
      "sfx": "whoosh",
      "captionChunks": [
        { "startFrame": 0, "endFrame": 66, "text": "Kya aapko pata hai is mandir ka raaz?" }
      ]
    },
    {
      "durationInFrames": 90,
      "role": "reveal",
      "template": "mind_isometric",
      "badgeText": "PSYCHOLOGY",
      "overlayText": "BRAIN PAR ASAR",
      "keywordPop": "DOPAMINE LOOP",
      "nodeLabels": ["CORE", "FOCUS", "MEMORY", "TRIGGER", "HABIT"],
      "sfx": "hit",
      "captionChunks": []
    }
  ]
}
```

## Retention & Pacing Mandates

- Every scene shifts visual state every **1.5s (45 frames)** via `microBeatSpring` (alternating 3D tilt, parallax shift, or active neural node highlight).
- `reveal` roles and `hit` beat markers trigger damped screen-shake and impact flash frames.
- `strokeDashoffset` draw-on animates all primary SVG paths over the first 36 frames of each scene.
