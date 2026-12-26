# Agent navigation for the Crew Timeout Calculator

## Modules

| Module          | File                          | Interface                                                                                   |
| --------------- | ----------------------------- | ------------------------------------------------------------------------------------------- |
| TripTypeModule  | `modules/trip-type.js`        | `createTripTypeAdapter(config)` returns `TripTypeAdapter`                                   |
| TimeZoneModule  | `modules/time-zone.js`        | `createTimeZoneAdapter(knownZones)` returns `TimeZoneAdapter`                               |
| AlignmentPolicy | `modules/alignment-policy.js` | `createDayBoundaryPolicy()`, `createFixedThresholdPolicy(180)`, `createNoAlignmentPolicy()` |
| Engine          | `modules/engine.js`           | `computeDutyClock(EngineInput)`                                                             |
| AirlinesModule  | `modules/airlines.js`         | Data: `AIRLINES` (themes, trip types, release options) and `US_TIMEZONES`                   |

Airline/trip-type config lives **only** in `modules/airlines.js`.
`index.html` loads it via `<script src="modules/airlines.js">`; tests import
it via `test/setup.js` — never copy config values into test files.

## Types

TypeScript definitions live in `types/`:

- `types/trip-type.d.ts` defines `TripTypeConfig` and `TripTypeAdapter`.
- `types/time-zone.d.ts` defines `TimeZoneAdapter`.
- `types/alignment-policy.d.ts` defines `AlignmentPolicy`.
- `types/engine.d.ts` defines `EngineInput` and `EngineResult`.

## Test setup

The shared module loader is `test/setup.js`. It exports `loadModules()`, `createTestSandbox()`, and `MODULE_NAMES`.

## Key commands

```bash
npm run test     # Run all tests
npm run lint     # ESLint
npm run check    # lint + test
```

If `npm` is not on PATH, the session's node/npm live in
`~/.config/goose/mcp-hermit/cache/environments/*/` — prepend that directory to PATH.

## Main app

- `index.html` is a single-file app. It loads modules via `<script src="modules/...">`.
- `recalculate()` is a thin DOM-to-Engine adapter, about 116 lines.

## Test and hook topology

- Tests: `npm test` runs the wrapper `scripts/test.sh`; raw form is `node --test test/*.test.js` (directory arguments are not portable across Node versions).
- Hooks: husky owns `core.hooksPath`; `.husky/pre-commit` runs Prettier on staged files plus the full suite. `npm install` installs it.
- CI: `.github/workflows/ci.yml` runs Prettier check, lint, and tests on Node 22, 24, and 26.

## Domain vocabulary

See `GLOSSARY.md` for terms such as Option Off Point, Trip Type, SKD, and Release.
