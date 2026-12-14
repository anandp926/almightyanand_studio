#!/usr/bin/env python3
"""
remotion_renderer.py — Bridge between Almighty Anand Studio and Remotion.

Renders a ViralShort composition with spring-animated headers, mixed .mp4/.jpg
B-roll, and CapCut-style word-by-word pop captions using the mastered voice,
BGM, and SFX mix from audio_design.py.
"""

import asyncio
import json
import logging
import math
import shutil
import subprocess
from pathlib import Path
from typing import List, Optional

from agents import audio_design
from agents.caption_sync import align_cues_with_whisper, extract_word_timings
from agents.editor_ffmpeg import EditorFFmpeg, plan_scene_durations
from agents.playbook import load_playbook
from agents.settings import STUDIO_ROOT, env, ffmpeg_bin
from agents.studio_config import load_studio_config

log = logging.getLogger("remotion_renderer")

REMOTION_DIR = STUDIO_ROOT / "remotion"
VIDEO_EXTS = {".mp4", ".mov", ".m4v", ".webm"}
FPS = 30


def _mix_audio(
    voice_wav: Path,
    out_mp3: Path,
    total_duration: float,
    category: str,
    production_id: str,
    scene_starts: List[float],
    scene_roles: List[str],
    playbook: dict,
) -> Path:
    """Build the mastered voice + ducked BGM + SFX mix as a standalone audio file."""
    ffmpeg = ffmpeg_bin()
    bgm_path = audio_design.pick_bgm(category, production_id, playbook)
    bgm_volume = float(playbook.get("pillars", {}).get(category, {}).get("bgm_volume", 0.12))
    sfx = audio_design.ensure_sfx(ffmpeg)
    whoosh_times, hit_times = audio_design.sfx_times(scene_starts, scene_roles)

    cmd = [ffmpeg, "-y", "-i", str(voice_wav)]
    next_idx = 1
    bgm_idx = whoosh_idx = hit_idx = None

    if bgm_path and bgm_path.exists():
        bgm_idx = next_idx
        cmd.extend(["-stream_loop", "-1", "-i", str(bgm_path)])
        next_idx += 1
    if sfx.get("whoosh"):
        whoosh_idx = next_idx
        cmd.extend(["-i", str(sfx["whoosh"])])
        next_idx += 1
    if sfx.get("hit"):
        hit_idx = next_idx
        cmd.extend(["-i", str(sfx["hit"])])
        next_idx += 1

    audio_graph = audio_design.build_audio_graph(
        0,
        bgm_idx=bgm_idx,
        bgm_volume=bgm_volume,
        whoosh_idx=whoosh_idx,
        whoosh_times=whoosh_times,
        hit_idx=hit_idx,
        hit_times=hit_times,
    )
    cmd.extend([
        "-filter_complex", audio_graph,
        "-map", "[a]",
        "-t", f"{total_duration:.3f}",
        "-c:a", "libmp3lame", "-b:a", "192k",
        str(out_mp3),
    ])
    subprocess.run(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=True)
    return out_mp3


