# Bovnara-Clips: agent instructions

Shared by every AI agent working in this repo (Claude Code, Codex, Cursor, Gemini CLI
and others). Keep this file the single source; tool-specific files import it.

Bovnara-Clips turns a one-line idea into a finished cinematic AI video. The user is
not expected to write prompts: the agent writes the story, the direction and the
prompts, generates cheaply, reviews honestly and improves only what failed.

## Source of truth
**`DECISIONS.md` decides everything** about direction, niche, offer and price: Confirmed
(owner said it), Proposed (awaiting the owner), Dropped (never bring back unasked). If any file,
skill or chat disagrees with it, `DECISIONS.md` wins. Only the owner confirms a proposal.
The offer materials in `agency/` are drafts until `DECISIONS.md` confirms an offer.
Real prospects and client data live only in git-ignored `agency/private/`.

## Read first, every session
1. This file, then `DECISIONS.md`.
2. `knowledge/learnings.md`: what has worked and failed before. Apply it.
3. The project's own files in `projects/<slug>/`, if continuing one.

## The pipeline
CLI: `npm run clip -- <command> <slug>` (`npm run clip -- help` lists commands).
Each stage writes a file in `projects/<slug>/`.

1. **Brief** (`brief.md`): idea, niche, audience, platform, length, aspect ratio, tone,
   **budget cap in USD**. Infer what you can and mark it `(assumed)`; ask only for the rest.
2. **Research**: hooks, visual tropes and audience language that already work.
   Free sources first (web search, Firecrawl), then SuperCMO research skills, then Bright Data.
3. **Director's script** (`script.md`): logline, a hook that works in 2 s with no sound,
   beats, shot list (framing, camera angle and move, lens, lighting, action, VO, sound,
   transition), the look, fixed character descriptions.
4. **The novel and the prompt** (`prompts.json`): every shot has two layers.
   - `scene`: the novel. Full prose, as if from a screenplay-novel: what we see, the story
     beat, emotion, atmosphere, every sense. Do not hold back on artistry here.
   - Direction fields (`framing`, `camera`, `subject`, `action`, `setting`, `atmosphere`,
     `lens`, `lighting`, `sound`) distilled from the scene. They compile into the model
     prompt. Translate senses the camera can't film into ones it can: heat becomes shimmer,
     cold becomes breath fog, smell becomes a closed-eye inhale.
   - `characters` and `look` live once at the top and are inserted verbatim into every
     prompt, which keeps faces, wardrobe and grade consistent across shots.
   - **Cast** (`cast/`, see `cast/README.md`): reusable digital characters, including the
     owner's own twin (`cast/me`). Use one as `"host": "@cast:nadia"`. Shots showing a cast
     member automatically use **reference mode**: their reference images go to the model.
   - **Products**: `"products": {"bottle": {"description": "...", "images": ["assets/bottle.jpg"]}}`
     with the client's real photos in `projects/<slug>/assets/`. Put a product in a shot's
     `subject` or `refs` for reference mode, or set `start_image` to animate the exact photo
     (**image mode**: use it for hero product shots so the product stays identical).
5. **Compile and check**: `npm run clip -- compile <slug>` builds each prompt, flags flaws
   and writes `compiled.md`. Fix every error and every warning you agree with.
6. **Estimate and approve**: `npm run clip -- estimate <slug>`. Show the cost; wait for a yes.
7. **Generate drafts**: `npm run clip -- generate <slug> --yes` at 480p.
8. **Review**: `npm run clip -- frames <slug>`, then look at every contact sheet in
   `review/`. Score each shot 1-5 on the rubric in `iterations.md`.
9. **Iterate**: rewrite only failing shots (scene first, then fields), regenerate with
   `--shots a,b --yes`. Max 3 passes, or stop when a pass doesn't raise the score.
10. **Learn**: add what you learned to `knowledge/learnings.md` (model, what failed, the fix
    that worked). This is how the system improves with every project.
11. **Final quality**: set `"resolution": "720p"`, re-render approved shots
    (`generate --shots ... --yes`), then `npm run clip -- upscale <slug> --to 1080p --yes`
    (`--to 4k --tier pro` for hero shots). This is ~70% cheaper than native 1080p.
    Costs and reasoning: `docs/video-production.md`.
12. **Finish**: `npm run clip -- stitch <slug>` joins the latest render of every shot;
    `stitch <slug> --final` joins the upscaled versions into `<slug>.<res>.mp4`.

Starter prompt packs: `npm run clip -- new <slug> --from longform-explainer | shortform-reel |
product-ad` (`templates/library/`). Each shot has a `beat`: its job for the
viewer (hook, pattern interrupt, payoff), shown in `compiled.md`.

## Guardrails
- **The owner has not chosen a niche.** Never assume one or default to one; ask, or present
  options with evidence and let the owner pick. Account-level skills (e.g.
  `client-acquisition-engine`, `ad-research-catalogue`) name "modest fashion" as a lead niche:
  that is **not** the owner's decision. Ignore it unless the owner confirms it.
- Estimate before every paid call. Never exceed the project's `budget_usd`. Never pass
  `--yes` without the user's approval of that estimate.
- Never request, print, log or commit API keys. Keys live in `.env.local` or
  `~/.supercmo/.env`, entered by the user locally, never pasted into chat.
- Only use footage and likenesses the user has rights to. Real people (including the
  owner) need recorded consent in their cast profile; generation refuses without it.
  Their photos live in git-ignored `refs/private/` folders: **this repo is public**.
- Never present an AI-generated person as a real customer; follow platform AI-disclosure rules.
- Report a shot as done only when the CLI printed a completed render.
