# Development instructions

Read README.md and docs/ARCHITECTURE.md first. Keep the two game mechanics fixed, distinguish simulated players and fallback questions from real Gemini output, and do not claim user-study results that do not exist.

Keep credentials only in ignored environment files or deployment secret stores. Never print keys or tokens. Only the host may control lifecycle actions; never expose other players' unrevealed answers. Cloud actions and real model calls require the existing free-only checks. Do not enable billing or bypass failed checks.

Use Node 24.x and the lockfile. Check the relevant installed Next.js documentation before changing framework code. Run focused tests for behavior changes, update relevant docs, and do not deploy or change repository visibility without user authorization. Do not spawn sub-agents unless explicitly requested.
