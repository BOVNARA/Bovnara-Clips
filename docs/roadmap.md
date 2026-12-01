# Roadmap

Bovnara-Clips is the production engine behind two revenue tracks. Track A pays first;
Track B compounds slowly and doubles as a portfolio.

## Decision (2026-12-01)
Locked: **Track A, agency video ads**, built on this pipeline, with a reusable cast of
digital characters (including the owner's twin) and product-accurate shots. Track B
(faceless YouTube) reuses the same cast and engine later.

## Positioning

| | Track A: agency video ads | Track B: faceless YouTube |
|---|---|---|
| Who pays | UK brands, monthly retainer | YouTube ads, later sponsors and products |
| Time to first revenue | Weeks (one signed client) | Months (1,000 subs + 4,000 watch hours before monetization) |
| What the pipeline adds | Video ads, which the agency skill only makes "when asked" today | Long-form explainers at near-zero cost per video |
| Evidence of value | Client CTR and CPA before vs after | Retention, CTR, subscribers |
| Main risk | Getting clients | YouTube demonetizing low-effort mass-produced content |

Pairs with `/anthropic-skills:ad-creative-studio` (teardown, create, refine) for Track A.

## Phase 0: owner actions (do these first)
- [ ] Rotate every key pasted in chat: fal, Higgsfield, Hugging Face. Put new ones in
      `~/.supercmo/.env` or `.env.local` yourself.
- [ ] Merge branch `claude/upbeat-carson-079s4l` into `main` on GitHub.
- [ ] Load about $5-10 of fal credit and set a spend cap in the fal dashboard.
- [ ] Choose a pilot: one prospect brand URL (Track A) and/or one niche (Track B).
- [ ] Confirm the chosen video provider's plan allows commercial use.

## Phase 1: prove real output (Track A first)
- [ ] Run `projects/demo-sunset` on fal (about $1.75): first real renders, check cost
      estimates against the bill, start filling `knowledge/learnings.md`.
- [x] Product-ad mode: animate the client's real product photo (image-to-video) so the
      product stays exact. Needed for the agency's anti-slop rule.
- [x] Cast of digital characters with reference-to-video, consent guard and private photos.
- [ ] Owner: add photos + consent for `cast/me`. Generate portraits for nadia, marcus, leo
      (~$1 each budgeted) and check each one by eye.
- [ ] Output ad sizes 1:1, 4:5, 9:16 with safe zones (no key text in top 14% / bottom 20%
      of 9:16) and a text overlay instead of generated text.
- [ ] Outreach sample: 3 video concepts for one prospect from a teardown, labelled as
      spec work.

## Phase 2: finishing
- [ ] Voiceover (Piper, free and local; ElevenLabs for premium).
- [ ] Word-timed captions (Whisper, free), burned in.
- [ ] Music bed and loudness normalization.
- [ ] Finalize step: re-render or upscale only approved shots to 1080p, with the cost shown first.

## Phase 3: Track B, long-form explainers
- [ ] Niche research with vidIQ data (search volume, competition, outliers). Test halal /
      Islamic personal finance against 4-6 alternatives before committing.
- [ ] Sourced scripts: every factual line carries a citation; finance videos carry a
      "not financial advice" disclaimer.
- [ ] Visuals: free stock (Pexels key), charts drawn from real data, generated shots only
      for hooks and key moments.
- [ ] Pilot: 3 videos, then judge on retention and CTR before scaling.

## Phase 4: feedback loop and automation
- [ ] Pull creative-level CTR/CPA (clients) and retention/CTR (channel) into
      `knowledge/learnings.md` after every drop or upload.
- [ ] Deploy the pipeline to Render for unattended batch runs once Phases 1-2 are proven.
- [ ] Automated tests for the CLI.
