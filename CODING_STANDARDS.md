# Coding standards

These are the judgement-call rules a linter cannot enforce. Reviewers: hold every diff to them.

- **Tests assert behavior, not formatting.** Quote style and line wrapping are Prettier's job. Match source with quote-agnostic regexes (e.g. `["']`) and never pin a statement to one line; if a test breaks because Prettier reflowed code, the test is wrong.
- **Single source of truth for domain data.** Trip type / airline configs live in `modules/airlines.js`. Tests import them via `test/setup.js`; never copy config literals into test files. If you find yourself retyping a config value, stop and import it.
- **New checks are guardrails, not rules.** Prefer a deterministic check (linter rule, pre-commit step, CI job) over prose in this file. Only judgement calls live here.
