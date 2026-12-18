# Flight Crew Duty & Timeout Calculator

A fast, mobile-first 24-hour duty time calculator designed for flight crew members to quickly determine their exact **Option Off Point** (the minute a duty period exceeds contractual limits due to delays) across US time zones.

> **FOR EDUCATIONAL PURPOSES ONLY**
> Verify all legality figures and calculations against your official company work rules and contract.

---

## What it does

Enter your report time (check-in), scheduled duty (SKD), last-leg block time, and release type, pick your origin and current station's US time zone, and the calculator shows the **Option Off Point** — the exact minute your duty would exceed the contractual limit — in your current time zone, along with a live status banner and an expandable audit trail of the arithmetic.

---

## Features

- **Strict 24-Hour Clock & Live RTL Entry:** All times use 24-hour `HH:MM` formatting with right-to-left digit entry (`5` → `00:05` → `00:51` → `05:14`) for fast one-handed mobile input. Entry behavior is backed by a pure reducer that owns the display value and caret position.
- **Trip Type Rules Engine:** Supports multiple rotation categories (`DOM/INTL Single Day`, `Multi-Day`, `Exception Markets`, `Transoceanic`, and `Ultra Long Range`) with dynamic `SKD` (Scheduled Duty Day) prompts. Trip type has no default — the user must choose one, and the app says `MISSING TRIP TYPE` until they do.
- **Origin & Current US Time Zone Conversion:** Automatically shifts your Option Off Point from your report station's time zone (`EST`, `CST`, `MST`, `PST`, `AKST`, `HST`) to your current station's time zone.
- **Three-Tier Live Status Banner:**
  - **Green (`TIME REMAINING`):** More than 30 minutes remaining (`T-H:MM`).
  - **Yellow (`CAUTION // TIME REMAINING`):** 30 minutes or less remaining (`T-00:30` down to `T-00:01`).
  - **Red (`OVER MAX // DUTY EXCEEDED`):** Duty limit exceeded (`H:MM OVER MAX`).
- **Auditable Calculation Math:** Expandable receipt breakdown showing every step from report time to Option Off Point.
- **Consistent Light/Dark Theme:** One switch drives the whole page (see [THEMING.md](THEMING.md)).
- **Multi-Airline Ready:** Modular `AIRLINES` configuration object allowing custom liveries, verbiage (`reportTerm`: *Report Time* vs. *Check-In*; `releaseTerm`: *Release* vs. *Debrief*), and contractual limits.

---

## How the Calculation Works

```text
Option Off Point (Origin TZ) = Report Time + Max Duty Limit + 0:01 - Last Leg Block - Release
Option Off Point (Local TZ)  = Option Off Point (Origin TZ) ± Time Zone Shift
```

The `+ 0:01` is the **one-minute-over convention**: the displayed limit is `maxDutyMinutes + 1`. The calculation is normalized to a 24-hour (mod-1440) clock, and when the current time is more than 3 hours before report time (in the current time zone), the duty day is treated as the next day (`now + 1440`) before computing remaining time.

---

## Architecture

Zero build step, zero dependencies: the app is `index.html` plus four plain-JS modules loaded with `<script src>` tags. Tailwind and the fonts come from CDNs. The inline `<script>` is thin wiring around pure modules:

