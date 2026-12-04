# Bovnara-Clips

Turn a one-line idea into a finished AI video: brief, research, director's script,
shot-by-shot prompts, cheap drafts, review, iteration and a stitched final cut.

Most of the work is done by an AI agent following `AGENTS.md` (shared by Claude Code,
Codex, Cursor and others) and, in Claude Code, the `direct-video` skill. Give it an
idea; it writes the story and the prompts. Each shot has a `scene` (the novel: story,
emotion, senses) and direction fields that compile into the model prompt.

## Setup

```bash
npm install
```

Needs Node 18+ and `ffmpeg`. Keys go in `.env.local` (or `~/.supercmo/.env`), never in Git:

- `FAL_KEY`: fal.ai (Seedance and other video models)
- `HF_CREDENTIALS`: Higgsfield, as `KEY_ID:KEY_SECRET`

## Commands

```bash
npm run clip -- new <slug> [--from <template>]   # create projects/<slug>/ (templates/library)
npm run clip -- compile <slug>                   # build + check prompts -> compiled.md
npm run clip -- estimate <slug>                  # cost of the next run, nothing generated
npm run clip -- generate <slug>                  # dry run for paid providers
npm run clip -- generate <slug> --yes            # generate missing shots
npm run clip -- generate <slug> --shots a,b --yes  # regenerate only these shots
npm run clip -- frames <slug>                    # contact sheets for review
npm run clip -- upscale <slug> --to 1080p --yes  # final quality: 1080p, 2k or 4k (--tier pro)
npm run clip -- stitch <slug> --final            # join upscaled shots -> <slug>.<res>.mp4
npm run clip -- stitch <slug>                    # join shots into <slug>.mp4
npm run clip -- status <slug>                    # per-shot status and spend
npm run clip -- cast list                        # digital characters (see cast/README.md)
```

Shots render in one of three modes, chosen automatically:

| Mode | When | Model (fal) |
|---|---|---|
| text | no cast member, product or start image | Seedance 2.5 Flash text-to-video |
| reference | the shot shows a cast member or product | Seedance 2.5 Flash reference-to-video |
| image | the shot sets `start_image` (exact product photo as first frame) | Seedance 2.5 Flash image-to-video |

New projects start on the free `mock` provider (ffmpeg test patterns), so the
whole pipeline can be tried at $0. Switch `provider` and `model` in
`prompts.json` to generate for real. Generation refuses to exceed `budget_usd`.

## Project layout

```
projects/<slug>/
  brief.md        idea, audience, platform, budget
  script.md       director's script and shot list
  prompts.json    provider, model, settings, one prompt per shot
  results.json    every attempt: status, URL, prompt, estimated cost
  iterations.md   review scores and what changed each pass
  renders/        downloaded clips (git-ignored)
  review/         contact sheets (git-ignored)
  <slug>.mp4      stitched cut (git-ignored)
```

`projects/demo-sunset` is a worked example.
