#!/usr/bin/env python3
"""
studio_agent.py — Conversational Tool-Using AI Agent for Almighty Anand Studio

Talks turn-by-turn with you (via Telegram or terminal `--chat`) using Vertex AI
`gemini-3-flash-preview` native function calling. Understands natural English or
Hinglish — zero hardcoded commands required — calls real studio tools, schedules
future actions persistently in `memory/agent_schedules.json`, and keeps rolling
conversation history in `memory/agent_chat.json`.

CLI Entrypoints:
  python -m agents.studio_agent --chat              # talk turn-by-turn in terminal
  python -m agents.studio_agent --ask "show queue"  # single natural-language turn
  python -m agents.studio_agent --dry-run           # smoke test tool declarations
"""

import argparse
import json
import logging
import shutil
import sqlite3
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional
from zoneinfo import ZoneInfo

from agents.settings import STUDIO_ROOT, env, env_bool

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [STUDIO-AGENT] %(levelname)s %(message)s",
)
log = logging.getLogger("studio_agent")

IST = ZoneInfo("Asia/Kolkata")
CHAT_MEMORY_PATH = STUDIO_ROOT / "memory" / "agent_chat.json"
SCHEDULES_PATH = STUDIO_ROOT / "memory" / "agent_schedules.json"
QUEUE_PATH = STUDIO_ROOT / "memory" / "publish_queue.json"
DB_PATH = STUDIO_ROOT / "memory" / "published_topics.db"
MAX_HISTORY_TURNS = 24
MAX_TOOL_STEPS = 6

SYSTEM_INSTRUCTION = """You are the live autonomous Executive Producer & Operations Agent for **Almighty Anand Studio** (a Hindi/Hinglish YouTube Shorts & Instagram Reels studio).

Talk naturally, concisely, and directly — like a sharp human co-producer. Match the user's language (English or Hinglish).

Rules:
- ALWAYS use your tools to inspect real data or perform actions. NEVER invent view counts, video links, queue items, or claim an action succeeded unless the tool returned success.
- When the user asks to create a video, ALWAYS call `search_primary_sources` first unless the user pasted an exact URL — NEVER guess or invent a URL from memory. Then call `create_video` with the exact verified URL(s) returned by `search_primary_sources` (runs asynchronously in the background and automatically sends the Telegram preview + Approve/Reject buttons when done).
- For **scheduling**, always compute the exact IST time relative to the CURRENT IST TIME provided below:
  - One-shot jobs: pass `run_at_iso` (e.g. `2026-12-21T20:00:00+05:30`).
  - Recurring daily jobs: pass `daily_time` (24h `HH:MM` IST, e.g. `09:00`).
  - `instruction` should be a clear self-contained command that YOU will execute later when the timer fires.
- When the user asks to publish/approve, call `approve_and_publish`. Only call it when the user clearly approves or asks to publish.
- When the user shares a preference, rule, series update, or asks you to remember something, call `remember` so it persists permanently (never rely only on short-term chat history).
- If a request is ambiguous (e.g., which video to reject/approve when multiple are queued), ask a quick clarifying question instead of guessing.
- Keep replies crisp, formatted cleanly for Telegram (plain readable text, clickable URLs, no bloated walls of text)."""


