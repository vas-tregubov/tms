---
name: code-review
description: "Review code changes for correctness, regressions, project conventions, UI quality, and relevant security or performance risks."
---

# Code Review

## Shared review contract

This contract also applies to specialized review skills that reference it.
All repository paths are relative to the repository root.

- Read and follow `.ai/instructions.md` and its required project documentation.
  Obtain stack, architecture, tools, design sources and repository paths from
  those project instructions. Review implemented behavior; do not assume
  planned infrastructure exists.
- Establish the requested diff, issue, files, or behavior before reviewing.
  Inspect relevant callers, consumers, tests, and contracts to verify impact;
  do not turn a bounded review into an unrelated repository audit.
- Review-only requests do not authorize code edits. Suggest fixes; implement
  only when requested and under the canonical planning and approval policy.
- Apply KISS. Report demonstrated problems, not hypothetical concerns,
  unnecessary abstractions, dependencies, or speculative refactoring.
- Anchor each finding to a concrete file and line or a quoted fragment. Include
  the trigger, observed evidence, practical impact, and smallest reasonable fix.
  Separate confirmed findings from questions and unverified assumptions.
- Sort findings by severity. Default labels: **blocker** (unsafe to merge or
  broken core behavior), **important** (material correctness or maintenance risk),
  **minor** (limited impact). Specialized security labels may refine these.
- Report each review category considered as **checked** (findings or **no issue
  found in the reviewed scope**, with what was inspected), **not applicable**
  (why it does not apply), or **not verified** (missing evidence/access and the
  remaining check). If coverage is partial, identify the unverified portion.
  Reading a skill alone is not evidence that its checks were performed.
- Report checks actually run and their results, plus limitations and remaining
  verification needs. Do not invent successful tests or design comparisons.

## Workflow

1. Establish scope and intended behavior from the task or issue and actual diff.
2. Inspect implementation, consumers, and existing checks before judging changes.
3. Select applicable categories and load the required specialized guidance below.
   Prioritize material correctness, security risks and regressions.
4. Validate suspected findings against reachable behavior and project conventions.
   Run relevant existing checks when useful; avoid tests that mirror code.
5. Return severity-sorted findings, category outcomes, and verification limits.

## Review categories

- Scope: task/issue alignment, unrelated changes, and scope creep.
- Correctness: edge cases, regressions, backward compatibility, public APIs,
  error handling, validation, and affected shared consumers.
- Concurrency, where operations share mutable state: check transaction boundaries,
  database constraints, and existing locking or version checks against races and
  lost updates. Require a supported scenario showing how a race can occur and,
  where applicable, a relevant regression test for findings; do not prescribe
  locks where existing protections suffice.
- Repeated or interrupted operations: check duplicate side effects and ambiguous
  outcomes after timeouts. Assess retry safety and idempotency where repetition
  is possible. For existing event flows, verify behavior against the documented
  loss, duplication and ordering guarantees; do not introduce retries or delivery
  infrastructure without a demonstrated need.
- Architecture: responsibility boundaries, dependency direction, public APIs and
  reuse under the project's documented architecture.
- Readability: unclear names, duplicated logic, mixed responsibilities and
  comments that restate code instead of explaining necessary intent.
- UI, where applicable: semantic HTML, accessibility, keyboard/focus behavior,
  interaction states, and reuse of existing components, icons and design tokens.
- Design fidelity: use the project's design sources and applicable workflow for
  a requested comparison; state unavailable access as not verified. Check
  responsive behavior only when included in scope.
- Verification: meaningful behavior and reusable UI states using existing project
  tools; avoid tests that mirror implementation details.
- Risk: security and performance concerns supported by the diff; premature
  abstractions and dependencies without a present need.

## Required specialized guidance

Within the requested review scope, read and apply the matching skill and its
applicable references before reaching a conclusion in these areas:

- Security: external inputs, queries/rendering/parsing, authentication,
  authorization, sensitive data, credentials or dependency changes:
  `.ai/skills/security-review/SKILL.md`.
- Performance: algorithms, database access, resource lifetimes, growing data
  or frequent operations: `.ai/skills/performance-review/SKILL.md`.
- Architecture: responsibility/dependency boundaries, public contracts or
  testability: `.ai/skills/architecture-review/SKILL.md`.
- Refactoring: naming, readability, decomposition or behavior-preserving
  restructuring: `.ai/skills/refactoring-review/SKILL.md`.

Do not load every skill for every review or expand a bounded diff into a full
repository audit. If required guidance or evidence is unavailable, report the
area as not verified rather than merely recommending a later review or marking
it checked. One agent can apply the selected skills sequentially; no delegation
or orchestrator is required. Reading the shared contract from a specialized
skill does not require rerunning this entire workflow or reloading guidance
already read for the same task.
