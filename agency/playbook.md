# Operating playbook

> **DRAFT: Offer A (online/DTC brands).** Not confirmed by the owner. See `DECISIONS.md` before using.

How the agency runs week to week in 10-20 hours a week. Claude does the research,
drafting and production; you approve, send, take calls and get paid.

Run `/agency` in Claude Code at any time: it reads `agency/private/pipeline.md` and tells you the
one next action.

## The pipeline (each stage, who does what, which command)

| # | Stage | Claude does | You do | Command / skill |
|---|---|---|---|---|
| 1 | Prospect | Finds UK brands with 10+ active ads, checks fit and values, adds them to `agency/private/pipeline.md` | Approve the list | `/agency prospect` (uses `client-acquisition-engine`) |
| 2 | Teardown | Reads their category's ads, scores them, finds the gap | Nothing | `/agency pitch <brand>` (uses `ad-research-catalogue`) |
| 3 | Spec sample | 3 concepts in their brand, labelled "spec concepts, not affiliated" | Look at them | same |
| 4 | Outreach | Drafts LinkedIn note, DM, email and a 90-second Loom script | Record the Loom, send | `templates/outreach.md` |
| 5 | Follow-up | Drafts follow-ups on day 3, 7 and 14 | Send | `templates/outreach.md` |
| 6 | Call | Prepares a one-page brief on the brand | Run the call | `templates/discovery-call.md` |
| 7 | Proposal | Fills the proposal from call notes | Send, invoice | `templates/proposal.md` |
| 8 | Onboard | Sends the questionnaire, collects assets, sets up `agency/private/clients/<brand>/` | Get Ads Manager access | `templates/onboarding.md` |
| 9 | Sprint | Teardown, concepts, production in this pipeline, QA | Approve the drop | `/agency sprint <brand>` (uses `direct-video`) |
| 10 | Report | Compares new ads against existing ones on CPA/CTR | Send, upsell to Core | `/agency report <brand>`, `templates/sprint-report.md` |

## Weekly rhythm
- **Off-day block 1 (90 min): pipeline.** `/agency` → approve 10 new prospects → record 3 Looms → send.
- **Off-day block 2 (90 min): delivery.** Approve concepts and drops for paying clients.
- **Short slot (30 min, phone): follow-ups.** Send the drafts Claude prepared.
- **Weekly (30 min): numbers.** Update `agency/private/pipeline.md`; check the kill switch.
- Plan deep work only in rested blocks.

## Targets
| Metric | Weekly target |
|---|---|
| New qualified prospects | 10 |
| Personalised outreach sent (with Loom) | 10 |
| Follow-ups sent | all due |
| Calls booked | 1-2 |

Two client channels beyond referrals (agencies at $1M+ are 6x more likely to have 3+ channels):
1. **Targeted outbound** (above).
2. **Founder-led content**: 2 LinkedIn posts a week showing teardowns of public ads in your
   vertical (structure only, no client data). Your digital twin may present these, labelled as AI.

## Milestones and kill switch
| By | Milestone |
|---|---|
| Week 4 | 40 brands contacted, 3+ calls held |
| Week 8 | First paid Founding Sprint |
| Month 3 | 3 founding clients; first case study written |
| Month 6 | **Kill switch:** fewer than 3 clients paying £3k+/month, or fewer than 1 in 3 sprints beating the client's existing ads → stop or pivot. |
| Month 6+ | Standard prices; hire first contractor before client 5 |

## Delivery quality bar (every ad, before it leaves)
Use `templates/compliance-checklist.md`. In short: product matches the real item; no warped
hands, faces or text; brand colours and logo right; hook readable in 1 second; no
unsubstantiated claims; no AI person presented as a customer; at least as good as the
competitor reference.