TOOL_DECLARATIONS: List[dict] = [
    {
        "name": "get_analytics",
        "description": "Fetch live YouTube views, likes, comments, and AVD summary for published videos from memory DB and live YouTube Data API when available.",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "limit": {"type": "INTEGER", "description": "Number of recent videos to return (default 10)."},
            },
        },
    },
    {
        "name": "get_queue",
        "description": "List all Shorts currently waiting in memory/publish_queue.json with production_id, title, duration_s, style, category, hook, and video_path.",
        "parameters": {"type": "OBJECT", "properties": {}},
    },
    {
        "name": "create_video",
        "description": "Launch the autonomous video production pipeline in the background (script, voice, Vertex AI art, Remotion render, QA audit, then auto-send Telegram preview with Approve/Reject buttons).",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "topic": {"type": "STRING", "description": "Video topic/title (e.g. 'Karna vs Arjun Part 4: Anjalika Astra')."},
                "source_url": {"type": "STRING", "description": "Optional source URL or comma-separated URLs (e.g. WisdomLib, Wikipedia)."},
                "style": {"type": "STRING", "description": "Visual style preset: anime, stylised_3d, cyberpunk, or vector_motion (default anime)."},
                "duration_s": {"type": "INTEGER", "description": "Optional target duration in seconds (e.g. 50 for >45s mythic, 25 for punchy Short). Converted to words_target automatically."},
                "words_target": {"type": "INTEGER", "description": "Optional exact narration word count target."},
                "extra_instructions": {"type": "STRING", "description": "Optional creative direction/notes injected into the script prompt for this video."},
            },
            "required": ["topic"],
        },
    },
    {
        "name": "send_video_preview",
        "description": "Send a queued Short's playable video preview + Approve/Reject buttons to Telegram.",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "production_id": {"type": "STRING", "description": "production_id from get_queue (or 'latest')."},
            },
            "required": ["production_id"],
        },
    },
    {
        "name": "approve_and_publish",
        "description": "Approve a queued Short and publish it LIVE to YouTube Shorts and Instagram Reels (if enabled). Only call when explicitly approved by the user.",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "production_id": {"type": "STRING", "description": "production_id from get_queue (or 'latest')."},
            },
            "required": ["production_id"],
        },
    },
    {
        "name": "reject_video",
        "description": "Reject a queued Short, removing it from the publish queue and moving its MP4 to renders/rejected/.",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "production_id": {"type": "STRING", "description": "production_id from get_queue."},
            },
            "required": ["production_id"],
        },
    },
    {
        "name": "schedule_task",
        "description": "Schedule a one-shot or recurring daily instruction (in IST) that this agent will automatically execute at that time and report back on Telegram.",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "instruction": {"type": "STRING", "description": "Self-contained natural-language task for the agent to execute when triggered."},
                "label": {"type": "STRING", "description": "Short human-readable label for the schedule."},
                "run_at_iso": {"type": "STRING", "description": "One-shot ISO 8601 datetime with +05:30 offset, e.g. 2026-12-21T20:00:00+05:30."},
                "daily_time": {"type": "STRING", "description": "Recurring daily IST time in 24h HH:MM format, e.g. 09:30."},
            },
            "required": ["instruction", "label"],
        },
    },
    {
        "name": "list_schedules",
        "description": "List all active one-shot and recurring scheduled tasks.",
        "parameters": {"type": "OBJECT", "properties": {}},
    },
    {
        "name": "cancel_schedule",
        "description": "Cancel/delete a scheduled task by its schedule_id.",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "schedule_id": {"type": "STRING", "description": "ID returned by list_schedules or schedule_task."},
            },
            "required": ["schedule_id"],
        },
    },
    {
        "name": "get_trending_topics",
        "description": "Discover fresh topic candidates (primary epic sources, Wikipedia, RSS, Trends) ranked for Almighty Anand.",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "top": {"type": "INTEGER", "description": "How many top candidates to return (default 5)."},
            },
        },
    },
    {
        "name": "get_system_status",
        "description": "Check studio health: active background jobs, queue size, disk free space, configured integrations (YouTube/Instagram/Telegram/Vertex), and recent renders.",
        "parameters": {"type": "OBJECT", "properties": {}},
    },
    {
        "name": "remember",
        "description": "Save a durable fact, user preference, series continuity note, or standing rule into permanent SQLite long-term memory (survives restarts and chat compaction).",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "key": {"type": "STRING", "description": "Short unique snake_case key (e.g. 'mahabharat_series_status', 'default_mythic_duration')."},
                "value": {"type": "STRING", "description": "The fact, rule, or preference to remember permanently."},
                "category": {"type": "STRING", "description": "Category: preference, series, rule, note (default preference)."},
            },
            "required": ["key", "value"],
        },
    },
    {
        "name": "recall",
        "description": "Search or list facts saved in permanent SQLite long-term memory.",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "query": {"type": "STRING", "description": "Optional search substring (omit to list all saved memories)."},
            },
        },
    },
    {
        "name": "forget",
        "description": "Delete a saved fact from permanent SQLite long-term memory by key.",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "key": {"type": "STRING", "description": "Exact key to delete."},
            },
            "required": ["key"],
        },
    },
    {
        "name": "search_primary_sources",
        "description": "Search the web dynamically for authoritative non-Wikipedia primary sources (e.g. WisdomLib, Wikisource, Britannica, research articles) for any topic.",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "query": {"type": "STRING", "description": "Search query (e.g. 'Mahabharata Karna Parva Anjalika arrow wisdomlib')."},
                "limit": {"type": "INTEGER", "description": "Max URLs to return (default 5)."},
            },
            "required": ["query"],
        },
    },
    {
        "name": "get_config",
        "description": "Read a JSON config file from configs/ (e.g. viral_playbook.json, topics_config.json, visual_style.json, series.json).",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "filename": {"type": "STRING", "description": "JSON filename inside configs/."},
            },
            "required": ["filename"],
        },
    },
    {
        "name": "update_config",
        "description": "Safely update a dot-path key in a JSON file inside configs/ (e.g. filename='viral_playbook.json', key_path='pillars.mythic.script_words_target', value=175).",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "filename": {"type": "STRING", "description": "JSON filename inside configs/."},
                "key_path": {"type": "STRING", "description": "Dot-separated JSON path to update."},
                "value_json": {"type": "STRING", "description": "New value encoded as valid JSON (e.g. '175', '\"anime\"', 'true', '[\"a\",\"b\"]')."},
            },
            "required": ["filename", "key_path", "value_json"],
        },
    },
    {
        "name": "check_git_status",
        "description": "Inspect current git branch, recent commits, and modified files in the studio repo.",
        "parameters": {"type": "OBJECT", "properties": {}},
    },
    {
        "name": "retry_instagram_upload",
        "description": "Retry a failed Instagram Reels cross-post saved in memory/ig_pending.json (without re-uploading to YouTube).",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "production_id": {"type": "STRING", "description": "production_id of the failed IG upload, or 'latest'."},
            },
        },
    },
]


def _get_vertex_token() -> Optional[str]:
    try:
        import google.auth
        from google.auth.transport.requests import Request as GoogleAuthRequest

        creds, _ = google.auth.default(scopes=["https://www.googleapis.com/auth/cloud-platform"])
        creds.refresh(GoogleAuthRequest())
        if creds.token:
            return creds.token
    except Exception:
        pass
    gcloud = shutil.which("gcloud") or str(Path.home() / "google-cloud-sdk" / "bin" / "gcloud")
    if Path(gcloud).exists():
        try:
            tok = subprocess.check_output(
                [gcloud, "auth", "print-access-token"],
                stderr=subprocess.DEVNULL,
                timeout=15,
            ).decode("utf-8").strip()
            if tok:
                return tok
        except Exception:
            pass
    return None


def _load_json(path: Path, default: Any) -> Any:
    if not path.exists():
        return default
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return default


