# Bovnara-Clips (Claude Code)

@AGENTS.md

## Claude-specific
- `/agency` (`.claude/skills/agency/SKILL.md`) runs the business once `DECISIONS.md` confirms
  an offer. Until then it only proposes. The published offer sheet and manual are drafts.
- The `direct-video` skill (`.claude/skills/direct-video/SKILL.md`) runs the pipeline
  step by step. Use it whenever the user gives an idea or wants a video made or improved.
- SuperCMO skills (`writing-video-prompts`, `writing-video-scripts`,
  `researching-competitor-ads`) and the fal, Firecrawl and SuperCMO MCP servers are the
  preferred tools for those stages when available.
- Review contact sheets with the Read tool: actually look at the frames before scoring.
