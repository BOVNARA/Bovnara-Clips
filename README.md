# Bovnara-Clips

**Start here.** Read `DECISIONS.md` first: it is the one source of truth for direction,
offer and price. Everything else is either a tool or a draft.

## Where things stand
- **Built and working:** an AI video pipeline (idea → script → prompts → cheap drafts → review
  → upscale → final cut), a reusable cast of digital characters, compliance and consent
  templates, and offer/outreach templates.
- **Not yet decided by you:** which paid offer to run. See "The one decision needed now" in
  `DECISIONS.md`.
- **Not yet done:** any paid render, any buyer conversation.

## Map
| Path | What |
|---|---|
| `DECISIONS.md` | Confirmed / Proposed / Dropped, ventures, the one decision needed |
| `agency/private/` (local only) | Your skills inventory, other ventures, prospects, client data |
| `reports/` | Deep research behind the direction |
| `agency/` | Draft offer, playbook and templates (sales, onboarding, compliance, consent, handoff) |
| `docs/video-production.md` | How to produce video: costs per resolution, workflow, templates |
| `src/`, `templates/`, `cast/`, `projects/` | Pipeline code, prompt templates, digital characters, video projects |
| `docs/archive/` | Superseded plans, kept for history only |

## Video pipeline commands
Needs Node 18+ and `ffmpeg`; run `npm install` once. Keys go in `.env.local` or
`~/.supercmo/.env`, never in Git.

```bash
npm run clip -- new <slug> [--from <template>]   # templates: longform-explainer, shortform-reel, product-ad
npm run clip -- compile <slug>                   # build + check prompts -> compiled.md
npm run clip -- estimate <slug>                  # cost of the next run, nothing generated
npm run clip -- generate <slug> --yes            # drafts (paid providers need --yes)
npm run clip -- frames <slug>                    # contact sheets for review
npm run clip -- upscale <slug> --to 1080p --yes  # final quality: 1080p, 2k or 4k (--tier pro)
npm run clip -- stitch <slug> [--final]          # join shots into one video
npm run clip -- cast list                        # digital characters (see cast/README.md)
```

New projects start on the free `mock` provider, so the whole pipeline can be tried at $0.
In Claude Code: `/direct-video` turns an idea into a video; `/agency` runs sales once an offer
is confirmed in `DECISIONS.md`.
