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
