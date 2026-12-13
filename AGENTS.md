# AGENTS.md — Almighty Anand Studio

> Multi-agent autonomous video production, monetization, and channel-management engine.

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────────────────┐
│                           ORCHESTRATOR (24/7 CPU VM)                            │
│  e2-medium · asia-south1-a / us-central1-a · ~$25/mo                            │
├──────────────┬──────────────┬──────────────┬──────────────┬─────────────────────┤
│ CEOPlanner   │ TrendScout   │ ScriptDir.   │ Publisher    │ AnalyticsReviewer   │
│ (Daily Goal) │ (Live RSS)   │ (Hinglish)   │ (Scheduled)  │ (Daily Cron)        │
├──────────────┴──────────────┴──────────────┴──────────────┴─────────────────────┤
│ • MemoryStore (SQLite: `memory/published_topics.db` — 100% Zero Topic Duplication)
│ • Redis 7 (Queue & Cache)                                                       │
│ • OmniRoute Gateway (:8080) — Free-tier routing + token compression             │
│ • FreeLLMAPI (:8081) — Upstream zero-cost LLM aggregator (Groq 120B / Gemini)    │
└──────┬──────────────────────────────────────────────────────────────────────────┘
       │ (Woken on-demand by gpu_controller.py)
       ▼
┌─────────────────────────────────────────────────────────────────────────────────┐
│                             GPU SPOT VM (on-demand)                             │
│  g2-standard-4 · L4 GPU · Spot · max 4.5 hr/day · ~$55/mo                       │
├──────────────┬─────────────────────────────┬────────────────────────────────────┤
│ VoiceStudio  │ Open-Gen-AI                 │ Maestro                            │
│ (:8090)      │ (:8091)                     │ (:8092)                            │
│ Voice/Dubs   │ B-roll Gen                  │ Music & Scoring                    │
└──────────────┴─────────────────────────────┴────────────────────────────────────┘
```

## Agent Registry & CLI Entrypoints

| Agent | Module | CLI Entrypoint | Schedule | Primary Responsibilities |
| :--- | :--- | :--- | :--- | :--- |
| **CEOPlanner** | `agents.ceo_planner` | `python3 -m agents.ceo_planner --run-today` | Daily 05:00 | **North Star Controller**: Enforces $250 / 2.5-month budget, deduplicates via SQLite, plans daily mix (1 16:9 + 2-3 9:16 Shorts), and triggers 3-day style pivots. |
| **MemoryStore** | `agents.memory_store` | Subsystem (`memory/published_topics.db`) | Continuous | Persistent SQLite memory. Stores seen topics, fuzzy jaccard matching, and 3-day AVD retention history. |
| **TrendScout** | `agents.trend_scout` | `python3 -m agents.trend_scout --dry-run` | Every 2h | Scrapes LIVE Google Trends India RSS, Google News India (AI/Finance/Cyber), and tech feeds; cross-checks SQLite so topics are NEVER repeated. |
| **ScriptDirector** | `agents.script_director` | `python3 -m agents.script_director --dry-run` | On trigger | Formulates **strict Hinglish** scripts (*"Bhai, kya aapko pata hai..."*), 10–12 rapid 2.5s shot cards; enforces >75% visual transformation. |
| **MediaDispatcher** | `agents.media_dispatcher` | `python3 -m agents.media_dispatcher --dry-run` | On trigger | Dispatches jobs to VoiceStudio (XTTS/dubs), Open-Gen-AI (B-roll), and Maestro (BGM); manages GPU wake/sleep. |
| **EditorFFmpeg** | `agents.editor_ffmpeg` | `python3 -m agents.editor_ffmpeg --dry-run` | On trigger | Enforces **safe-zone captions** (`MarginV=380`, `y=72%-82%`), cuts every 2-3s, sanitizes glyphs (`₹` -> `Rs.`, zero `□` tofu boxes), and -16 LUFS loudnorm. |
| **Publisher** | `agents.publisher` | `python3 -m agents.publisher --dry-run` | Scheduled | Uploads 16:9 & 9:16 to YouTube; schedules Hindi twin channel; auto-injects tracked affiliate links & pinned comments. |
| **AnalyticsReviewer** | `agents.analytics_reviewer` | `python3 -m agents.analytics_reviewer --dry-run` | Daily 06:00 | Audits audience retention & CTR; logs 3-day metrics; enforces $100/mo budget guardrail. |
| **Orchestrator** | `agents.orchestrator` | `python3 -m agents.orchestrator --dry-run` | Master | Runs the complete 6-stage autonomous production cycle end-to-end. |

## Budget Guardrails ($250 / 2.5-Month Total | $100/mo Cap)

| Resource | Monthly Cap | Daily Soft Limit | Hard Kill Trigger |
| :--- | :--- | :--- | :--- |
| **CPU VM (e2-medium)** | $25 – $29 | — | Never (always-on orchestrator) |
| **GPU Spot (g2-std-4)** | $55 | 4.5 hrs/day | Auto-stop on 5m idle or 4.5h daily limit |
| **LLM APIs (OmniRoute)** | $0.00 | $0.50 | Free-tier fallback chains (Gemini Flash → Groq 120B) |
| **Storage (GCS + disks)** | $10 | — | 30-day lifecycle auto-delete on raw clips |
| **Safety Reserve** | $10 | — | Soft-pause non-essential jobs if burn rate > $3.33/day |
| **Total** | **~$100/mo** | **~$3.33/day** | **Hard Cap ($250 Total across 75 days)** |

## Anti-Demonetization & High-Retention Mandates

1. **No Reused Content**: Never do raw cut-and-reupload of trending videos.
2. **Mandatory Visual Transformation**: Custom B-roll & animations must replace >75% of video duration (`MIN_VISUAL_TRANSFORMATION_RATIO = 0.80`).
3. **Strict Hinglish Language**: Spoken, authentic Indian Hinglish (e.g. *"Bhai, kya aapka account bhi freeze ho sakta hai?"*). Zero textbook English.
4. **Safe-Zone Burnt-In Subtitles**: Captions placed strictly in `y = 72%` to `82%` (`MarginV=380`), avoiding faces, headers, and bottom UI buttons.
5. **Zero '□' Tofu Glyphs**: Automatic sanitization of `₹` to `Rs. ` and stripping unsupported emojis before FFmpeg font rendering.
6. **Fast Cuts (2.0–2.5s)**: Viewers swipe in 2 seconds without visual movement; scene transitions occur every 2.0 to 2.5s.
7. **Dual-Format Output**: Every 16:9 breakdown automatically generates 2–3 vertical 9:16 Shorts/Reels with suspense endings.
8. **Day-1 Revenue**: Tracked affiliate links (AI tools, SaaS, finance) injected into descriptions and pinned comments.

## Production Knowledge & Upgrades (Voice, Remotion & Audio)

- **Google Cloud `Chirp3-HD` Hindi-First Voices** (`agents/voice.py`, `configs/viral_playbook.json`):
  - `narrator` / `narrator_urgent` → `hi-IN-Chirp3-HD-Fenrir` (strong Indian Hinglish accent, energetic hooks/tech/finance).
  - `narrator_deep` / `mythic_hero` → `hi-IN-Chirp3-HD-Orus` (deep, firm, authoritative mythic/aura storytelling).
  - `narrator_smooth` → `hi-IN-Chirp3-HD-Algieba` (smooth Hindi narration for mystery/storytelling).
  - `select_video_narrator()` picks the voice from the script's content/tone; `Chirp3-HD` does not accept `audioConfig.pitch` (omitted automatically).
  - Per-segment `-40 dB` silence trimming (`_trim_silence`) removes trailing TTS dead air while keeping intentional `pause_before` suspense pauses (`0.40s` before `reveal`).
  - `_ROMAN_HINDI_STOPWORDS` in `agents/script_director.py` blocks Romanized Hindi leaks in `tts_text` and triggers an automatic retry so 100% of Hindi words are sent in Devanagari.
- **Broadcast Vocal Mastering & Mood BGM** (`agents/audio_design.py`):
  - `_VOX_FILTER` applies `highpass=f=75`, `+3.0 dB @ 135 Hz` mic warmth, `+2.5 dB @ 3.8 kHz` vocal presence, `acompressor`, sidechain BGM ducking, and `-16 LUFS` normalization.
  - Mood BGM tracks live in `assets/bgm/urgent/`, `assets/bgm/curious/`, and `assets/bgm/calm/`.
- **Remotion Motion Graphics & Word-Pop Captions** (`remotion/`, `agents/remotion_renderer.py`, `agents/caption_sync.py`):
  - `RENDER_ENGINE=remotion` (pinned to `remotion@4.0.100` for macOS 13.5 compatibility) renders `CodeMotionShort` (programmatic SVG/HTML/CSS: `pulse_network`, `warning_shield`, `stat_counter`, `flow_diagram`, `mythic_aura`, `divine_clash`, `svg_rath`, `svg_hanuman`, `svg_krishna_arjun`) or `ViralShort` (mixed `.mp4` B-roll + AI/custom images).
  - `agents/caption_sync.py` uses Groq `whisper-large-v3-turbo` for word-level caption alignment.
- **Faceless & Host Modes** (`agents/host.py`, `configs/visual_style.json`):
  - `HOST_ENABLED=false` in `.env` runs 100% faceless full-screen by default; `assets/character/` holds 5 solid-keyed transparent PNG poses (`idle`, `talk`, `hook`, `reveal`, `cta`) when host mode is enabled.
