# Production and growth plan

Cinematic video production for the creative testing agency (`agency/offer.md`), from research
to delivery and upsell. Written 2026-12-04.

**Assumptions** (change any of them and the plan adjusts):
- Client type: UK DTC brands on Meta/TikTok (the locked direction, `docs/roadmap.md`).
- Lead niche: modest fashion for Ramadan/Eid 2027.
- Budget ceiling per client sprint: production spend under £100 (~$125) against a £1,250 fee.
- Provider: fal (funded, key set). Higgsfield is set up in code but its account had no credits.

**What is verified vs not:**
| Claim | Status |
|---|---|
| fal prices (Seedance $0.014 / $0.0214 per 1k tokens; ByteDance upscaler $0.0072/s) | Read from fal's pricing API on 2026-12-04 |
| Seedance token formula (w × h × 24 fps × s / 1024) used for estimates | **Unverified** until the first paid run is compared with the bill |
| Upscaler price being the same at 1080p, 2K and 4K | **Unverified**: fal lists one per-second rate; confirm on first run |
| Retention and hook practices below | General industry knowledge, not channel data (no live channel analytics connected) |
| YouTube "inauthentic content" policy (15 Jul 2025) and 8,000 watch-hour rule (from Feb 2027) | From the research notes in `research_notes/AI video agency path to 1M/` |

---

## 1. Resolution and cost

Per **5-second shot** (same pixel count for 9:16 and 16:9). Seedance 2.5 renders 480p, 720p,
1080p or 4K natively; there is no native 2K. Flash tier stops at 720p.

| Route | Output | Est. cost / 5 s | Quality | Best use |
|---|---|---|---|---|
| Flash 480p draft | 480p | **$0.67** | Rough, fine for judging motion and composition | Concept exploration, spec samples |
| Flash 720p | 720p | **$1.51** | Good production take | Every approved shot's final take |
| 720p + upscale, standard | 1080p / 2K / 4K | **$1.55** | Sharp; adds clarity, not new detail | **Default delivery** (Meta, TikTok, YouTube) |
| 720p + upscale, pro | up to 4K | **$1.87** | Large-model restoration, cinematic | Hero shots, YouTube 4K uploads |
| Native 1080p (Seedance US) | 1080p | $5.20 | Native detail | Only when upscaled detail visibly fails |
| Native 4K (Seedance US) | 4K | $20.80 | Best native | Rarely worth it; 13x the upscale route |

**Per 30-second ad (6 shots):** draft set $4.03, final set via upscale $9.30, native 1080p $31.20,
native 4K $124.80.

**Recommendation:** explore at 480p, render approved shots at 720p, then `upscale --to 1080p`
for social delivery and `--to 4k --tier pro` only for hero and YouTube shots. That is about
70% cheaper than native 1080p and 92% cheaper than native 4K. Upscaling sharpens what is
there; if a face or label needs real detail, re-render that one shot natively.

```bash
npm run clip -- generate <slug> --yes                    # 480p drafts (resolution in prompts.json)
# approve shots; set "resolution": "720p" in prompts.json
npm run clip -- generate <slug> --shots a,b,c --yes      # 720p production takes
npm run clip -- upscale <slug> --to 1080p --yes          # final quality
npm run clip -- upscale <slug> --to 4k --tier pro --shots hero --yes
npm run clip -- stitch <slug> --final                    # -> <slug>.<res>.mp4
```

---

## 2. Phased plan with checkpoints

| Phase | What happens | Tools | Checkpoint (you decide) |
|---|---|---|---|
| **1. Research** | Score competitor long-runners; brand and product analysis | `ad-research-catalogue`, SuperCMO `analyzing-brand`, `analyzing-products`, Firecrawl | Is there a clear gap the client isn't running? If not, don't pitch. |
| **2. Strategy** | Concepts: hook × format × emotion × visual; one bet per concept | SuperCMO `planning-campaigns` (needs the product URL) | Approve which concepts to build |
| **3. Prompt build** | Brief → director's script → shot scenes (novel) → direction fields → `compile` | `/direct-video`, `templates/library/*` | Zero compile errors; estimate under budget |
| **4. Render** | 480p drafts → review frames → 720p takes → upscale → stitch | `npm run clip`, fal | Each shot scores 4+/5 on the rubric, max 3 passes |
| **5. Delivery** | Sizes, copy, compliance check, handoff package | `agency/templates/compliance-checklist.md`, `agency/templates/handoff.md` | Every ad passes QA |
| **6. Upsell** | Results vs the client's current ads; next package | `/agency report` | Winners beat baseline CPA → propose Core |