- **Data** — `AIRLINES` (theme, `reportTerm`/`releaseTerm`, release options, trip type limits) and `US_TIMEZONES` (EST/CST/MST/PST/AKST/HST).
- **`modules/trip-type.js`** — `createTripTypeAdapter(config)` turns declarative trip-type config into the duty-formula adapter (`calcMaxMins`, SKD capping, validation).
- **`modules/time-zone.js`** — `createTimeZoneAdapter(US_TIMEZONES)`: offset lookup and DST-aware conversion via `Intl`.
- **`modules/alignment-policy.js`** — the midnight-alignment rule as an injected policy.
- **`modules/engine.js`** — `computeDutyClock(input, adapters) → DutyClockResult`. Pure: no DOM access, no side effects. Applies mod-1440 normalization, the alignment rule, and returns the max extension, total duty limit, origin and final Option Off Points, time-zone shift, reported time in the current zone, aligned now, and remaining minutes.
- **`appState`** (`let`) — the single source of truth for the active airline, selected trip type, selected release, live-clock sync, and math-drawer state.
- **`UI` namespace — Airline UI (C2):** pure transition functions (`selectAirlineTransition`, `tripTypeTransition`, `releaseTransition`, `releaseResetTransition`), view models (`airlineBarView`, `airlineLabels`, `tripTypeOptions`, `tripTypeView`, `releaseOptionsView`, `timeZoneOptions`), and write-only renderers (`renderAirlineBar`, `renderTripTypeSelect`, `renderReleaseOptions`, `renderTimeZoneSelects`). Wiring reads `appState`, produces a new state, and calls the renderers; it owns no policy.
- **`UI.receiptView(result, context)` — Receipt/status (C3):** turns an engine result plus presentation context into `{ primary, dayRolloverBadge, tzShiftBadge, status, receipt }`, and `UI.renderReceipt(view)` writes it to the DOM. The three status tiers, the rollover badge, the time-zone-shift badge, and the exact class/style tokens live here.
- **`Entry` namespace — Live entry policy (C1):** `reduceEntry(state, action)` is a pure reducer over `{ value, selectionStart, selectionEnd }` with `digit`, `backspace`, and `normalize` actions. `normalizeBlurValue(value, policy)` is a pure blur normalizer parameterized by `{ kind: 'clock' | 'duration', defaultFormatted, allowEmpty }`.
- **`Theme`** — `resolveMode()` (saved override → OS preference → light), `paletteFor(airline, mode)`, and `applyMode(mode, airline)`, the only runtime writer of the theme. See [THEMING.md](THEMING.md).
- **`recalculate(state = appState)` — the thin adapter:** reads the DOM inputs, parses them into the engine's input shape, calls `computeDutyClock`, builds the receipt view, and renders it. It contains no calculation or presentation policy.

The pure modules are the test surface; the DOM adapters get smoke tests only. That separation is why the restructuring was possible without changing any user-visible behavior.

### Repository layout

```text
.
├── index.html                 # markup + wiring: data tables, appState, UI/Entry/Theme, DOM adapters
├── modules/
│   ├── engine.js              # computeDutyClock + formatters/parsers (pure)
│   ├── trip-type.js           # createTripTypeAdapter — duty formulas per trip type
│   ├── time-zone.js           # createTimeZoneAdapter — offsets & DST conversions
│   └── alignment-policy.js    # midnight-alignment rule
├── test/
│   ├── engine.test.js         # 15 tests — engine math, parsers/formatters, recalculate adapter
│   ├── trip-type.test.js      # 16 tests — per-type formulas, SKD caps, validation
│   ├── time-zone.test.js      # 10 tests — offsets, DST, conversions
│   ├── alignment-policy.test.js # 12 tests — day-alignment rule boundaries
│   ├── ui.test.js             # 19 tests — transitions, view models, renderers, adapter, DOM entry
│   ├── entry.test.js          #  9 tests — live-entry reducer and blur normalizer
│   └── theme.test.js          # 10 tests — single source of truth for light/dark
├── scripts/test.sh            # quiet test-run wrapper (filters host toolchain noise)
├── .githooks/pre-commit       # runs the suite before every commit (opt in, see Testing)
├── THEMING.md                 # the four theme touchpoints and their guardrail test
├── GLOSSARY.md                # domain terminology
└── README.md
```

### Design notes

The restructuring followed a strict order (Airline UI view-models → receipt/status view-model → live-entry policy → engine seams) with exact parity and characterization tests before each split, and each slice committed separately. Differential harnesses compared the old inline logic against the new pure functions before the old code was removed; today's test suite is the permanent guard.

---

## Quick Start & Deployment

Zero build step and zero runtime dependencies (Tailwind and Google Fonts load from CDNs).

1. **Run Locally:** Open `index.html` in any desktop or mobile web browser. (Because modules load with `<script src>`, use a local server if your browser blocks `file://` subresources: `python3 -m http.server`.)
2. **Host on GitHub Pages:**
   - Push your work to the `main` branch of this repository.
   - Go to **Settings → Pages**, select the `main` branch (`/root`), and click **Save**.
   - GitHub Pages then serves `index.html` from that branch; later commits to `main` update the site.

