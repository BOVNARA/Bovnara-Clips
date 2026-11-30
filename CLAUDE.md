# Bovnara-Clips: how Claude works in this repo

Read this first, every session. It is the standing workflow for turning any idea into
finished AI video, and improving it with each pass. The `direct-video` skill
(`.claude/skills/direct-video/SKILL.md`) has the step-by-step commands; the CLI is
`npm run clip -- <command> <slug>` (see README).

## The pipeline

Run these stages in order. Each stage's output is a file in `projects/<slug>/`, so work
survives between sessions and every iteration can be compared with the last.

### 1. Brief
Capture, or ask for only what's missing:
- the idea, niche, target audience, platform (TikTok, Reels, Shorts, YouTube, ad)
- length, aspect ratio, tone
- **budget cap in USD** for this project

Save as `brief.md`.

### 2. Expand into a director's script
Turn the idea into a full cinematic treatment:
- logline, hook (first 2 seconds), story beats, payoff, call to action
- a **shot list**, one row per shot: shot #, duration, framing (wide/medium/close/macro),
  camera angle and movement (dolly, crane, orbit, handheld, push-in), lens feel,
  lighting, subject action, dialogue or voiceover, sound/music, transition
- 2-3 **variants** for different audiences or niches when asked

Use research before writing: trends, competitor ads and audience language
(Bright Data, Firecrawl, SuperCMO research skills). Save as `script.md` and `shots.json`.

### 3. Prompt pack
Write one generation prompt per shot, in the shape the chosen model wants
(use the SuperCMO `writing-video-prompts` skill). Respect model limits, e.g. Seedance 2.5:
4-30 s, 480p/720p/1080p, 16:9, 4:3, 1:1, 3:4, 9:16, 21:9. Save as `prompts.json`.

### 4. Utility first
Generation runs through code in this repo, not ad-hoc calls: a script that reads
`prompts.json`, submits each shot, waits, saves URLs and stitches the result.
Deploy it to Render when it needs to run without a person at the keyboard.

### 5. Generate (cheap first)
- Generate **drafts** first (e.g. Seedance `draft: true`, 480p) for every shot.
- Finalize at 1080p only the shots that pass review.
- Voiceover: ElevenLabs. Captions and assembly: Remotion or ffmpeg.
- Providers: Higgsfield, fal, or the SuperCMO MCP. Pick the cheapest one that meets the shot.

### 6. Review and iterate
Score each shot and the whole cut against this rubric:
1. hook lands in the first 2 seconds
2. matches the script (action, framing, camera move)
3. subject and product stay consistent across shots
4. no artifacts (hands, text, faces, physics)
5. pacing and audio fit the platform

Rewrite prompts **only for shots that fail**, then regenerate only those shots.
Log every pass in `iterations.md`: what changed, why, cost, new score.

## Guardrails (always)
- **Estimate cost before every paid call.** Stop and ask when a step would exceed the
  project budget cap.
- Stop iterating after 3 passes, or as soon as a pass doesn't improve the score.
  Then report and ask.
- Never request, print, log or commit API keys. Keys live in `.env.local` or
  `~/.supercmo/.env`, entered by the user locally, never pasted into chat.
- Only clip or reuse footage the user has rights to.
- Never claim a generation succeeded without a returned video URL.