---

## 3. Retention and hook principles (general industry practice)

- **First 1-3 seconds decide the view.** Motion in frame one; the hook works with sound off;
  open on the most surprising image, not the logo.
- **Five hook levers**, one primary per video: curiosity gap (show the result, hide the how),
  identity (the viewer sees herself), stakes (what she loses by scrolling), social proof (only
  real, verifiable proof; never AI "customers"), reward timing (promise early, pay off on time).
- **No dead frames.** Every 2-3 seconds in short form, something new: a cut, a reveal, a scale change.
- **Pattern interrupts** before attention dips: in long form roughly every 60-90 seconds, a
  change of scale, pace or sound.
- **Chapters re-hook.** A new visual world signals a new chapter in long form.
- **Loops** in short form: end on a frame that matches the first so it replays.
- **Thumbnail and title** (long form): one face or object, one emotion, at most 3-4 words of
  text, and the title answers a question the thumbnail raises without repeating it.

These are encoded in each template as a `beat` on every shot, shown in `compiled.md`.

---

## 4. Prompt template library

In `templates/library/`. Start a project from one:

```bash
npm run clip -- new <slug> --from longform-explainer
npm run clip -- new <slug> --from shortform-reel
npm run clip -- new <slug> --from niche-modest-fashion-ramadan
```

