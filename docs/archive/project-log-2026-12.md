> **Superseded.** Kept for history only. Current decisions: `DECISIONS.md`.

# Project log

Decisions and history, so any person or agent can pick up where the last one stopped.
No secrets here.

## 2026-11-28 to 2026-11-30: first build session
- Tried Higgsfield SDK with Seedance 2.5: setup worked, the first real request failed
  with "Not enough credits". The single-file example was removed at the user's request.
- Installed the SuperCMO toolkit as a Claude Code plugin (`supercmo@superCMO-skills`)
  and set a fal key for it; its image and video capabilities report ready.
- Added the Hugging Face MCP server (needs sign-in) and looked at Bright Data MCP
  (free tier 5,000 requests/month, not connected yet).
- Decided the core is a repo-local pipeline, not ad-hoc tool calls: CLI in `src/`,
  one folder per project in `projects/`, free mock provider for $0 runs.
- Added the two-layer shot: `scene` (the novel) and direction fields that compile to
  the model prompt, plus a checker that blocks known prompt flaws.
- Moved the workflow to `AGENTS.md` so other agents share it; `CLAUDE.md` imports it.
- 2026-12-01: locked Track A (agency video ads). Added the cast (`cast/`): owner twin
  `me` plus synthetic presenters nadia, marcus, leo; reference and image modes on fal
  Seedance 2.5 Flash; consent guard; real photos git-ignored because the repo is public.
- 2026-12-02: deep research (`reports/AI video agency path to 1M.md`). Repositioned from
  "AI video agency" to a creative testing service sold on client CPA; faceless YouTube
  parked; twin limited to the agency's own labelled marketing.
- Not done yet: a real paid generation, image-to-video keyframes for character
  consistency, captions, voiceover, 1080p finalization, Render deploy.
