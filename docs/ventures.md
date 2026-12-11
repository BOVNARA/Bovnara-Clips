# Ventures index

One map of every avenue, so any agent (Claude Code, Codex, Muse, another Claude session)
starts from the same picture. Update it when a venture changes state. Last updated 2026-12-11.

**Focus rule:** at most two active revenue projects. Everything else is parked until the
agency has 2 paying clients. A new idea must say what it displaces before any work starts.

| Venture | State | Where it lives | The one blocker | Next action |
|---|---|---|---|---|
| **Creative testing agency** (UK DTC brands; niche not chosen yet) | **EXECUTE** | This repo: `agency/`, `/agency` | No niche chosen; no prospect contacted | Owner picks a niche; then send the first 10 pitches |
| **BOVNARA resale** | KEEP (proof lab) | Outside this repo | None recorded | Use its real product photos as portfolio ads (no paid spend) |
| GTA 6 faceless channel ("Receipts" format) | PARK | Another Claude session, branch `claude/friendly-bell-41i85i` (not reachable from here) | Waiting on a format choice and one verified number | Revisit after 2 agency clients. Research: faceless YouTube to $1M is well under 1% (`reports/AI video agency path to 1M.md`) |
| SmartScout reverse engineering | PARK | Another Claude session on your PC | Go not installed | Revisit after 2 agency clients |
| "/model Sonnet 6.0" planning session | MERGE | Another Claude session (Android) | Asked: path A/B, weekly hours, pilot price | Answered here: path = agency; 10-20 h/week; pilot = £1,250 Founding Sprint |
| Claude to Claude Code migration (Codex commands, REA plugin) | TOOLING | Another Claude session on your PC | Waiting on which commands to run | Only finish if it unblocks the agency |
| ForgeOps automation | PARK | Not in this repo | - | Review after 60 days with zero sales calls, per the operator rules |
| Blazin Bonnets | EXIT | Not in this repo | - | No new work |

## How other tools connect
- **Codex, Cursor, Gemini CLI, Muse:** read `AGENTS.md` at the repo root (the shared rules) and
  this file. For their work to be visible to the others, they must commit it to this repo (or
  a repo listed here). Work left only inside one tool's chat is invisible to the rest.
- **Claude sessions:** this session can read other Claude Code sessions' summaries. Anything
  decided there should end up as a line in this file.
- **Not connected:** there is no Codex or Muse connector in this environment, so nothing here
  can read their chats directly.

## Decision log
- 2026-12-11: removed "modest fashion" everywhere. It came from account-level skills, not the
  owner; the owner never chose it. Niche is open until the owner decides.
- 2026-12-02: direction locked to the agency (deep research).
- 2026-12-11: every open session was blocked waiting on a decision. Consolidated here; the
  agency is the only project that gets new building time until it has 2 paying clients.
- 2026-12-11: rewrote the five account-level agency skills (operator v2.4, client acquisition
  v1.3, research catalogue v1.1, brand revamp v1.1, trend intelligence v1.1) with Operating
  principles: the owner decides direction, no assumed niche or price, evidence labels,
  confirmed-only decisions. Private copies in `agency/private/account-skills/` (not committed:
  they hold personal details). The owner uploads them in claude.ai to replace the old ones.
