#!/usr/bin/env python3
"""
vector_art_director.py — 100% Story-Driven 3-Layer SVG Art Director

Given a script's `character_bible` and per-scene `choreography` / `shot_type`,
calls the LLM to generate custom 3-layer vector SVG artwork (`bgSvg`, `subjectSvg`,
`fgSvg`) for every scene—with zero hardcoded character or backdrop presets.
"""

import json
import logging
import re
from typing import List, Optional

log = logging.getLogger("vector_art_director")

_SVG_SHAPE_RE = re.compile(r"<(?:path|circle|rect|polygon|ellipse|line|polyline|g)\b", re.IGNORECASE)
_OUTER_SVG_RE = re.compile(r"^\s*<svg\b[^>]*>([\s\S]*)</svg>\s*$", re.IGNORECASE)


def _clean_svg_fragment(raw: str) -> str:
    """Strip outer <svg> wrapper and unsafe script/event attributes, returning inner SVG elements."""
    s = (raw or "").strip()
    m = _OUTER_SVG_RE.match(s)
    if m:
        s = m.group(1).strip()
    s = re.sub(r"<script[\s\S]*?>[\s\S]*?</script>", "", s, flags=re.IGNORECASE)
    s = re.sub(r"\son\w+\s*=\s*(\"[^\"]*\"|'[^']*'|[^\s>]+)", "", s, flags=re.IGNORECASE)
    return s.strip()


def _count_svg_shapes(fragment: str) -> int:
    return len(_SVG_SHAPE_RE.findall(fragment or ""))


def _is_valid_svg_fragment(fragment: str, min_shapes: int = 1) -> bool:
    return bool(fragment and _count_svg_shapes(fragment) >= min_shapes)


def _build_scene_art_prompt(
    title: str,
    category: str,
    character_bible: list,
    cards_batch: List[dict],
) -> str:
    bible_json = json.dumps(character_bible or [], ensure_ascii=False, indent=2)
    scenes_summary = [
        {
            "shot_index": c.get("shot_index"),
            "role": c.get("role"),
            "shot_type": c.get("shot_type", "character_medium"),
            "overlay_text": c.get("overlay_text"),
            "narration_cue": c.get("narration_cue"),
            "visual_prompt": c.get("visual_prompt"),
            "choreography": c.get("choreography", ""),
            "interactive_label": c.get("interactive_label", ""),
        }
        for c in cards_batch
    ]
    return f"""You are a Kurzgesagt / flat-vector 2.5D art director for a 1080x1920 vertical YouTube Short.
VIDEO TITLE: {title}
PILLAR: {category}

CHARACTER BIBLE (keep every character's colors, hair, eyewear, era-accurate outfit, and props 100% consistent across all scenes):
{bible_json}

SCENES TO ILLUSTRATE:
{json.dumps(scenes_summary, ensure_ascii=False, indent=2)}

DESIGN RULES (CRITICAL):
1. Canvas is 1080x1920. Keep y=0..380 clear (top header) and y=1440..1920 clear (bottom captions). Main focal subject/characters live in y=420..1400.
2. NEVER float a mid-torso rectangle in empty space: ground characters behind a foreground desk, horizon ridge, podium, water, or full-bleed framing.
3. Era-accurate outfits & details ONLY (no royal cloaks/gold earrings on modern scientists/people; only include crowns/tilaks/jewelry if the story/character_bible calls for it).
4. Vary shot framing according to `shot_type` (`object_closeup`, `two_shot`, `character_medium`, `split_reveal`).
5. Style: rich Kurzgesagt / flat-vector 2.5D illustration with 50/50 split light/shadow shading, layered silhouettes, glowing accents, and crisp contrast. NEVER draw a single bare rectangle, oval, or stick figure.
6. Layer density (REQUIRED):
   - `bgSvg`: 5-10 shapes (atmospheric glow/halo, distant mountain/city/temple/cosmos silhouettes, horizon layers).
   - `subjectSvg`: 8-18 shapes (detailed multi-part characters, architecture, or story objects with split shading and grounded base).
   - `fgSvg`: 4-8 shapes (foreground framing silhouettes, floating embers/stars/particles, light beams).
7. Return ONLY raw inner SVG elements (e.g. `<g>...</g><path .../>`) WITHOUT an outer `<svg>` tag. No `<script>` tags.

Return valid JSON:
{{
  "scenes": [
    {{
      "shot_index": 1,
      "skyTop": "#hex",
      "skyBottom": "#hex",
      "accent": "#hex",
      "cameraMotion": "push_in" | "parallax_pan_left" | "shake_zoom" | "slow_pull_out",
      "progressLabel": "short interactive pill e.g. CLUE 1/6 or empty string",
      "bgSvg": "<g>...</g>",
      "subjectSvg": "<g>...</g>",
      "fgSvg": "<g>...</g>"
    }}
  ]
}}"""


