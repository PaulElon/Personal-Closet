# CLAUDE.md

The project guide for all agents (Claude Code, Codex, others) is **[AGENTS.md](AGENTS.md)**. Read it, then [docs/PROGRESS.md](docs/PROGRESS.md).

Claude-specific notes:
- Prefer small, verifiable slices: one feature + its tests + a PROGRESS.md line per commit.
- Before claiming done, run `npm run verify` (or `PW_CHROME=1 npm run e2e` where WebKit can't be installed) and report the exact pass counts.
- Do not add static imports of `three`, `@sparkjsdev/spark` or `@imgly/background-removal` outside `src/three/*` and `src/lib/bgremove.ts`.
