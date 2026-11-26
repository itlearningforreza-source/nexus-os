# Contributing — Nexus OS

## Setup

```bash
git checkout -b feat/<short-name> master
npm install
npm run dev
```

## Definition of Done

1. Feature works end-to-end in a browser; screenshots or short video clip in PR.
2. Unit tests: add meaningful tests; new code ≥80% covered (see `docs/A2/coverage.md`).
3. Lint & typecheck pass: `npm run lint && npm run typecheck`.
4. No console.log in production paths; errors logged via `lib/logger.ts`.
5. PR has `/visualise` screenshots + description of changes.

## PR process

- Use `.github/PULL_REQUEST_TEMPLATE/` templates.
- `/visualise` screenshots (design-tokens review).
- Pull request titles: `<type>: <summary>` (feat/fix/docs/refactor/perf/test/chore).