def enrich_shot_cards_with_svg(
    script_data: dict,
    shot_cards: List[dict],
    batch_size: int = 1,
) -> List[dict]:
    """
    Generate 100% story-driven 3-layer SVG specs (`llm_spec`) for each shot card
    using the studio's LLM router, enforcing minimum visual density per layer.
    """
    if not shot_cards:
        return shot_cards
    if all(isinstance(c.get("llm_spec"), dict) and _is_valid_svg_fragment(c["llm_spec"].get("subjectSvg", ""), min_shapes=6) for c in shot_cards):
        return shot_cards

    from agents.script_director import ScriptDirector

    director = ScriptDirector(dry_run=False)
    title = script_data.get("title", "Untitled Short")
    category = script_data.get("category", "mystery")
    character_bible = script_data.get("character_bible") or []

    by_index = {}
    for start in range(0, len(shot_cards), batch_size):
        batch = shot_cards[start : start + batch_size]
        base_prompt = _build_scene_art_prompt(title, category, character_bible, batch)
        feedback = ""
        for attempt in range(1, 3):
            prompt = base_prompt if not feedback else f"{base_prompt}\n\nPREVIOUS ATTEMPT REJECTED: {feedback}"
            try:
                res = director.call_live_llm(prompt)
                items = res.get("scenes") or []
                valid_batch = True
                for item in items:
                    idx = item.get("shot_index")
                    if idx is None:
                        continue
                    subj = _clean_svg_fragment(item.get("subjectSvg", ""))
                    bg = _clean_svg_fragment(item.get("bgSvg", ""))
                    if _count_svg_shapes(subj) < 6 or _count_svg_shapes(bg) < 3:
                        valid_batch = False
                        feedback = (
                            f"Scene {idx} was too sparse (subjectSvg={_count_svg_shapes(subj)} shapes, "
                            f"bgSvg={_count_svg_shapes(bg)} shapes). Draw rich multi-part Kurzgesagt-style "
                            f"illustrations with at least 8 shapes in subjectSvg and 5 shapes in bgSvg."
                        )
                    by_index[int(idx)] = item
                if valid_batch and items:
                    break
            except Exception as e:
                log.warning(f"⚠️ VectorArtDirector batch {start+1} attempt {attempt} failed ({e}).")

    enriched = 0
    for i, card in enumerate(shot_cards, 1):
        idx = int(card.get("shot_index") or i)
        art = by_index.get(idx)
        if not art:
            continue
        bg = _clean_svg_fragment(art.get("bgSvg", ""))
        subj = _clean_svg_fragment(art.get("subjectSvg", ""))
        fg = _clean_svg_fragment(art.get("fgSvg", ""))
        if _is_valid_svg_fragment(subj) or _is_valid_svg_fragment(bg):
            card["template"] = "llm_vector"
            if art.get("cameraMotion"):
                card["camera_motion"] = str(art["cameraMotion"])
            card["llm_spec"] = {
                "skyTop": str(art.get("skyTop") or "#0F172A"),
                "skyBottom": str(art.get("skyBottom") or "#1E293B"),
                "accent": str(art.get("accent") or "#F59E0B"),
                "bgSvg": bg,
                "subjectSvg": subj,
                "fgSvg": fg,
                "progressLabel": str(art.get("progressLabel") or card.get("interactive_label") or "").strip(),
            }
            enriched += 1

    log.info(f"🎨 VectorArtDirector generated custom 3-layer SVGs for {enriched}/{len(shot_cards)} scenes.")
    return shot_cards