Deployment uses the built-in GitHub Pages branch deploy — no build, no workflow. The test suite is guarded at commit time instead, by an opt-in pre-commit hook (see below).

---

## Testing

Only Node's built-in test runner is required (no dependencies to install):

```bash
npm test              # quiet wrapper: bash scripts/test.sh
node --test test/     # raw runner, same tests
bash scripts/test.sh test/ui.test.js   # a single file
```

**Turn on the pre-commit guard once per clone** (it blocks commits while the
suite is red):

```bash
git config core.hooksPath .githooks
```

91 tests, all passing, split by module:

- `test/engine.test.js` (15) — standard EST→PST conversion, midnight rollover/day offset/alignment, negative remaining time, the full `recalculate` adapter across green/yellow/red/rollover, and the primitive parsers/formatters (including right-to-left durations and 24-hour clock parsing).
- `test/trip-type.test.js` (16) — the per-type duty formulas (`15:00 or SKD+2:00`, fixed `15:00`, SKD+2:00, `16:00 or SKD+3:00`, SKD+3:00), SKD caps, the one-minute-over convention, and input validation.
- `test/time-zone.test.js` (10) — zone offsets, DST-aware conversion, and round-trip shifts.
- `test/alignment-policy.test.js` (12) — the `now < report − 180` day-alignment rule at its boundaries.
- `test/ui.test.js` (19) — airline bar, airline palette and release-aware labels, trip-type placeholder and forced selection, release default/click/reset and airline reselection, time-zone selects, pure transitions and view models, receipt primary/audit lines, status tier boundaries (31/30/1/0/−34) with exact class and style tokens, rollover and time-zone-shift badges, purity/determinism, the adapter's exact output, and DOM entry integration.
- `test/entry.test.js` (9) — digit entry sequences and leading zeros, backspace caret mapping, selection/select-all backspace, blur normalization for clock and duration policies, adapter side effects, purity/determinism.
- `test/theme.test.js` (10) — `darkMode: 'class'`, `Theme.applyMode` setting `data-theme` and `.dark` in lockstep, the pre-paint head script, `prefers-color-scheme` used only for the initial default, and no `@media (prefers-color-scheme)` in our CSS. This is the guardrail described in [THEMING.md](THEMING.md).

The DOM tests load `index.html` in a `node:vm` sandbox with a small fake DOM (`FakeElement`/`FakeClassList`) and call the app's namespaces and `recalculate(state)` directly. The module tests load `modules/*.js` directly. `appState` is not exported; tests pass a state object to `recalculate`.

---

## Contributing & Adding New Airlines

Contributions—especially adding configurations for additional airlines—are welcome!

### How to Add an Airline

1. Fork the repository and open `index.html`.
2. Locate the `AIRLINES` configuration object in the `<script>` section.
3. Add a new airline entry following the existing schema:
   - `id`, `name`, and `colors` (`headerBg`, `primary`, `accent`, `pillActiveBg`, etc.)
   - `reportTerm` (e.g. `'Report Time'` or `'Check-In'`) and `releaseTerm` (e.g. `'Release'` or `'Debrief'`), plus `releaseOptions`
   - `tripTypes` array with `maxSkdMinutes` / `maxDutyMinutes` (the formulas come from `modules/trip-type.js`; a new formula shape needs a branch there and a test)
4. Add tests covering the new transitions and view models in `test/ui.test.js` (and the relevant module test if a limit or formula changes).
5. Run `npm test`, check both light and dark mode across mobile and desktop viewports, and open a Pull Request.

---

## Documentation

- [THEMING.md](THEMING.md) — the single light/dark switch: its four touchpoints, why they must stay in sync, and the test that enforces it.
- [GLOSSARY.md](GLOSSARY.md) — the domain vocabulary used by the calculator and the code: **Option Off Point**, **Duty Limit**, **Last Leg Block**, **Release**, **Report Time**, **Scheduled Duty (SKD)**, **Time Zone Shift**, **Trip Type**, **Receipt**, and **Status Tier**. It also names terms to avoid (for example, *Timeout*/*cutoff* for Option Off Point) so terminology stays consistent as the code grows.

---

## License

This project is licensed under the **MIT License** — see the [LICENSE](LICENSE) file for details.
