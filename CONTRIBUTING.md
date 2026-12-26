# Contributing

Thanks for helping make the Crew Timeout Calculator better. It is an MIT-licensed FOSS project used by flight crew, and contributions of every size are welcome:

- **Bug reports** — wrong math, broken layouts, confusing wording.
- **Feature requests** — new trip types, airlines, exports, accessibility.
- **Data corrections** — airport or time-zone mappings, contract limits. Cite your source.
- **Docs and tests** — always appreciated.

One ground rule: this is a safety-adjacent tool. Numbers must match documented contract rules, and every behavior change ships with a test. When in doubt, open an issue first so we can talk about the approach.

## Development setup

Nothing to install for the app itself — it is plain HTML and JS. The test suite needs Node 18+:

```bash
git clone https://github.com/KiLLAH-WHALE/crew-timeout-calculator.git
cd crew-timeout-calculator
python3 -m http.server    # optional: serve the app at http://localhost:8000
npm test                  # run the suite
```

Optionally turn on the pre-commit guard once per clone. It blocks commits while the suite is red:

```bash
git config core.hooksPath .githooks
```

Formatting is enforced by Prettier (a lint-staged pre-commit hook and CI both check it). Run `npm run format` before committing if unsure.

## Testing

```bash
npm test                    # quiet wrapper: bash scripts/test.sh
node --test test/*.test.js  # raw runner, same tests
bash scripts/test.sh test/ui.test.js   # a single file
```

96 tests, all passing, split by module:

- `test/engine.test.js` (15). Standard `EST`-to-`PST` conversion, midnight rollover, day offset, alignment, negative remaining time, the full `recalculate` adapter across green, yellow, red, and rollover, and the clock and duration parsers and formatters, including right-to-left durations and 24-hour clock parsing.
- `test/trip-type.test.js` (16). The per-type duty formulas (`15:00 or SKD+2:00`, fixed `15:00`, `SKD+2:00`, `16:00 or SKD+3:00`, `SKD+3:00`), `SKD` caps, the one-minute-over convention, and input validation.
- `test/time-zone.test.js` (11). Zone offsets, daylight-saving conversion, round-trip shifts, and half-hour/45-minute offset parsing.
- `test/alignment-policy.test.js` (12). The `now < report - 180` day-alignment rule at its boundaries.
- `test/ui.test.js` (23). Airline bar, airline palette and release-aware labels, trip-type placeholder and forced selection, release default, click, reset and airline reselection, time-zone selects, international airport search (code, city, and country matching; shared zones by city; auto-detected options outside the US zones), pure transitions and view models, receipt primary and audit lines, status tier boundaries (31, 30, 1, 0, -34) with exact class and style tokens, rollover and time-zone-shift badges, purity and determinism, the adapter's exact output, and DOM entry integration.
- `test/entry.test.js` (9). Digit entry sequences and leading zeros, backspace caret mapping, selection and select-all backspace, blur normalization for clock and duration policies, adapter side effects, purity and determinism.
- `test/theme.test.js` (10). `darkMode: 'class'`, `Theme.applyMode` setting `data-theme` and `.dark` together, the pre-paint head script, `prefers-color-scheme` used only for the initial default, and no `@media (prefers-color-scheme)` in our CSS. This is the guardrail described in [THEMING.md](THEMING.md).

The DOM tests load `index.html` in a `node:vm` sandbox with a small fake DOM (`FakeElement` and `FakeClassList`) and call the app's namespaces and `recalculate(state)` directly. The module tests load `modules/*.js` directly. `appState` is not exported; tests pass a state object to `recalculate`.

Rules for tests: assert behavior, not formatting, and import config from `modules/airlines.js` via `test/setup.js` instead of copying literals. See [CODING_STANDARDS.md](CODING_STANDARDS.md).

## How to add an airline

1. Open `modules/airlines.js` and locate the `AIRLINES` config object.
2. Add a new airline entry following the existing schema:
   - `id`, `name`, and `colors` (`headerBg`, `primary`, `accent`, `pillActiveBg`, and so on).
   - `reportTerm`, such as `'Report Time'` or `'Check-In'`, and `releaseTerm`, such as `'Release'` or `'Debrief'`, plus `releaseOptions`.
   - `tripTypes` array with `maxSkdMinutes` and `maxDutyMinutes`. The formulas come from `modules/trip-type.js`; a new formula shape needs a branch there and a test.
3. Add tests covering the new transitions and view models in `test/ui.test.js`, and the relevant module test if a limit or formula changes.
4. Run `npm test`, check both light and dark mode across mobile and desktop viewports, and open a pull request.

## Domain vocabulary

Read [GLOSSARY.md](GLOSSARY.md) before naming anything. The codebase is strict about it: "Option Off Point" is the term, never "timeout" or "cutoff" in user-facing strings.

## Theming

If your change touches colors or the light/dark switch, read [THEMING.md](THEMING.md) first. Its four touchpoints are guarded by a test.

## Submitting changes

1. Fork the repository and branch from `main`.
2. Keep changes focused — one concern per pull request.
3. Make sure `npm run check` (lint + tests) and `npm run format` pass. CI runs prettier, ESLint, and the tests on your PR.
4. Open a pull request against `main` with a short description of what and why, and link the issue it closes.

Questions? Open an issue — it is the right place for design talk.
