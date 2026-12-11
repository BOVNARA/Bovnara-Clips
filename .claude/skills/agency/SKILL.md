---
name: agency
description: Run the creative testing agency from this repo - what to do next, find prospects, build a pitch (teardown, spec concepts, outreach, Loom script), run a client sprint, write results reports, update the pipeline. Use for "agency", "next step", "prospects", "pitch <brand>", "sprint <brand>", "report <brand>", "pipeline", "sell", "outreach", "proposal".
---

# /agency

Runs the agency defined in `agency/` (start with `agency/README.md`). Paths are relative to
the repo root. The owner reads on a phone: lead with the result, keep it short, ask at most
one question and only when blocked. Nothing is sent, published, invoiced or spent without
the owner's explicit yes.

**First read `DECISIONS.md`.** If no offer and niche are Confirmed there, do not prospect or
pitch: reply with "The one decision needed now" from that file and stop. Prices and offer then
come from `agency/offer.md` (or the confirmed offer's own file). They supersede older prices in the
account-level `ai-creative-agency-operator` skill. Use the account skills for method:
`client-acquisition-engine` (targeting, signals, outreach), `ad-research-catalogue`
(teardown scoring, QA), `direct-video` (production).

**Privacy:** real prospects and client data live only in `agency/private/` (git-ignored,
because the GitHub repo is public). Never write a real brand's contact details anywhere else.
If `agency/private/pipeline.md` is missing, copy it from `agency/pipeline.template.md`.

## `/agency` or `/agency next`
Read `agency/private/pipeline.md`. Reply with:
1. The single most valuable next action (overdue follow-ups first, then calls, then pitches,
   then new prospects), and the draft or command to do it.
2. This week's numbers vs targets in `agency/playbook.md`.
3. Kill-switch status if month 6 is near.

## `/agency prospect <niche> [n=10]`
There is no default niche: if the owner hasn't named one, ask before searching. Follow `client-acquisition-engine` targeting: UK DTC brands,
10+ active UK ads, 2-50 staff, values fit, not already with a known creative agency.
Use web search and Firecrawl for candidates; the Ad Library count needs a browser, so mark
unverified counts as `?`. Add rows to the pipeline with stage `prospect`. Show the list and
ask the owner to approve before any outreach.

## `/agency pitch <brand>`
1. Teardown with `ad-research-catalogue` (`research <niche> <brand>`). Save to
   `agency/private/clients/<brand>/teardown.md`. Scores are proxies; say so.
2. 3 spec concepts from the top patterns. Brief each as a project:
   `npm run clip -- new <brand>-spec`, write brief/script/prompts per `direct-video`, use the
   brand's real product photos (start_image), run `compile`, then `estimate`.
   **Ask before any paid generation.** Free alternative: deliver as storyboard briefs.
3. Draft outreach from `agency/templates/outreach.md` (connection note, DM/email, Loom
   script, follow-ups) with one real observation from their ads.
4. Set the pipeline stage to `sample-ready` with the next action and due date.

## `/agency sprint <brand>`
For a paying client (stage `won`). Read `agency/private/clients/<brand>/brief.md` (from
`agency/templates/onboarding.md`). Run teardown → 4 distinct concepts → production via
`direct-video` (cast members only labelled as AI, never as customers; products from real
photos) → every ad through `agency/templates/compliance-checklist.md` → delivery folder in
`agency/private/clients/<brand>/drop-<date>/` with copy for each ad and one line of rationale
per concept. Estimate and get approval before generating.

## `/agency report <brand>`
Fill `agency/templates/sprint-report.md` from the client's Ads Manager numbers (supplied by
the owner). Only real numbers; flag low spend as low confidence. Recommend keep / iterate /
retire and the next package. Log in `agency/private/clients/<brand>/metrics.md`.

## `/agency proposal <brand>` / `/agency call <brand>`
Fill `agency/templates/proposal.md` from call notes, or prepare the one-page call brief from
`agency/templates/discovery-call.md`.

## Rules
- Client policy and halal terms: `agency/offer.md`. Decline and note why.
- No fake reviews or testimonials; no AI person as a customer; no competitor assets.
- Spec work goes only to that brand, labelled "spec concepts, not affiliated with <brand>".
- Never claim results the agency doesn't have.
