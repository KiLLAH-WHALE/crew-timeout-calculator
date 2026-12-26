# Architecture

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

## Repository layout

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
├── .githooks/pre-commit       # runs the suite before every commit (opt in, see Contributing)
├── .github/workflows/ci.yml   # prettier check, lint, and tests on push and PR
├── .github/ISSUE_TEMPLATE/    # bug report and feature request templates
├── THEMING.md                 # the four theme touchpoints and their guardrail test
├── GLOSSARY.md                # domain terminology
└── README.md
```

TypeScript definitions for the module interfaces live in `types/`. They are documentation aids only; nothing is compiled.

## Design notes

The restructuring followed a strict order: airline UI view-models, then the receipt and status view-model, then the live-entry policy, then the engine seams. Each step had exact parity and characterization tests before the split, and each slice committed separately. Differential harnesses compared the old inline logic against the new pure functions before the old code was removed. The test suite now guards the result.

The guiding principle: policy lives in pure modules that tests can call directly; the DOM layer only reads inputs, writes outputs, and holds state. New features should follow the same seam — if a rule can be expressed as a function of inputs, it belongs in a module, not in an event handler.

## Hosting and deployment

The site at [crewtimeout.com](https://crewtimeout.com) runs on Cloudflare Pages with Git integration: every push to `main` redeploys automatically within about 30 seconds.

The Pages project builds with:

```text
Build command:          mkdir -p dist && cp -r index.html modules dist/
Build output directory: dist
```

The build copies only `index.html` and `modules/` into `dist/`, so the repository's tests, docs, and tooling are never served on the production domain. There is no compile step and no runtime dependency; the "build" is a file copy.

Continuous integration (`.github/workflows/ci.yml`) runs a prettier check, ESLint, and the test suite on every push to `main` and every pull request. The suite is additionally guarded at commit time by an opt-in pre-commit hook. See [CONTRIBUTING.md](CONTRIBUTING.md#testing).
