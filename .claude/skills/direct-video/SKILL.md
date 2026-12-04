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

## 4. The novel, then the prompt
Read `knowledge/learnings.md` first. Then, in `prompts.json`, write every shot in two layers:

1. **`scene` (the novel).** Write the moment as prose from a screenplay-novel: the story
   beat, what the character feels, the atmosphere, light, texture, sound, smell, heat.
   Full artistry, no word limit. This is where the storytelling lives.
2. **Direction fields, distilled from the scene:** `framing`, `camera` (a named move),
   `subject` (a key from `characters`), `action` (one visible action), `setting`,
   `atmosphere`, `lens`, `lighting`, `sound`. Turn unfilmable senses into filmable ones:
   heat into shimmer, cold into breath fog, smell into a closed-eye inhale.

Put each character's fixed description in `characters` and the film's look in `look`
once; the compiler inserts them verbatim into every prompt so shots stay consistent.

**Digital characters and products** (strongest consistency):
- `npm run clip -- cast list` shows the cast. Use one as `"host": "@cast:nadia"`; any shot
  whose `subject` or `refs` names it goes to the model with its reference images.
  The owner's twin is `@cast:me` (needs their photos and consent first; see `cast/README.md`).
- Client products go in `products` with real photos in `projects/<slug>/assets/`. For the
  hero product shot set `start_image` so the exact photo is animated. Never let the model
  invent the product.
- Reference and image modes run on `fal` only.
For dialogue-heavy pieces use the SuperCMO `writing-video-scripts` skill.

```bash
npm run clip -- compile <slug>
```
Builds each model prompt, checks it and writes `projects/<slug>/compiled.md` (scene
beside the exact prompt). Fix every error; fix each warning you agree with. Generation
refuses to run while errors remain.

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
Rewrite only shots that scored low: adjust the scene first, then the fields, then
re-run `compile`. Say in `iterations.md` what failed and what you changed. Regenerate just those shots:
```bash
npm run clip -- generate <slug> --shots shot-a,shot-b --yes
```
Stop after 3 passes or when a pass doesn't raise the score, then report to the user.
Add each lesson to `knowledge/learnings.md` (date, project, model, what failed, what
fixed it) so the next project starts smarter.

## 8b. Final quality (after the user approves the drafts)
Set `"resolution": "720p"` and re-render the approved shots, then upscale:
```bash
npm run clip -- upscale <slug> --to 1080p            # dry run with cost
npm run clip -- upscale <slug> --to 1080p --yes
npm run clip -- upscale <slug> --to 4k --tier pro --shots hero --yes
npm run clip -- stitch <slug> --final
```
Never generate natively at 1080p/4K unless an upscaled shot visibly lacks detail.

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
