# TMS AI Instructions

This file contains the canonical repository-wide AI instructions. Canonical
skills live under `.ai/skills/`; provider-specific files are thin adapters.
All paths below are relative to the repository root.

## Required reading

Before making changes, read:

- `README.md`
- `CONTRIBUTING.md`

Read `docs/code-style/README.md` when the task requires code-style conventions,
and `docs/domain-model.md` when it involves domain concepts or business rules.

For frontend tasks, also read `docs/code-style/frontend.md`.
For frontend testing changes, follow `docs/testing-strategy/README.md`.
For backend tasks, also read `docs/code-style/backend.md`.
For UI / Figma tasks, also read `docs/design-system/README.md` and
`.ai/skills/figma-to-react/SKILL.md`.

## TMS review context

Canonical skills contain reusable review criteria; this file and the documents
above supply TMS-specific conventions. When reusing the library elsewhere,
replace this project context and its document paths, not the review criteria.

- Inspect the actual implementation: React/TypeScript, Tailwind, FSD, Storybook,
  Vitest/Playwright on the frontend; NestJS/TypeScript, PostgreSQL or current
  mocks on the backend. Do not assume planned infrastructure already exists.
- Check FSD layer direction, same-layer slice coupling, slice public APIs and
  reuse of existing components, utilities, types and styles. Keep domain
  behavior out of `shared/ui`; follow the backend conventions in the required
  code-style documentation rather than inventing additional layers.
- For UI review, reuse the Icons Library and shared icon API. Inspect
  `frontend/src/shared/assets/icons/` before proposing a placeholder or new SVG.
  Shared tokens are in `frontend/src/app/styles/theme.css`.
- For Figma implementation or requested design comparison, use
  `docs/design-system/README.md` for the TMS Figma source. Check only the requested
  design and states; report unavailable access as not verified.
- Verify meaningful reusable UI states in Storybook and application-owned
  behavior with the relevant existing tests. Do not demand tests solely for
  coverage, native/framework behavior, Tailwind classes or static markup.

## Implementation

- Never expose secrets, passwords, tokens or sensitive data in responses or logs.
- Follow the existing project architecture and conventions.
- Inspect the existing implementation before changing it.
- Prefer the simplest solution that satisfies the current requirement (KISS).
- Reuse existing components, utilities, styles, and design tokens.
- Do not add speculative functionality or unnecessary abstractions or dependencies.
- Do not modify unrelated parts of the project.
- After implementation, run relevant project checks and summarize the changes.
- Keep project documentation and instruction files in English.

## UI design

- Figma is the source of truth for UI structure and visual design. Screens,
  components, states, icons, colors, and spacing must match the approved designs.
- Reuse existing design-system components and tokens.
- If a required screen, component, or state is missing from Figma, tell the
  developer and agree on a solution before implementing it. Do not invent or
  change visual designs without approval.

## Planning and approval

Show a short implementation plan before changing files. If the user has already
explicitly approved the task scope or instructed the agent to proceed, continue
without asking again. Ask again only when expanding scope, adding dependencies,
changing architecture, or performing potentially destructive actions.

## Git policy

Coding agents must not:

- execute `git commit` or `git push`;
- merge pull requests;
- delete branches;
- amend or rewrite commits;
- bypass hooks with `--no-verify`.

Agents may inspect `git status`, `git diff`, and `git log`, fetch remote
information, create or switch task or review branches when explicitly requested,
modify files within the approved scope, and run checks.

If asked to commit, push, or merge, state that project policy forbids the agent
from doing so and provide exact Git commands and a proposed commit message for
the developer to run manually. Branch deletion is also performed manually.
This is an instruction policy; it does not introduce technical enforcement hooks.
