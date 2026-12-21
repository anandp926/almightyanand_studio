# Session Notes — 2026-12-16

## Built & Updated Today
1. **Dynamic Vector Character & Scene Engine** (`remotion/src/vector/`):
   - Added `VectorCharacter.tsx` (Kurzgesagt-style 50/50 split-shaded geometric characters with `headCount` 1/3/4, era-accurate `modern_suit` lapels/tie vs `royal_cloak`, `hairStyle`, `glasses`, auto-blink, speaking mouth animation, props).
   - Added `DynamicVectorScene.tsx` (multi-layer 3D parallax, grounded dark foreground stage, `shotType` framing for `object_closeup` / `character_medium` / `split_reveal`).
   - Also created experimental `LlmVectorScene.tsx` + `agents/vector_art_director.py` (currently bypassed in `editor_ffmpeg.py` because Groq fallback cannot draw reliable raw `<path>` SVGs).
2. **Script, Renderer & QA Upgrades** (`agents/`):
   - `script_director.py`: Added `character_bible`, `shot_type`, `choreography`, flexible story duration (`80–180+` words, `8–14` cues), and `_is_pure_english_cue()` to block full English lines.
   - `editor_ffmpeg.py` & `remotion_renderer.py`: Skip raster image generation in `vector_motion` mode and route `dynamic_vector` / `shotType` to `VectorMotionShort`.
   - `qa_judge.py`: Added `visual_craft_ok` vision check.
   - `configs/topics_config.json` & `trend_scout.py`: Added 15 `mythic`/`mystery`/`psychology` Wikipedia topics, raised `max_fetch=6`, and blocked dry academic/tax keywords.

## Published Today (2026-12-16)
- `DNA Mystery Unveiled #Shorts`: https://youtube.com/shorts/4t6qPdlkBuQ
- `Laser Se Quantum Raaz! #Shorts`: https://youtube.com/shorts/ESjInEp1Vs8
- `Brahma ke 4 Sir Ka Secret #Shorts`: https://youtube.com/shorts/49oBMrbJl5o
- `Kailasa Temple Ellora Ka Impossible Secret! #Shorts`: https://youtube.com/shorts/MkINVI4xcII
- `memory/publish_queue.json` pruned and cleared (`[]`).

## Next Steps for Tomorrow
1. Boost `mythic` / `mystery` / `psychology` story scores over routine `livemint_money` FD-rate news in `trend_scout.py`.
2. Test a fresh end-to-end `--run-once` cycle with the new flexible-duration + strict-Hinglish rules (`script_director.py`).
3. If/when a free/funded image generator (`HF_TOKEN`, Imagen, or Spot GPU) is enabled, revisit Route 2 (`Mythology Retold` flat-vector character sprites + `rembg`).

---

# Session Notes — 2026-12-21 to 2026-12-22

## Published Videos (Mahabharat Anime Series)
- **Part 1 (Abhimanyu Chakravyuh):** YT `https://youtube.com/shorts/nSxd1PXst40`
- **Part 2 (Arjun Ki Pratigya & Jayadratha Vadh):** YT `https://youtube.com/shorts/ktmmKzYSdBw` | IG `https://www.instagram.com/reel/DhM69I3uP-3/`
- **Part 3 (Karna vs Arjun: Chariot Wheel Curse):** YT `https://youtube.com/shorts/QbsJ-pm4t2g` | IG `https://www.instagram.com/reel/DhNMVp9OeuB/`
- **Part 4 (Karna vs Arjun: Jab Suraj Gayab Ho Gaya / Anjalika Astra):** YT `https://youtube.com/shorts/mXY5_bG7ZSQ` | IG `https://www.instagram.com/reel/DhOHw2dSDtA/` (QA `10.0/10`, `short_20261221_160739.mp4`)
- **Next Episode:** Part 5 (final climax / aftermath of Karna's fall or next Mahabharat arc).

## Infrastructure & Pipeline Upgrades
- **VM:** `almightyanand-studio` (`asia-south1-a`, downsized `e2-standard-2` → **`e2-medium`** + 2 GB `/swapfile`, saving ~$30/mo; `39 GB` free disk).
- **Service:** `almighty-telegram-bot.service` (`active`, `@anand_studio_bot`, `chat_id=9215868524`).
- **Vertex AI:** `gemini-3-flash-preview` (scripts, `StudioAgent`, Google Search grounding) + `gemini-2.5-flash-image` (9:16 anime art) billed to `almighty-anand-studio`.
- **Instagram Upload (`da51bbb`):** Retired flaky `rupload.facebook.com` (~34s `ProcessingFailedError`). Switched to official Meta **`video_url`** via private Mumbai bucket `gs://almighty-anand-ig-tmp` (`asia-south1`, public access prevention ON, 1-day auto-delete, GCE ADC v4 signed URLs via `iamcredentials.googleapis.com` + `roles/iam.serviceAccountTokenCreator`). Temp blobs deleted immediately after publish. Added 1s stream-copy remux (`AAC 128k / 48 kHz +faststart`).
- **QA & Retry Fixes (`96b3439`, `9a1f926`):** Image QA failures force fresh images (`reuse_cache=False`); non-image retries reuse cached shots. Fixed `visual_craft_ok` false positive so consistent character design across different frames is rewarded rather than penalized as twin clones.
- **Telegram / StudioAgent Fixes (`6c2d19c`, `171896e`, `bcf1e7b`):**
  - Full Meta JSON error bodies surfaced on HTTP failures.
  - Failed IG cross-posts saved to `memory/ig_pending.json` with inline **Retry Instagram Upload** button + `retry_instagram_upload` tool.
  - Live job milestone pings (voice ready → rendering → QA fail + fresh retry → QA pass).
  - Automatic Groq (`llama-3.3-70b-versatile`) fallback when Vertex AI fails.
  - TOC/index page filtering in `search_primary_sources` (skips WisdomLib parva/index pages).
  - Explicit YT/IG token-expiry alerts prompting user to regenerate tokens.
- **Best IST Upload Cadence (>1 video/day):** `12:30 PM` (Lunch) + `8:30–9:00 PM IST` (Prime), optional 3rd slot `6:00–6:30 PM IST`. Generate ~1.5–2 hrs ahead.

## Known Remaining / Watch Items
- Token expiry: YT consent screen Testing→Production & long-lived IG token (bot now alerts clearly if either expires).
- Vertex AI `429` image throttling (~10 min for 13 shots with backoff).
- GCP Billing Budget Alert (`$30 / $50 / $80`) not yet enabled in Console.
- Pre-existing failing tests from pillar pivot: `tests/test_grounding.py` (6), 2 `test_trend_scout.py` tests, 8 `remotion/src/Root.tsx` TS warnings.
- Local `configs/prompt_rules.json` has an unstaged runtime counter diff.
