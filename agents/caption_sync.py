#!/usr/bin/env python3
"""
caption_sync.py — Word-level caption timestamp alignment via Groq Whisper.

Uses Groq's `whisper-large-v3-turbo` (`verbose_json` + `word` granularities)
to align spoken captions to exact millisecond word timings for Remotion
CapCut-style word-pop captions. Falls back cleanly if unavailable.
"""

import json
import logging
import mimetypes
import urllib.request
import uuid
from pathlib import Path
from typing import List, Tuple

from agents.settings import env

log = logging.getLogger("caption_sync")

GROQ_TRANSCRIBE_URL = "https://api.groq.com/openai/v1/audio/transcriptions"


def _multipart_body(fields: dict, file_field: str, file_path: Path) -> Tuple[bytes, str]:
    boundary = f"----AlmightyBoundary{uuid.uuid4().hex}"
    parts: List[bytes] = []
    for k, v in fields.items():
        if isinstance(v, list):
            for item in v:
                parts.append(
                    f"--{boundary}\r\nContent-Disposition: form-data; name=\"{k}\"\r\n\r\n{item}\r\n".encode("utf-8")
                )
        else:
            parts.append(
                f"--{boundary}\r\nContent-Disposition: form-data; name=\"{k}\"\r\n\r\n{v}\r\n".encode("utf-8")
            )
    ctype = mimetypes.guess_type(file_path.name)[0] or "audio/wav"
    parts.append(
        f"--{boundary}\r\nContent-Disposition: form-data; name=\"{file_field}\"; filename=\"{file_path.name}\"\r\n"
        f"Content-Type: {ctype}\r\n\r\n".encode("utf-8")
    )
    parts.append(file_path.read_bytes())
    parts.append(f"\r\n--{boundary}--\r\n".encode("utf-8"))
    return b"".join(parts), f"multipart/form-data; boundary={boundary}"


def extract_word_timings(audio_path: Path, timeout: int = 30) -> List[dict]:
    """Return [{'word': str, 'start': float, 'end': float}, ...] via Groq Whisper."""
    key = env("GROQ_API_KEY")
    if not key or not audio_path.exists():
        return []
    body, content_type = _multipart_body(
        {
            "model": "whisper-large-v3-turbo",
            "response_format": "verbose_json",
            "timestamp_granularities[]": ["word"],
        },
        "file",
        audio_path,
    )
    req = urllib.request.Request(
        GROQ_TRANSCRIBE_URL,
        data=body,
        headers={
            "Authorization": f"Bearer {key}",
            "Content-Type": content_type,
            "User-Agent": "AlmightyAnandStudio/2.0",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        words = data.get("words") or []
        return [
            {"word": str(w.get("word", "")).strip(), "start": float(w["start"]), "end": float(w["end"])}
            for w in words
            if w.get("word") and "start" in w and "end" in w
        ]
    except Exception as e:
        log.warning(f"Whisper word sync unavailable ({e}); using even caption timing.")
        return []


def align_cues_with_whisper(cues: List[Tuple[float, float, str]], whisper_words: List[dict]) -> List[Tuple[float, float, str]]:
    """Snap each 5-word caption chunk's start/end to the nearest Whisper word boundaries."""
    if not whisper_words or not cues:
        return cues
    aligned: List[Tuple[float, float, str]] = []
    w_idx = 0
    n_words = len(whisper_words)
    for start, end, text in cues:
        chunk_len = max(1, len(text.split()))
        # Advance w_idx to first word overlapping [start - 0.25, end]
        while w_idx < n_words and whisper_words[w_idx]["end"] < start - 0.15:
            w_idx += 1
        if w_idx < n_words:
            take = min(chunk_len, n_words - w_idx)
            w_start = whisper_words[w_idx]["start"]
            w_end = whisper_words[w_idx + take - 1]["end"]
            # Guard against cumulative Hindi/Roman tokenization drift:
            # never shift a caption chunk more than 0.35s away from its exact TTS segment timing.
            if abs(w_start - start) <= 0.35 and abs(w_end - end) <= 0.35 and w_end > w_start + 0.15:
                aligned.append((round(w_start, 3), round(w_end, 3), text))
                w_idx += take
            else:
                aligned.append((start, end, text))
        else:
            aligned.append((start, end, text))
    return aligned
