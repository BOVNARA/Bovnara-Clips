# Learnings

What the pipeline has learned, across projects. Read before writing prompts; add to it
after every review pass. One bullet per lesson: model, what happened, what fixed it.
Mark anything not yet confirmed by a real render as (untested).

## General prompt craft
- Order: framing + camera move, subject + action, setting, atmosphere, lens, lighting,
  look, sound. The compiler enforces this. (untested on real renders)
- One action per shot; multi-step actions in short shots tend to be skipped or blended.
  (untested)
- Feeling words ("beautiful", "epic") give the model nothing to draw; describe what is
  visible. (untested)

## Seedance 2.5 (fal and Higgsfield)
- Prices on fal are per 1,000 video tokens, so 720p costs about 2.25x 480p. Draft at 480p.
- Native tiers: Flash 480p/720p; US 480p/720p/1080p/4K (no native 2K). Upscaling a 720p
  take with the ByteDance upscaler ($0.0072/s standard, 10x for pro) is far cheaper than
  native 1080p/4K. (prices from fal API 2026-12-04; quality untested)
- Duration 4-30 s; aspect ratios 21:9, 16:9, 4:3, 1:1, 3:4, 9:16; generates audio by default.

## Log
<!-- Newest first. Format: YYYY-MM-DD, project, model: lesson. -->