def render_with_remotion(
    script_data: dict,
    media_paths: List[Path],
    output_mp4: Path,
    production_id: str = "remotion_job",
    handle: Optional[str] = None,
) -> Path:
    """Render a full 9:16 Short via Remotion from script_data + media_paths."""
    handle = handle or load_studio_config().get("handle", "@almightyanand")
    cards = script_data.get("shot_cards") or []
    if not cards or len(media_paths) != len(cards):
        raise ValueError(f"Expected {len(cards)} media paths, got {len(media_paths)}")

    pb = load_playbook()
    category = script_data.get("category", "technology")
    editor = EditorFFmpeg()

    job_public = REMOTION_DIR / "public" / production_id
    job_public.mkdir(parents=True, exist_ok=True)

    try:
        voice_wav = job_public / "voice_raw.wav"
        ass_tmp = job_public / "captions.ass"
        vt = asyncio.run(
            editor.generate_voice_and_subtitles(
                script_data.get("narration_script_hinglish", ""),
                voice_wav,
                ass_tmp,
                shot_cards=cards,
                category=category,
            )
        )
        total_duration = vt.duration + 0.5
        seg_durations = plan_scene_durations(vt.speech_durations, len(cards), total_duration)
        roles = [c.get("role", "build") for c in cards]

        whisper_words = extract_word_timings(voice_wav)
        synced_cues = align_cues_with_whisper(vt.cues, whisper_words)

        scene_starts = []
        cursor = 0.0
        for d in seg_durations:
            scene_starts.append(cursor)
            cursor += d

        mixed_audio = _mix_audio(
            voice_wav,
            job_public / "mix.mp3",
            total_duration,
            category,
            production_id,
            scene_starts,
            roles,
            pb,
        )

        # Use CodeMotionShort when visualType/visual_type is present or RENDER_STYLE=code_motion
        tech_svg = {"pulse_network", "warning_shield", "stat_counter", "flow_diagram", "custom_svg"}
        mythic_svg = {"mythic_aura", "divine_clash", "svg_rath", "svg_hanuman", "svg_krishna_arjun", "custom_svg"}
        valid_svg_types = mythic_svg if category == "mythic" else tech_svg
        use_code_motion = (
            env("RENDER_STYLE", "").lower() == "code_motion"
            or any((c.get("visualType") or c.get("visual_type")) in valid_svg_types or c.get("svg_markup") for c in cards)
        )
        composition_id = "CodeMotionShort" if use_code_motion else "ViralShort"
        default_svg = {
            "hook": "warning_shield" if category == "finance" else "mythic_aura" if category == "mythic" else "pulse_network",
            "build": "flow_diagram",
            "reveal": "divine_clash" if category == "mythic" else "stat_counter",
            "cta": "mythic_aura" if category == "mythic" else "pulse_network",
        }

        # Build Remotion scene props & copy media into public/job_id/
        scenes_props = []
        total_frames = math.ceil(total_duration * FPS)
        frames_used = 0
        for i, (card, src_media, dur) in enumerate(zip(cards, media_paths, seg_durations)):
            if i == len(cards) - 1:
                frames = max(1, total_frames - frames_used)
            else:
                frames = max(1, round(dur * FPS))
            s_start_f = frames_used
            s_end_f = frames_used + frames
            frames_used += frames

            chunks = []
            for c_start, c_end, c_text in synced_cues:
                cf_start = int(round(c_start * FPS))
                cf_end = int(round(c_end * FPS))
                if cf_end <= s_start_f or cf_start >= s_end_f:
                    continue
                chunks.append({
                    "startFrame": max(0, cf_start - s_start_f),
                    "endFrame": min(frames, cf_end - s_start_f),
                    "text": c_text,
                })

            if use_code_motion:
                dst_name = f"scene_{i+1:02d}{src_media.suffix.lower()}"
                shutil.copy2(src_media, job_public / dst_name)
                svg_markup = (card.get("svgMarkup") or card.get("svg_markup") or "").strip()
                vtype = "custom_svg" if svg_markup else (card.get("visualType") or card.get("visual_type") or default_svg.get(card.get("role", "build"), "pulse_network"))
                if vtype not in valid_svg_types:
                    vtype = default_svg.get(card.get("role", "build"), "pulse_network")
                scene_prop = {
                    "durationInFrames": frames,
                    "role": card.get("role", "build"),
                    "badgeText": str(card.get("badge_text", "UPDATE")).upper(),
                    "overlayText": str(card.get("overlay_text", "")),
                    "visualType": vtype,
                    "bgMediaSrc": f"{production_id}/{dst_name}",
                    "captionChunks": chunks,
                }
                if svg_markup:
                    scene_prop["svgMarkup"] = svg_markup
                for opt_k in ("metricLabel", "metricValue", "metricSuffix", "steps"):
                    if opt_k in card:
                        scene_prop[opt_k] = card[opt_k]
                scenes_props.append(scene_prop)
            else:
                dst_name = f"scene_{i+1:02d}{src_media.suffix.lower()}"
                shutil.copy2(src_media, job_public / dst_name)
                scenes_props.append({
                    "durationInFrames": frames,
                    "role": card.get("role", "build"),
                    "badgeText": str(card.get("badge_text", "UPDATE")).upper(),
                    "overlayText": str(card.get("overlay_text", "")),
                    "mediaSrc": f"{production_id}/{dst_name}",
                    "isVideo": src_media.suffix.lower() in VIDEO_EXTS,
                    "captionChunks": chunks,
                })

        props_file = job_public / "props.json"
        props_file.write_text(
            json.dumps({
                "handle": handle,
                "audioSrc": f"{production_id}/{mixed_audio.name}",
                "scenes": scenes_props,
            }, ensure_ascii=False, indent=2),
            encoding="utf-8",
        )

        output_mp4.parent.mkdir(parents=True, exist_ok=True)
        log.info(f"🎬 Rendering Remotion {composition_id} -> {output_mp4}")
        subprocess.run(
            ["npx", "remotion", "render", "src/index.ts", composition_id, str(output_mp4.resolve()), f"--props={props_file.resolve()}"],
            cwd=str(REMOTION_DIR),
            check=True,
        )
        return output_mp4
    finally:
        shutil.rmtree(job_public, ignore_errors=True)
