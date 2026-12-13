#!/usr/bin/env python3
"""
studio_config.py — Dynamic studio configuration and self-healing prompt rules.

Replaces static constants with JSON configs that agents can read and update
at runtime when failures or performance trends are detected.
"""

import json
import logging
from pathlib import Path
from typing import Any, Dict, List

from agents.settings import STUDIO_ROOT

log = logging.getLogger("studio_config")

STUDIO_CONFIG_PATH = STUDIO_ROOT / "configs" / "studio_config.json"
PROMPT_RULES_PATH = STUDIO_ROOT / "configs" / "prompt_rules.json"

DEFAULT_STUDIO_CONFIG: Dict[str, Any] = {
    "handle": "@almightyanand",
    "llm_model": "openai/gpt-oss-120b",
    "groq_fallback_model": "openai/gpt-oss-20b",
    "zoom_amount": 0.06,
    "caption_color": "#FFE500",
    "qa": {"min_distinct_scenes": 5, "min_subtitles": 5, "min_audio_mean_db": -45.0},
}


def load_studio_config(path: Path = STUDIO_CONFIG_PATH) -> Dict[str, Any]:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        if isinstance(data, dict):
            return {**DEFAULT_STUDIO_CONFIG, **data}
    except Exception:
        pass
    return dict(DEFAULT_STUDIO_CONFIG)


def update_studio_config(patch: Dict[str, Any], path: Path = STUDIO_CONFIG_PATH) -> Dict[str, Any]:
    cfg = load_studio_config(path)
    cfg.update(patch)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(cfg, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    return cfg


def load_prompt_rules(path: Path = PROMPT_RULES_PATH) -> List[str]:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        rules = data.get("learned_rules") or []
        return [str(r).strip() for r in rules if str(r).strip()]
    except Exception:
        return []


def record_prompt_failure(reason: str, path: Path = PROMPT_RULES_PATH) -> None:
    """Log a script/QA failure and promote recurring patterns into learned_rules."""
    try:
        data = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
    except Exception:
        data = {}
    counts = data.setdefault("failure_counts", {})
    rules = data.setdefault("learned_rules", [])

    key = "roman_hindi_tts" if "Devanagari" in reason or "tts_text" in reason else (
        "verbatim_quote" if "source_quote" in reason or "verbatim" in reason else "grounding_other"
    )
    counts[key] = int(counts.get(key, 0)) + 1

    rule_map = {
        "roman_hindi_tts": "Double-check tts_text: translate 100% of Hindi words to Devanagari, keeping only English nouns/brands in Latin.",
        "verbatim_quote": "Every source_quote in claims_used MUST be copied character-for-character from SOURCE MATERIAL with zero paraphrasing.",
    }
    candidate = rule_map.get(key)
    if candidate and counts[key] >= 2 and candidate not in rules:
        rules.append(candidate)
        data["learned_rules"] = rules[-8:]
        log.info(f"🧠 Self-healed prompt_rules.json with new rule for '{key}'")

    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