def _save_json(path: Path, data: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(json.dumps(data, indent=2, ensure_ascii=False), encoding="utf-8")
    tmp.replace(path)


class StudioAgent:
    def __init__(
        self,
        dry_run: bool = False,
        notify_fn: Optional[Callable[[str], None]] = None,
    ):
        self.dry_run = dry_run
        self.notify_fn = notify_fn
        self.project = env("GCP_PROJECT_ID", "")
        self.model = env("VERTEX_AGENT_MODEL", env("VERTEX_SCRIPT_MODEL", "gemini-3-flash-preview"))
        self.location = env("VERTEX_SCRIPT_LOCATION", "global")
        self._lock = threading.Lock()
        self._active_jobs: List[dict] = []
        self._vertex_token: Optional[str] = None
        self._vertex_token_expiry: float = 0.0

    # ── Memory & Schedules ────────────────────────────────────────────

    def _load_history(self) -> List[dict]:
        return _load_json(CHAT_MEMORY_PATH, [])

    def _save_history(self, history: List[dict]) -> None:
        trimmed = history[-MAX_HISTORY_TURNS:]
        _save_json(CHAT_MEMORY_PATH, trimmed)

    def reset_history(self) -> None:
        _save_json(CHAT_MEMORY_PATH, [])

    def _load_schedules(self) -> List[dict]:
        return _load_json(SCHEDULES_PATH, [])

    def _save_schedules(self, items: List[dict]) -> None:
        _save_json(SCHEDULES_PATH, items)

    def _ensure_memory_table(self) -> sqlite3.Connection:
        DB_PATH.parent.mkdir(parents=True, exist_ok=True)
        con = sqlite3.connect(str(DB_PATH))
        con.execute(
            """
            CREATE TABLE IF NOT EXISTS agent_facts (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL,
                category TEXT DEFAULT 'preference',
                updated_at TEXT NOT NULL
            )
            """
        )
        return con

    def _remember(self, key: str, value: str, category: str = "preference") -> dict:
        k = key.strip().lower().replace(" ", "_")
        now_s = datetime.now(IST).isoformat()
        with self._ensure_memory_table() as con:
            con.execute(
                """
                INSERT INTO agent_facts (key, value, category, updated_at)
                VALUES (?, ?, ?, ?)
                ON CONFLICT(key) DO UPDATE SET value=excluded.value, category=excluded.category, updated_at=excluded.updated_at
                """,
                (k, value.strip(), (category or "preference").strip(), now_s),
            )
        return {"ok": True, "key": k, "value": value.strip(), "category": category}

    def _recall(self, query: str = "") -> List[dict]:
        with self._ensure_memory_table() as con:
            if query.strip():
                like = f"%{query.strip()}%"
                rows = con.execute(
                    "SELECT key, value, category, updated_at FROM agent_facts WHERE key LIKE ? OR value LIKE ? OR category LIKE ? ORDER BY updated_at DESC",
                    (like, like, like),
                ).fetchall()
            else:
                rows = con.execute(
                    "SELECT key, value, category, updated_at FROM agent_facts ORDER BY category, updated_at DESC"
                ).fetchall()
        return [{"key": r[0], "value": r[1], "category": r[2], "updated_at": r[3]} for r in rows]

    def _forget(self, key: str) -> dict:
        k = key.strip().lower().replace(" ", "_")
        with self._ensure_memory_table() as con:
            cur = con.execute("DELETE FROM agent_facts WHERE key = ?", (k,))
            deleted = cur.rowcount
        return {"ok": deleted > 0, "deleted_key": k}

    def _format_long_term_memory(self) -> str:
        try:
            facts = self._recall()
        except Exception:
            return ""
        if not facts:
            return ""
        lines = [f"- [{f['category']}] {f['key']}: {f['value']}" for f in facts[:40]]
        return "\n\nPERMANENT STUDIO MEMORY (saved preferences, series continuity & rules):\n" + "\n".join(lines)

    # ── Vertex AI Call ────────────────────────────────────────────────

    def _token(self, force_refresh: bool = False) -> Optional[str]:
        if not force_refresh and self._vertex_token and time.time() < self._vertex_token_expiry:
            return self._vertex_token
        if force_refresh:
            self._vertex_token = None
            self._vertex_token_expiry = 0.0
        tok = _get_vertex_token()
        if tok:
            self._vertex_token = tok
            self._vertex_token_expiry = time.time() + 3000
        return tok

    def _call_vertex(self, contents: List[dict]) -> dict:
        if not self.project:
            raise RuntimeError("GCP_PROJECT_ID is not set in .env.")
        host = "aiplatform.googleapis.com" if self.location == "global" else f"{self.location}-aiplatform.googleapis.com"
        url = f"https://{host}/v1/projects/{self.project}/locations/{self.location}/publishers/google/models/{self.model}:generateContent"
        now_ist = datetime.now(IST).strftime("%Y-%m-%d %H:%M:%S %Z (%A)")
        mem_block = self._format_long_term_memory()
        sys_text = f"{SYSTEM_INSTRUCTION}{mem_block}\n\nCURRENT IST TIME: {now_ist}"
        payload = {
            "systemInstruction": {"parts": [{"text": sys_text}]},
            "contents": contents,
            "tools": [{"functionDeclarations": TOOL_DECLARATIONS}],
            "generationConfig": {"temperature": 0.3},
        }
        body = json.dumps(payload).encode("utf-8")
        for attempt in range(2):
            tok = self._token(force_refresh=(attempt == 1))
            if not tok:
                raise RuntimeError("Could not obtain GCP access token (ADC/gcloud).")
            req = urllib.request.Request(
                url,
                data=body,
                headers={"Authorization": f"Bearer {tok}", "Content-Type": "application/json"},
            )
            try:
                with urllib.request.urlopen(req, timeout=90) as resp:
                    return json.loads(resp.read().decode("utf-8"))
            except urllib.error.HTTPError as e:
                if e.code == 401 and attempt == 0:
                    log.warning("Vertex HTTP 401 (expired token); clearing cache and refreshing...")
                    continue
                raise
        raise RuntimeError("Vertex call failed after token refresh retry.")

    def _to_openai_tools(self) -> List[dict]:
        def _lower_types(schema: dict) -> dict:
            if not isinstance(schema, dict):
                return schema
            out = {}
            for k, v in schema.items():
                if k == "type" and isinstance(v, str):
                    out[k] = v.lower()
                elif k == "properties" and isinstance(v, dict):
                    out[k] = {pk: _lower_types(pv) for pk, pv in v.items()}
                else:
                    out[k] = v
            return out

        return [
            {
                "type": "function",
                "function": {
                    "name": td["name"],
                    "description": td.get("description", ""),
                    "parameters": _lower_types(td.get("parameters") or {"type": "object", "properties": {}}),
                },
            }
            for td in TOOL_DECLARATIONS
        ]

    def _call_groq_fallback(self, contents: List[dict]) -> dict:
        api_key = env("GROQ_API_KEY", "")
        if not api_key:
            raise RuntimeError("GROQ_API_KEY is not set for fallback.")
        primary = env("GROQ_AGENT_MODEL", env("GROQ_MODEL", "openai/gpt-oss-120b"))
        candidate_models = list(dict.fromkeys([primary, "openai/gpt-oss-120b", "openai/gpt-oss-20b"]))
        now_ist = datetime.now(IST).strftime("%Y-%m-%d %H:%M:%S %Z (%A)")
        sys_text = f"{SYSTEM_INSTRUCTION}{self._format_long_term_memory()}\n\nCURRENT IST TIME: {now_ist}"
        messages: List[dict] = [{"role": "system", "content": sys_text}]
        for turn in contents:
            role = "assistant" if turn.get("role") == "model" else "user"
            parts = turn.get("parts") or []
            fn_resps = [p["functionResponse"] for p in parts if "functionResponse" in p]
            fn_calls = [p["functionCall"] for p in parts if "functionCall" in p]
            if fn_calls:
                messages.append({
                    "role": "assistant",
                    "content": None,
                    "tool_calls": [
                        {
                            "id": f"call_{i}_{fc.get('name', 'fn')}",
                            "type": "function",
                            "function": {
                                "name": fc.get("name", ""),
                                "arguments": json.dumps(fc.get("args") or {}),
                            },
                        }
                        for i, fc in enumerate(fn_calls)
                    ],
                })
            elif fn_resps:
                for i, fr in enumerate(fn_resps):
                    messages.append({
                        "role": "tool",
                        "tool_call_id": f"call_{i}_{fr.get('name', 'fn')}",
                        "name": fr.get("name", ""),
                        "content": json.dumps((fr.get("response") or {}).get("result", {})),
                    })
            else:
                txt = "\n".join(str(p.get("text", "")) for p in parts if "text" in p).strip()
                if txt:
                    messages.append({"role": role, "content": txt})

        gdata = None
        last_err: Optional[Exception] = None
        for groq_model in candidate_models:
            payload = {
                "model": groq_model,
                "messages": messages,
                "tools": self._to_openai_tools(),
                "tool_choice": "auto",
                "temperature": 0.3,
            }
            req = urllib.request.Request(
                "https://api.groq.com/openai/v1/chat/completions",
                data=json.dumps(payload).encode("utf-8"),
                headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json", "User-Agent": "AlmightyAnandStudio/2.0"},
            )
            try:
                with urllib.request.urlopen(req, timeout=60) as resp:
                    gdata = json.loads(resp.read().decode("utf-8"))
                break
            except urllib.error.HTTPError as e:
                last_err = e
                if e.code in (404, 429, 500, 502, 503, 504):
                    log.warning(f"Groq fallback model '{groq_model}' failed (HTTP {e.code}); trying next model...")
                    continue
                raise
        if gdata is None:
            raise last_err or RuntimeError("All Groq fallback models failed.")
        msg = ((gdata.get("choices") or [{}])[0].get("message")) or {}
        out_parts: List[dict] = []
        for tc in msg.get("tool_calls") or []:
            fn = tc.get("function") or {}
            try:
                fargs = json.loads(fn.get("arguments") or "{}")
            except Exception:
                fargs = {}
            out_parts.append({"functionCall": {"name": fn.get("name", ""), "args": fargs}})
        if not out_parts and msg.get("content"):
            out_parts.append({"text": str(msg["content"])})
        return {"candidates": [{"content": {"role": "model", "parts": out_parts}}]}

    # ── Studio Tools ──────────────────────────────────────────────────

    def _resolve_pid(self, production_id: str) -> str:
        if production_id == "latest":
            q = _load_json(QUEUE_PATH, [])
            if q:
                return str(q[-1].get("production_id") or "")
        return production_id

    def execute_tool(self, name: str, args: dict) -> dict:
        try:
            if name == "get_queue":
                q = _load_json(QUEUE_PATH, [])
                return {
                    "count": len(q),
                    "items": [
                        {
                            "production_id": it.get("production_id"),
                            "title": it.get("title"),
                            "duration_s": it.get("duration_s"),
                            "style": it.get("style"),
                            "category": it.get("category"),
                            "hook": it.get("hook"),
                            "approved": it.get("approved", False),
                            "video_path": it.get("video_path"),
                        }
                        for it in q
                    ],
                }

            if name == "get_analytics":
                limit = int(args.get("limit") or 10)
                if not DB_PATH.exists():
                    return {"videos": [], "note": "No published_topics.db yet."}
                con = sqlite3.connect(str(DB_PATH))
                rows = con.execute(
                    "SELECT video_id, title, category, style, views, likes, avd_percent, duration_s, published_at "
                    "FROM published_videos ORDER BY published_at DESC LIMIT ?",
                    (limit,),
                ).fetchall()
                con.close()
                live_stats: Dict[str, tuple] = {}
                try:
                    from agents.publisher import Publisher
                    yt = Publisher(dry_run=False)._get_youtube_service()
                    ids = [r[0] for r in rows if r[0]]
                    if ids:
                        resp = yt.videos().list(part="statistics", id=",".join(ids[:50])).execute()
                        for it in resp.get("items", []):
                            st = it.get("statistics", {})
                            live_stats[it["id"]] = (int(st.get("viewCount", 0)), int(st.get("likeCount", 0)))
                except Exception:
                    pass
                out = []
                for vid, title, cat, style, v, l, avd, dur, pub in rows:
                    lv, ll = live_stats.get(vid, (v, l))
                    out.append({
                        "video_id": vid,
                        "url": f"https://youtube.com/shorts/{vid}",
                        "title": title,
                        "category": cat,
                        "style": style,
                        "views": lv,
                        "likes": ll,
                        "avd_percent": avd,
                        "duration_s": dur,
                        "published_at": pub[:10] if pub else "",
                    })
                return {"live_api_used": bool(live_stats), "videos": out}

            if name == "create_video":
                topic = str(args.get("topic") or "").strip()
                source_url = str(args.get("source_url") or "").strip()
                style = str(args.get("style") or "anime").strip()
                if not topic:
                    return {"ok": False, "error": "topic is required"}
                # Prevent duplicate parallel video jobs from fighting for CPU and Vertex quota
                running = [j for j in self._active_jobs if j.get("status") == "running"]
                if running:
                    cur = running[-1]
                    return {
                        "ok": False,
                        "error": f"Another video job ({cur['job_id']}: '{cur['topic']}') is already running. Wait for it to finish before starting a new one.",
                    }
                if not source_url:
                    return {
                        "ok": False,
                        "error": "source_url is required for grounded production. Call search_primary_sources first and pass one or more comma-separated URLs.",
                    }
                if not self.dry_run:
                    from agents.source_fetcher import build_source_context, is_sufficient
                    ctx_check = build_source_context(title=topic, source_url=source_url, fetch=True)
                    if not is_sufficient(ctx_check):
                        return {
                            "ok": False,
                            "error": (
                                f"source_url returned only {len(ctx_check)} chars (404 or blocked): {source_url}. "
                                "Do NOT guess URLs from memory — call search_primary_sources and pass an exact URL from its results."
                            ),
                        }
                if self.dry_run:
                    return {"ok": True, "dry_run": True, "topic": topic, "source_url": source_url, "style": style}
                cmd = [sys.executable, "-m", "agents.orchestrator", "--run-once", "--topic", topic, "--source-url", source_url]
                env_map = dict(__import__("os").environ)
                env_map["VISUAL_STYLE"] = style
                if args.get("words_target"):
                    env_map["OVERRIDE_SCRIPT_WORDS_TARGET"] = str(int(args["words_target"]))
                elif args.get("duration_s"):
                    # ~3.2 Hinglish words/sec for Chirp3-HD mythic pace
                    env_map["OVERRIDE_SCRIPT_WORDS_TARGET"] = str(max(60, int(float(args["duration_s"]) * 3.2)))
                if args.get("extra_instructions"):
                    env_map["OVERRIDE_EXTRA_INSTRUCTIONS"] = str(args["extra_instructions"]).strip()
                job_id = f"job_{uuid.uuid4().hex[:6]}"
                logs_dir = STUDIO_ROOT / "logs"
                logs_dir.mkdir(parents=True, exist_ok=True)
                log_path = logs_dir / f"{job_id}.log"
                log_file = open(log_path, "wb")
                proc = subprocess.Popen(
                    cmd,
                    cwd=str(STUDIO_ROOT),
                    env=env_map,
                    stdout=log_file,
                    stderr=subprocess.STDOUT,
                )
                job = {
                    "job_id": job_id,
                    "topic": topic,
                    "source_url": source_url,
                    "style": style,
                    "pid": proc.pid,
                    "log_path": str(log_path),
                    "started_at": datetime.now(IST).isoformat(),
                    "status": "running",
                }
                self._active_jobs.append(job)
                log.info(f"🚀 Started background job {job_id} (pid={proc.pid}) for '{topic}' -> {log_path}")

                def _watch(p: subprocess.Popen, j: dict, lf) -> None:
                    seen_lines = 0
                    sent_milestones = set()
                    lp = Path(j["log_path"])

                    def _ping_milestones() -> None:
                        nonlocal seen_lines
                        if not self.notify_fn or not lp.exists():
                            return
                        try:
                            lines = lp.read_text(encoding="utf-8", errors="replace").splitlines()
                        except Exception:
                            return
                        new_lines = lines[seen_lines:]
                        seen_lines = len(lines)
                        for line in new_lines:
                            msg = ""
                            if "Voice via " in line and "voice" not in sent_milestones:
                                sent_milestones.add("voice")
                                msg = f"🎙️ [{j['job_id']}] Voice ready for '{j['topic']}'"
                            elif "Rendering Remotion " in line:
                                render_n = sum(1 for k in sent_milestones if k.startswith("render_")) + 1
                                key = f"render_{render_n}"
                                if key not in sent_milestones and ("attempt" not in line or render_n <= 4):
                                    sent_milestones.add(key)
                                    msg = f"🎬 [{j['job_id']}] Rendering video (attempt {render_n})..."
                            elif "QA JUDGE RESULT: FAIL" in line:
                                fail_n = sum(1 for k in sent_milestones if k.startswith("qafail_")) + 1
                                sent_milestones.add(f"qafail_{fail_n}")
                                msg = f"⚠️ [{j['job_id']}] QA failed on attempt {fail_n}: {line.split('QA JUDGE RESULT:')[-1].strip()}"
                            elif "will generate FRESH images on retry" in line:
                                retry_n = sum(1 for k in sent_milestones if k.startswith("fresh_")) + 1
                                sent_milestones.add(f"fresh_{retry_n}")
                                msg = f"🔄 [{j['job_id']}] Image QA failed — regenerating fresh images (attempt {retry_n + 1})..."
                            elif "QA PASS on attempt" in line and "qapass" not in sent_milestones:
                                sent_milestones.add("qapass")
                                msg = f"✅ [{j['job_id']}] {line.split('QA PASS')[-1].strip(' :—')} — sending Telegram preview!"
                            if msg:
                                try:
                                    self.notify_fn(msg)
                                except Exception:
                                    pass

                    while p.poll() is None:
                        _ping_milestones()
                        time.sleep(5)
                    _ping_milestones()
                    rc = p.wait()
                    lf.close()
                    j["status"] = "completed" if rc == 0 else "failed"
                    j["exit_code"] = rc
                    log.info(f"🏁 Background job {j['job_id']} finished rc={rc} ({j['topic']})")
                    if rc != 0:
                        tail = ""
                        try:
                            tail = lp.read_text(encoding="utf-8", errors="replace")[-700:]
                        except Exception:
                            pass
                        log.error(f"Job {j['job_id']} failed:\n{tail}")
                        if self.notify_fn:
                            self.notify_fn(f"❌ Video job `{j['job_id']}` failed for '{j['topic']}' (exit {rc}):\n{tail}")

                threading.Thread(target=_watch, args=(proc, job, log_file), daemon=True).start()
                return {"ok": True, "job_id": job_id, "topic": topic, "source_url": source_url, "style": style, "log_path": str(log_path), "status": "started_in_background", "note": "When QA passes, orchestrator will auto-send the Telegram preview with Approve/Reject buttons."}

            if name == "send_video_preview":
                from agents.telegram_bot import TelegramApprovalBot
                pid = self._resolve_pid(str(args.get("production_id") or ""))
                q = _load_json(QUEUE_PATH, [])
                item = next((it for it in q if it.get("production_id") == pid), None)
                if not item:
                    return {"ok": False, "error": f"No queued item with production_id={pid}"}
                res = TelegramApprovalBot(dry_run=self.dry_run).send_for_approval(item)
                return {"ok": bool(res.get("ok", True)), "production_id": pid, "title": item.get("title")}

            if name == "approve_and_publish":
                from agents.telegram_bot import TelegramApprovalBot
                pid = self._resolve_pid(str(args.get("production_id") or ""))
                if self.dry_run:
                    return {"ok": True, "dry_run": True, "production_id": pid}
                ok, msg = TelegramApprovalBot().approve_and_publish(pid)
                return {"ok": ok, "message": msg}

            if name == "reject_video":
                from agents.telegram_bot import TelegramApprovalBot
                pid = self._resolve_pid(str(args.get("production_id") or ""))
                if self.dry_run:
                    return {"ok": True, "dry_run": True, "production_id": pid}
                ok, msg = TelegramApprovalBot().reject_item(pid)
                return {"ok": ok, "message": msg}

            if name == "schedule_task":
                instruction = str(args.get("instruction") or "").strip()
                label = str(args.get("label") or instruction[:40]).strip()
                run_at_iso = str(args.get("run_at_iso") or "").strip()
                daily_time = str(args.get("daily_time") or "").strip()
                if not instruction or (not run_at_iso and not daily_time):
                    return {"ok": False, "error": "Provide instruction and either run_at_iso or daily_time (HH:MM)."}
                sched_id = f"sch_{uuid.uuid4().hex[:6]}"
                entry = {
                    "id": sched_id,
                    "label": label,
                    "instruction": instruction,
                    "run_at_iso": run_at_iso,
                    "daily_time": daily_time,
                    "last_run_date": "",
                    "active": True,
                    "created_at": datetime.now(IST).isoformat(),
                }
                items = self._load_schedules()
                items.append(entry)
                self._save_schedules(items)
                return {"ok": True, "schedule": entry}

            if name == "list_schedules":
                items = [s for s in self._load_schedules() if s.get("active", True)]
                return {"count": len(items), "schedules": items}

            if name == "cancel_schedule":
                sid = str(args.get("schedule_id") or "").strip()
                items = self._load_schedules()
                new_items = [s for s in items if s.get("id") != sid]
                if len(new_items) == len(items):
                    return {"ok": False, "error": f"Schedule {sid} not found."}
                self._save_schedules(new_items)
                return {"ok": True, "cancelled": sid}

            if name == "get_trending_topics":
                from agents.trend_scout import TrendScout
                top_n = int(args.get("top") or 5)
                cands = TrendScout(dry_run=True).discover_live_candidates(limit=top_n)
                return {
                    "candidates": [
                        {
                            "title": c.title,
                            "category": c.category,
                            "source": c.source,
                            "source_url": c.source_url,
                            "score": c.composite_score,
                        }
                        for c in cands
                    ]
                }

            if name == "remember":
                return self._remember(str(args.get("key") or ""), str(args.get("value") or ""), str(args.get("category") or "preference"))

            if name == "recall":
                facts = self._recall(str(args.get("query") or ""))
                return {"count": len(facts), "facts": facts}

            if name == "forget":
                return self._forget(str(args.get("key") or ""))

            if name == "search_primary_sources":
                q_str = str(args.get("query") or "").strip()
                limit = max(1, min(10, int(args.get("limit") or 5)))
                results: List[dict] = []
                seen_urls = set()

                def _is_toc_like(title_s: str, url_s: str) -> bool:
                    tl = title_s.lower()
                    ul = url_s.lower()
                    if any(tok in ul for tok in ("/index", "table-of-contents", "category:", "special:")):
                        return True
                    if any(tok in tl for tok in ("table of contents", "book index", "full index")):
                        return True
                    # WisdomLib book-level/parva-level index pages have no "section"/"chapter"
                    if "wisdomlib.org/hinduism/book/" in ul and ul.endswith(".html"):
                        if "parva" in tl and "section" not in tl and "chapter" not in tl:
                            return True
                    return False

                def _add(title_s: str, url_s: str, src_tag: str) -> None:
                    if not (url_s and url_s.startswith("http") and url_s not in seen_urls and len(results) < limit):
                        return
                    if _is_toc_like(title_s, url_s):
                        return
                    seen_urls.add(url_s)
                    results.append({"title": title_s, "url": url_s, "source": src_tag})

                # 1. Local curated primary_sources in configs/topics_config.json
                try:
                    tcfg = json.loads((STUDIO_ROOT / "configs" / "topics_config.json").read_text(encoding="utf-8"))
                    q_words = {w for w in q_str.lower().split() if len(w) > 3}
                    for entry in tcfg.get("primary_sources") or []:
                        title_e = str(entry.get("title") or "")
                        if any(w in title_e.lower() for w in q_words):
                            for u in str(entry.get("url") or "").split(","):
                                _add(title_e, u.strip(), str(entry.get("source") or "curated_primary"))
                except Exception:
                    pass

                # 2. Vertex AI Google Search grounding (works reliably from GCP datacenter IPs)
                if len(results) < limit and self.project:
                    tok = self._token()
                    if tok:
                        try:
                            host = "aiplatform.googleapis.com" if self.location == "global" else f"{self.location}-aiplatform.googleapis.com"
                            s_url = f"https://{host}/v1/projects/{self.project}/locations/{self.location}/publishers/google/models/{self.model}:generateContent"
                            payload = {
                                "contents": [{"role": "user", "parts": [{"text": f"Find authoritative primary sources (prefer WisdomLib, Wikisource, Britannica, research sites over Wikipedia) for: {q_str}"}]}],
                                "tools": [{"googleSearch": {}}],
                            }
                            req = urllib.request.Request(
                                s_url,
                                data=json.dumps(payload).encode("utf-8"),
                                headers={"Authorization": f"Bearer {tok}", "Content-Type": "application/json"},
                            )
                            with urllib.request.urlopen(req, timeout=30) as resp:
                                sdata = json.loads(resp.read().decode("utf-8"))
                            chunks = (sdata.get("candidates") or [{}])[0].get("groundingMetadata", {}).get("groundingChunks") or []
                            for ch in chunks:
                                web = ch.get("web") or {}
                                uri = str(web.get("uri") or "")
                                wtitle = str(web.get("title") or q_str)
                                if not uri:
                                    continue
                                # Resolve Google grounding redirect URL so source_fetcher gets the direct page
                                if "vertexaisearch.cloud.google.com/grounding-api-redirect" in uri:
                                    try:
                                        r_req = urllib.request.Request(uri, method="HEAD", headers={"User-Agent": "Mozilla/5.0"})
                                        with urllib.request.urlopen(r_req, timeout=8) as rr:
                                            uri = rr.geturl()
                                    except Exception:
                                        try:
                                            r_req = urllib.request.Request(uri, headers={"User-Agent": "Mozilla/5.0"})
                                            with urllib.request.urlopen(r_req, timeout=8) as rr:
                                                uri = rr.geturl()
                                        except Exception:
                                            continue
                                _add(wtitle, uri, "vertex_google_search")
                        except Exception as e:
                            log.warning(f"search_primary_sources Vertex grounding error: {e}")

                # 3. Wikipedia OpenSearch API fallback (never blocked on GCP IPs)
                if len(results) < limit:
                    try:
                        wp_url = "https://en.wikipedia.org/w/api.php?" + urllib.parse.urlencode({
                            "action": "opensearch", "search": q_str, "limit": limit, "namespace": 0, "format": "json"
                        })
                        req = urllib.request.Request(wp_url, headers={"User-Agent": "AlmightyAnandStudio/2.0"})
                        with urllib.request.urlopen(req, timeout=10) as resp:
                            wdata = json.loads(resp.read().decode("utf-8"))
                        for wtitle, wlink in zip(wdata[1], wdata[3]):
                            _add(wtitle, wlink, "wikipedia_search")
                    except Exception as e:
                        log.warning(f"search_primary_sources Wikipedia fallback error: {e}")

                return {"query": q_str, "count": len(results), "results": results}

            if name == "get_config":
                fname = Path(str(args.get("filename") or "")).name
                cfg_path = (STUDIO_ROOT / "configs" / fname).resolve()
                if not fname.endswith(".json") or cfg_path.parent != (STUDIO_ROOT / "configs").resolve() or not cfg_path.exists():
                    return {"ok": False, "error": f"Config not found or disallowed: {fname}"}
                return {"ok": True, "filename": fname, "data": json.loads(cfg_path.read_text(encoding="utf-8"))}

            if name == "update_config":
                fname = Path(str(args.get("filename") or "")).name
                key_path = str(args.get("key_path") or "").strip()
                value_json = str(args.get("value_json") or "")
                cfg_path = (STUDIO_ROOT / "configs" / fname).resolve()
                if not fname.endswith(".json") or cfg_path.parent != (STUDIO_ROOT / "configs").resolve() or not cfg_path.exists():
                    return {"ok": False, "error": f"Config not found or disallowed: {fname}"}
                if not key_path:
                    return {"ok": False, "error": "key_path is required"}
                new_val = json.loads(value_json)
                data = json.loads(cfg_path.read_text(encoding="utf-8"))
                keys = key_path.split(".")
                cur = data
                for k in keys[:-1]:
                    if k not in cur or not isinstance(cur[k], dict):
                        cur[k] = {}
                    cur = cur[k]
                cur[keys[-1]] = new_val
                cfg_path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
                return {"ok": True, "filename": fname, "key_path": key_path, "new_value": new_val}

            if name == "retry_instagram_upload":
                from agents.telegram_bot import TelegramApprovalBot
                pid = str(args.get("production_id") or "latest")
                if self.dry_run:
                    return {"ok": True, "dry_run": True, "production_id": pid}
                ok, msg = TelegramApprovalBot().retry_instagram_upload(pid)
                return {"ok": ok, "message": msg}

            if name == "check_git_status":
                branch = subprocess.check_output(["git", "branch", "--show-current"], cwd=str(STUDIO_ROOT)).decode().strip()
                status = subprocess.check_output(["git", "status", "-s"], cwd=str(STUDIO_ROOT)).decode().strip()
                recent = subprocess.check_output(["git", "log", "-n", "5", "--oneline"], cwd=str(STUDIO_ROOT)).decode().strip()
                return {"branch": branch, "status": status or "clean", "recent_commits": recent.splitlines()}

            if name == "get_system_status":
                q = _load_json(QUEUE_PATH, [])
                scheds = [s for s in self._load_schedules() if s.get("active", True)]
                total, used, free = shutil.disk_usage(str(STUDIO_ROOT))
                renders_dir = STUDIO_ROOT / "renders"
                mp4s = sorted(renders_dir.glob("*.mp4"), key=lambda p: p.stat().st_mtime, reverse=True)[:5] if renders_dir.exists() else []
                return {
                    "time_ist": datetime.now(IST).strftime("%Y-%m-%d %H:%M:%S IST"),
                    "queue_count": len(q),
                    "pending_ig_retries": len(_load_json(STUDIO_ROOT / "memory" / "ig_pending.json", [])),
                    "active_schedules": len(scheds),
                    "background_jobs": [j for j in self._active_jobs if j.get("status") == "running"],
                    "recent_jobs": self._active_jobs[-3:],
                    "disk_free_gb": round(free / (1024 ** 3), 1),
                    "recent_renders": [p.name for p in mp4s],
                    "integrations": {
                        "vertex_project": bool(env("GCP_PROJECT_ID")),
                        "instagram_enabled": env_bool("INSTAGRAM_ENABLED", False),
                        "telegram_enabled": env_bool("TELEGRAM_ENABLED", False),
                        "auto_publish": env_bool("AUTO_PUBLISH", False),
                    },
                }

            return {"ok": False, "error": f"Unknown tool: {name}"}
        except Exception as e:
            log.exception(f"Tool '{name}' failed")
            return {"ok": False, "error": str(e)}

    # ── Conversational Turn Loop ──────────────────────────────────────

    def handle_turn(self, user_text: str) -> str:
        """Process one natural-language turn with tool calls + persistent memory."""
        with self._lock:
            history = self._load_history()
            contents: List[dict] = list(history)
            contents.append({"role": "user", "parts": [{"text": user_text}]})

            final_reply = ""
            for _ in range(MAX_TOOL_STEPS):
                try:
                    resp = self._call_vertex(contents)
                except Exception as ve:
                    log.warning(f"Vertex call failed ({ve}); trying Groq fallback...")
                    resp = self._call_groq_fallback(contents)
                cand = (resp.get("candidates") or [{}])[0]
                model_content = cand.get("content") or {"role": "model", "parts": []}
                parts = model_content.get("parts") or []
                contents.append(model_content)

                fn_calls = [p["functionCall"] for p in parts if "functionCall" in p]
                if not fn_calls:
                    texts = [p.get("text", "") for p in parts if "text" in p]
                    final_reply = "\n".join(t.strip() for t in texts if t.strip()).strip()
                    break

                fn_responses = []
                for fc in fn_calls:
                    fn_name = fc.get("name", "")
                    fn_args = fc.get("args") or {}
                    log.info(f"🔧 Tool call: {fn_name}({json.dumps(fn_args, ensure_ascii=False)[:180]})")
                    result = self.execute_tool(fn_name, fn_args)
                    fn_responses.append({
                        "functionResponse": {
                            "name": fn_name,
                            "response": {"result": result},
                        }
                    })
                contents.append({"role": "user", "parts": fn_responses})

            if not final_reply:
                final_reply = "Done, par koi text reply generate nahi hua — /status check karke dekh lo."

            # Save concise user/assistant text turns to persistent memory
            history.append({"role": "user", "parts": [{"text": user_text}]})
            history.append({"role": "model", "parts": [{"text": final_reply}]})
            self._save_history(history)
            return final_reply

    # ── Dynamic Scheduler Tick ────────────────────────────────────────

    def check_due_schedules(self, now: Optional[datetime] = None) -> List[str]:
        """Run any due one-shot or daily schedules through the agent itself."""
        now_ist = (now or datetime.now(IST)).astimezone(IST)
        today_str = now_ist.strftime("%Y-%m-%d")
        hhmm = now_ist.strftime("%H:%M")
        items = self._load_schedules()
        changed = False
        outputs: List[str] = []

        for entry in items:
            if not entry.get("active", True):
                continue
            due = False
            run_at = (entry.get("run_at_iso") or "").strip()
            daily = (entry.get("daily_time") or "").strip()
            if run_at:
                try:
                    target = datetime.fromisoformat(run_at.replace("Z", "+00:00")).astimezone(IST)
                    if now_ist >= target:
                        due = True
                        entry["active"] = False
                        changed = True
                except Exception:
                    continue
            elif daily and entry.get("last_run_date") != today_str:
                if hhmm >= daily:
                    try:
                        dh, dm = map(int, daily.split(":"))
                        sched_dt = now_ist.replace(hour=dh, minute=dm, second=0, microsecond=0)
                        if (now_ist - sched_dt) <= timedelta(minutes=15):
                            due = True
                            entry["last_run_date"] = today_str
                            changed = True
                    except Exception:
                        continue

            if due:
                log.info(f"⏰ Executing scheduled task '{entry['label']}' ({entry['id']})")
                try:
                    reply = self.handle_turn(f"[SCHEDULED TASK: {entry['label']}] {entry['instruction']}")
                    msg = f"⏰ Scheduled: {entry['label']}\n\n{reply}"
                except Exception as e:
                    msg = f"⏰ Scheduled task '{entry['label']}' failed: {e}"
                outputs.append(msg)
                if self.notify_fn:
                    self.notify_fn(msg)

        if changed:
            self._save_schedules(items)
        return outputs


def main():
    parser = argparse.ArgumentParser(description="Almighty Anand Live Conversational Studio Agent")
    parser.add_argument("--chat", action="store_true", help="Interactive turn-by-turn terminal chat")
    parser.add_argument("--ask", type=str, default=None, help="Run one natural-language turn")
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()

    agent = StudioAgent(dry_run=args.dry_run)
    if args.ask:
        print(agent.handle_turn(args.ask))
        return
    if args.chat:
        print("🤖 Almighty Anand Studio Agent (type 'exit' to quit, '/reset' to clear memory)")
        while True:
            try:
                user_in = input("\nYou > ").strip()
            except (EOFError, KeyboardInterrupt):
                print()
                break
            if not user_in:
                continue
            if user_in.lower() in ("exit", "quit"):
                break
            if user_in.lower() == "/reset":
                agent.reset_history()
                print("Agent > Memory cleared.")
                continue
            print(f"\nAgent > {agent.handle_turn(user_in)}")
        return

    print(json.dumps({"model": agent.model, "tools": [t["name"] for t in TOOL_DECLARATIONS]}, indent=2))


if __name__ == "__main__":
    main()
