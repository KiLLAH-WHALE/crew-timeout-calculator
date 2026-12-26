# Flight Crew Duty & Timeout Calculator

**Live: [crewtimeout.com](https://crewtimeout.com)**

A mobile-first, 24-hour duty time calculator for flight crew. It finds the Option Off Point across US and international stations. The Option Off Point is the minute a duty period passes its contractual limit due to delays.

> For educational purposes only.
> Verify all legality figures and calculations against your official company work rules and contract.

---

## What it does

Enter your report time, scheduled duty, last-leg block time, and release type. Pick the origin and current stations from the US time zones or searchable international airport codes. The current time zone is auto-detected from the device on first load. The calculator shows the Option Off Point in your current time zone. This is the exact minute your duty would exceed the contractual limit. A live status banner and an expandable audit trail of the arithmetic appear with it.

---

## Features

- **Strict 24-hour clock and live RTL entry.** All times use 24-hour `HH:MM` formatting. Digits enter right to left, so typing `5` yields `00:05`, then `00:51`, then `05:14`. This order suits one-handed mobile input. A pure reducer owns the display value and caret position.
- **Trip type rules.** The app supports `DOM/INTL Single Day`, `Multi-Day`, `Exception Markets`, `Transoceanic`, and `Ultra Long Range`. Some trip types prompt for scheduled duty (`SKD`). Trip type has no default. The user must choose one, and the app shows `MISSING TRIP TYPE` until they do.
- **Time zone conversion.** The calculator shifts the Option Off Point from the report station's time zone to the current station's time zone, supporting US zones and international airports across half-hour and 45-minute offsets.
- **Three-tier status banner.**
  - Green, `TIME REMAINING`, means more than 30 minutes remain, shown as `T-H:MM`.
  - Yellow, `CAUTION // TIME REMAINING`, means 30 minutes or less remain, from `T-00:30` down to `T-00:01`.
  - Red, `OVER MAX // DUTY EXCEEDED`, means the duty limit is exceeded, shown as `H:MM OVER MAX`.
- **Receipt.** An expandable breakdown shows every step from report time to the Option Off Point.
- **Theme.** One switch drives the whole page. See [THEMING.md](THEMING.md).
- **Multiple airlines.** The `AIRLINES` config object holds custom liveries, wording, and contractual limits. An airline can call report time 'Check-In' and release 'Debrief'.

---

## How the calculation works

```text
Option Off Point (Origin TZ) = Report Time + Max Duty Limit + 0:01 - Last Leg Block - Release
Option Off Point (Local TZ)  = Option Off Point (Origin TZ) ± Time Zone Shift
```

The `+ 0:01` is the one-minute-over convention. The displayed limit is `maxDutyMinutes + 1`. The calculation normalizes to a 24-hour clock, modulo 1440. When the current time is more than 3 hours before report time in the current time zone, the duty day is treated as the next day, `now + 1440`, before computing remaining time.

---

## Architecture

Zero build step and zero dependencies. The app is `index.html` plus five plain-JS modules loaded with `<script src>` tags. Tailwind and the fonts come from CDNs. The inline `<script>` is thin wiring around pure modules:

- **`modules/airlines.js` — data.** The single source of truth for airline configuration. `AIRLINES` holds theme, `reportTerm`, `releaseTerm`, release options, and trip type limits. `US_TIMEZONES` holds `EST`, `CST`, `MST`, `PST`, `AKST`, and `HST`. `INTL_AIRPORTS` holds searchable non-US airport codes mapped to IANA zones.
- **`modules/trip-type.js`.** `createTripTypeAdapter(config)` turns trip-type config into a duty-formula adapter. It handles `calcMaxMins`, `SKD` capping, and validation.
- **`modules/time-zone.js`.** `createTimeZoneAdapter(US_TIMEZONES)` looks up offsets and converts across daylight saving time using `Intl`, including half-hour and 45-minute offsets.
- **`modules/alignment-policy.js`.** The midnight-alignment rule is an injected policy.
- **`modules/engine.js`.** `computeDutyClock(input, adapters)` returns a `DutyClockResult`. It is pure. There is no DOM access and no side effects. It applies mod-1440 normalization and the alignment rule. It returns the max extension, total duty limit, origin and final Option Off Points, time-zone shift, reported time in the current zone, aligned now, and remaining minutes.
- **`appState`.** A single `let` that holds the active airline, selected trip type, selected release, live-clock sync, and math-drawer state.
- **`UI` namespace.** Airline UI, area C2. Pure transition functions: `selectAirlineTransition`, `tripTypeTransition`, `releaseTransition`, and `releaseResetTransition`. View models: `airlineBarView`, `airlineLabels`, `tripTypeOptions`, `tripTypeView`, `releaseOptionsView`, `timeZoneChoices`, `timeZoneOptions`, and `searchTimeZoneChoices`. Write-only renderers: `renderAirlineBar`, `renderTripTypeSelect`, `renderReleaseOptions`, and `renderTimeZoneSelects`. The inline wiring reads `appState`, produces a new state, and calls the renderers. It owns no policy.
- **`UI.receiptView(result, context)`.** Receipt and status, area C3. It turns an engine result plus presentation context into `{ primary, dayRolloverBadge, tzShiftBadge, status, receipt }`, and `UI.renderReceipt(view)` writes it to the DOM. The three status tiers, the rollover badge, the time-zone-shift badge, and the exact class and style tokens live here.
- **`Entry` namespace.** Live entry policy, area C1. `reduceEntry(state, action)` is a pure reducer over `{ value, selectionStart, selectionEnd }` with `digit`, `backspace`, and `normalize` actions. `normalizeBlurValue(value, policy)` is a pure blur normalizer parameterized by `{ kind: 'clock' | 'duration', defaultFormatted, allowEmpty }`.
- **`Theme`.** `resolveMode()` picks a saved override, then the OS preference, then light. `paletteFor(airline, mode)` and `applyMode(mode, airline)` map and write the theme. `applyMode` is the only runtime writer of the theme. See [THEMING.md](THEMING.md).
- **`recalculate(state = appState)`.** The thin adapter. It reads the DOM inputs, parses them into the engine's input shape, calls `computeDutyClock`, builds the receipt view, and renders it. It holds no calculation or presentation policy.

The pure modules carry the tests, and the DOM adapters get smoke tests only. This kept the restructuring free of user-visible behavior changes.

### Repository layout

```text
.
├── index.html                 # markup + wiring: data tables, appState, UI/Entry/Theme, DOM adapters
├── modules/
│   ├── airlines.js            # AIRLINES, US_TIMEZONES, INTL_AIRPORTS (single source of truth)
│   ├── engine.js              # computeDutyClock + formatters/parsers (pure)
│   ├── trip-type.js           # createTripTypeAdapter: duty formulas per trip type
│   ├── time-zone.js           # createTimeZoneAdapter: offsets and DST conversions
│   └── alignment-policy.js    # midnight-alignment rule
├── test/
│   ├── engine.test.js         # 15 tests: engine math, parsers/formatters, recalculate adapter
│   ├── trip-type.test.js      # 16 tests: per-type formulas, SKD caps, validation
│   ├── time-zone.test.js      # 11 tests: offsets, DST, conversions, half-hour/45-min zones
│   ├── alignment-policy.test.js # 12 tests: day-alignment rule boundaries
│   ├── ui.test.js             # 23 tests: transitions, view models, renderers, adapter, TZ search, DOM entry
│   ├── entry.test.js          # 9 tests: live-entry reducer and blur normalizer
│   └── theme.test.js          # 10 tests: one light/dark switch
├── scripts/test.sh            # quiet test-run wrapper (filters host toolchain noise)
├── .githooks/pre-commit       # runs the suite before every commit (opt in, see Testing)
├── .github/workflows/ci.yml   # prettier check, lint, and tests on push and PR
├── THEMING.md                 # the four theme touchpoints and their guardrail test
├── GLOSSARY.md                # domain terminology
└── README.md
```

### Design notes

The restructuring followed a strict order: airline UI view-models, then the receipt and status view-model, then the live-entry policy, then the engine seams. Each step had exact parity and characterization tests before the split, and each slice committed separately. Differential harnesses compared the old inline logic against the new pure functions before the old code was removed. The test suite now guards the result.

---

## Quick start and deployment

Zero build step and zero runtime dependencies. Tailwind and Google Fonts load from CDNs.

1. **Run locally.** Open `index.html` in any desktop or mobile web browser. Because modules load with `<script src>`, use a local server if your browser blocks `file://` subresources: `python3 -m http.server`.
2. **Live site.** The app is hosted at [crewtimeout.com](https://crewtimeout.com) on Cloudflare Pages with Git integration. Every push to `main` redeploys automatically within about 30 seconds.

The Pages project builds with:

```text
Build command:          mkdir -p dist && cp -r index.html modules dist/
Build output directory: dist
```

The build copies only `index.html` and `modules/` into `dist/`, so the repository's tests, docs, and tooling are never served on the production domain. There is still no compile step and no runtime dependency; the "build" is a file copy. The test suite is guarded at commit time by an opt-in pre-commit hook and in CI by `.github/workflows/ci.yml` (prettier check, lint, and tests on every push and pull request). See Testing.

---

## Testing

Only Node's built-in test runner is required, and no dependencies need to be installed:

```bash
npm test              # quiet wrapper: bash scripts/test.sh
node --test test/     # raw runner, same tests
bash scripts/test.sh test/ui.test.js   # a single file
```

Turn on the pre-commit guard once per clone. It blocks commits while the suite is red:

```bash
git config core.hooksPath .githooks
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

---

## Contributing and adding new airlines

You can add an airline configuration by editing `modules/airlines.js`. The steps below add one airline.

### How to add an airline

1. Fork the repository and open `modules/airlines.js`.
2. Locate the `AIRLINES` config object.
3. Add a new airline entry following the existing schema:
   - `id`, `name`, and `colors` (`headerBg`, `primary`, `accent`, `pillActiveBg`, and so on).
   - `reportTerm`, such as `'Report Time'` or `'Check-In'`, and `releaseTerm`, such as `'Release'` or `'Debrief'`, plus `releaseOptions`.
   - `tripTypes` array with `maxSkdMinutes` and `maxDutyMinutes`. The formulas come from `modules/trip-type.js`; a new formula shape needs a branch there and a test.
4. Add tests covering the new transitions and view models in `test/ui.test.js`, and the relevant module test if a limit or formula changes.
5. Run `npm test`, check both light and dark mode across mobile and desktop viewports, and open a pull request.

---

## Documentation

- [THEMING.md](THEMING.md) covers the single light/dark switch, its four touchpoints, why they must stay in sync, and the test that enforces it.
- [GLOSSARY.md](GLOSSARY.md) covers the domain vocabulary used by the calculator and the code: Option Off Point, Duty Limit, Last Leg Block, Release, Report Time, Scheduled Duty (SKD), Time Zone Shift, Trip Type, Receipt, and Status Tier. It also names terms to avoid, such as Timeout and cutoff for Option Off Point, so terminology stays consistent as the code grows.

---

## License

This project is licensed under the MIT License. See the [LICENSE](LICENSE) file for details.
