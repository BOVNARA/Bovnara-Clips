---
name: direct-video
description: Turn a rough idea into a finished AI video - write the brief, research, write a cinematic director's script and shot list, write model prompts, generate drafts, review, iterate and stitch. Use when the user gives an idea, concept, product, niche or audience and wants a video, clip, ad, short, reel or script made, or asks to improve, regenerate or iterate on an existing project in projects/.
---

# Direct a video from a rough idea

The user is not expected to write prompts. You reverse-engineer everything from a
one-line idea. Paths are relative to the repo root. All work lives in
`projects/<slug>/`; follow the stages in `CLAUDE.md` in order.

## 0. Start the project
```bash
npm run clip -- new <slug>
```
Creates `brief.md`, `script.md`, `prompts.json`, `iterations.md` and `renders/`.
The project starts on the free `mock` provider.

## 1. Brief
Fill `brief.md` from what the user said. Infer niche, audience, platform, length,
aspect ratio and tone yourself and mark each guess `(assumed)`. Ask only for what
you cannot infer, and always for the **budget cap** before any paid stage.

## 2. Research (free first)
Before writing, look at what already works for this audience: trends, hooks,
competitor ads, comments. In order of cost:
1. Built-in web search and Firecrawl search.
2. SuperCMO skills: `researching-competitor-ads`, `identifying-competitors`.
3. Bright Data MCP if the user has connected it (free tier: 5,000 requests/month).

Write 3-5 findings at the top of `script.md` (hooks that hold, visual tropes, words
the audience uses).

## 3. Director's script
Fill `script.md`: logline, a hook that works in the first 2 s with no sound,
beats, and the shot list table. Every shot gets framing, camera angle and move,
lens, lighting, action, VO, sound and transition. Fix the look (palette, grade,
grain) and each character's description once, then reuse them word for word.
For long scripts or voiceover use the SuperCMO `writing-video-scripts` skill.
When asked for variants, write each as its own project (`<slug>-genz`, `<slug>-luxury`).

## 4. Prompt pack
Write one prompt per shot into `prompts.json`. Use this order in every prompt:

> **framing + camera move.** **subject** (fixed description) **+ action.**
> **setting.** **lens.** **lighting.** **look** (palette, grade, grain). **Sound:** ...

- One action per shot. Name the camera move explicitly (slow push-in, dolly left,
  crane up, orbit, handheld).
- Repeat the character and look text exactly across shots; it holds consistency.
- Describe what is visible, not story or feelings.
- Shot `id`: lowercase, dashes. `duration`: 4-30 s.

For complex shots use the SuperCMO `writing-video-prompts` skill.

## 5. Pick the model, estimate, get approval
Switch `provider`/`model` from mock when the user is ready to pay. Known models
and their prices are in `src/pricing.ts`; `npm run clip -- help` lists them.
Cheapest sensible default: `fal` + `bytedance/seedance-2.5/flash/text-to-video`
at `480p` for drafts. Before adding a new model, check its price with the fal
MCP (`get_pricing`) and add a rate to `src/pricing.ts`.

```bash
npm run clip -- estimate <slug>
```
Show the user the estimate and wait for a yes. Never pass `--yes` without it.

## 6. Generate
```bash
npm run clip -- generate <slug> --yes
```
Without `--yes` a paid provider only prints the estimate. Already-completed shots
are skipped. Every attempt is recorded in `results.json` with its prompt and cost.
The command refuses to go over `budget_usd`.

## 7. Review
```bash
npm run clip -- frames <slug>
```
Writes a 4-frame contact sheet per shot to `projects/<slug>/review/`. **Open each
sheet with the Read tool and look at it.** Score every shot 1-5 on the rubric in
`iterations.md` and log the pass there.

## 8. Iterate
Rewrite prompts only for shots that scored low, saying in `iterations.md` what
failed and what you changed. Regenerate just those shots:
```bash
npm run clip -- generate <slug> --shots shot-a,shot-b --yes
```
Stop after 3 passes or when a pass doesn't raise the score, then report to the user.

## 9. Finish
```bash
npm run clip -- stitch <slug>
npm run clip -- status <slug>
```
`stitch` joins the latest render of every shot, in order, into
`projects/<slug>/<slug>.mp4`. Then offer: captions (Remotion skills), voiceover
(`generating-audio`, needs ElevenLabs), 1080p finals of the approved shots, or
variants for another audience.

## Rules
- Estimate before every paid call; stop at the budget cap.
- Report a shot as done only when the command printed a completed render.
- Keys come from `.env.local` or `~/.supercmo/.env` (`FAL_KEY`, `HF_CREDENTIALS`).
  Never ask the user to paste a key into chat, never print one.
- Use footage and likenesses only when the user has the rights.

## Gotchas
- Seedance on fal bills by video tokens (width x height x 24 fps x seconds / 1024),
  so 720p costs about 2.25x 480p for the same length. Draft at 480p.
- `stitch` letterboxes any clip whose ratio differs, and adds silence to clips
  without audio, so mixed renders still join.
- Generated videos (`renders/`, `review/`, `*.mp4`) are git-ignored; commit the
  brief, script, prompts, results and iterations.