Each shot carries composition (`framing`), `camera` movement, `lens`, `lighting`, pacing
(`duration` + `beat`), colour grade (the pack's `look`), the psychological hook (`beat`) and a
novel-style `scene`. Example shot (from the Ramadan template):

```json
{
  "id": "hook-identity",
  "duration": 4,
  "beat": "HOOK 0-2s, identity: the viewer recognises herself (planning Eid outfits during Ramadan).",
  "scene": "Late evening in Ramadan. The house is quiet after iftar; she stands at her wardrobe with the calm smile of someone who already knows what she'll wear on Eid morning.",
  "framing": "Medium shot, eye level",
  "camera": "slow push-in",
  "subject": "host",
  "refs": ["abaya"],
  "action": "opens a wardrobe door and smiles, reaching for the abaya",
  "lens": "a 50mm lens, shallow depth of field",
  "lighting": "Warm lantern practicals and soft window light at dusk"
}
```

| Template | Format | Shots | Hook structure | Needs before generating |
|---|---|---|---|---|
| `longform-explainer` | 16:9, ~37 s of hero footage | 6 | Cold-open curiosity gap → promise → chapter → pattern interrupt → payoff → open-loop end screen | Portrait for `marcus` |
| `shortform-reel` | 9:16, 18 s | 4 | Pattern interrupt → escalate → reward → seamless loop | Nothing (runs as-is) |
| `niche-modest-fashion-ramadan` | 9:16, 17 s | 4 | Identity → fabric proof (real photo) → Eid outcome → gift offer + CTA | Client's product photos in `assets/` |

Long form note: generate the hero moments only (cold open, interrupts, payoffs). Fill the rest
with narration, real charts and stock footage; generating 10 minutes would cost ~$186 even via
upscaling, and YouTube demonetises templated mass-produced AI content.

---

## 5. Render (Render.com) configuration

**Be clear on roles:** fal does the GPU video generation and upscaling. Render is a hosting
platform: it runs this pipeline's code on a server so jobs run without your laptop, and it can
host delivery pages. Render does not render video itself.

**Not needed for the MVP.** Every generation needs your approval, and runs take minutes from
Claude Code. Add Render when you have 3+ clients and want overnight batch runs.

Draft Blueprint (untested; review before use):

```yaml
# render.yaml (draft): a worker that runs approved jobs from a queue
services:
  - type: worker
    name: clips-worker
    runtime: node
    plan: starter
    buildCommand: npm ci && apt-get install -y ffmpeg || true
    startCommand: npm run clip -- worker   # not built yet: needs a job queue
    envVars:
      - key: FAL_KEY
        sync: false        # set in the Render dashboard, never in the repo
```

Steps when ready:
1. Make the GitHub repo private (client briefs and pipeline must not be public).
2. Confirm the Render workspace ("My Workspace") so Claude can use the Render MCP.
3. Build a `worker` command and a job queue (a Render Key Value instance or a jobs folder).
4. Use a Docker runtime if ffmpeg is unavailable on the native Node runtime.
5. Set `FAL_KEY` as a secret env var in Render; deploy with the Render MCP; check logs.

---

## 6. Client handoff and monetisation

**Handoff package** (per drop; template `agency/templates/handoff.md`):
1. Final renders: 1080p for each placement (1:1, 4:5, 9:16), 4K hero cuts where ordered.
2. Ad copy per ad: primary text, headline, CTA.
3. Prompt library: the project's `prompts.json` and `compiled.md`, so variations can be remade.
4. Usage guide: placements, safe zones, AI-disclosure rules, rights, what not to claim.
5. Results report and next-step recommendations (keep / iterate / retire).

**Pricing logic** (from `agency/offer.md`):
| Package | Price | Production cost (est.) | Gross margin before your time |
|---|---|---|---|
| Founding Sprint (10-12 ads, ~15 s each, 2 passes) | £1,250 | ~$60-100 | ~93% |
| Core (~20 ads/month) | £2,500 founding, £5,000 standard | ~$120-200 | ~93-97% |
| Scale (30+ ads/month) | £8,000 | ~$200-300 | ~97% |

Other revenue lines, later and only with evidence: licensing a client's prompt library for
ongoing self-serve use (+£300-500/month), 4K hero films as one-off projects, and the agency's
own content as lead generation (not ad revenue: see the research report on YouTube odds).

---

## 7. Skills and tools: what to use, and overlaps

| Job | Use | Overlaps (not used) | Why |
|---|---|---|---|
| Run the business | `/agency` | `ai-creative-agency-operator` | Repo skill holds current prices; operator still says £995 |
| Competitor ad research | `ad-research-catalogue` | `ad-creative-studio`, SuperCMO `researching-competitor-ads` | UK scoring method and QA in one place |
| Concepts | SuperCMO `planning-campaigns` | `meta-ad-studio-playbook` | Writes producer-ready concepts; needs the product URL |
| Prompts and scripts | `/direct-video` + `compile` | SuperCMO `writing-video-prompts`, `writing-video-scripts` | Repo gate enforces cast, product photos, budget; SuperCMO skills used for long scripts |
| Video generation | fal via `npm run clip` | SuperCMO `generating-*-videos`, Higgsfield MCP, ElevenLabs video | Budget caps, cost log, review loop; Higgsfield unfunded |
| Upscaling | `npm run clip -- upscale` (ByteDance on fal) | other fal upscalers | Cheapest per second; 1080p/2K/4K |
| Voiceover | ElevenLabs MCP or SuperCMO `generating-audio` | vidIQ audio | Not wired into the CLI yet |
| Hosting / batch | Render MCP | Lovable, Framer | Only when unattended runs are needed |
| Model choice (`/model`) | Opus for strategy and scripts; a faster model for routine batch steps | | Quality where writing matters, speed elsewhere |

## 8. Gaps needing your input

1. **A product URL or photo** for the first real campaign (SuperCMO `planning-campaigns` won't
   start without one).
2. **Confirm the niche** (modest fashion assumed) and **budget ceiling** per sprint.
3. **Confirm the Render workspace** ("My Workspace") before any deploy; make the repo private first.
4. **First paid test** (~$1.75 demo or ~$9 for one 30 s ad) to verify the cost formulas.
5. Portraits for `nadia`, `marcus`, `leo` (~$1 each budgeted) for templates that use them.
