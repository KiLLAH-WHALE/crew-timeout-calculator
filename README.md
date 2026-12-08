# Flight Crew Duty & Timeout Calculator

A fast, mobile-first 24-hour duty time calculator designed for flight crew members to quickly determine their exact **Option Off Point** (the minute a duty period exceeds contractual limits due to delays) across US time zones.

> **FOR EDUCATIONAL PURPOSES ONLY**
> Verify all legality figures and calculations against your official company work rules and contract.

---

## What it does

Enter your check-in time, scheduled duty (SKD), last-leg block time, and release, pick your origin and current station's US time zone, and the calculator shows the **Option Off Point** — the exact minute your duty would exceed the contractual limit — in your current time zone, along with a live status banner and an expandable audit trail of the arithmetic.

---

## Features

- **Strict 24-Hour Clock & Live RTL Entry:** All times use 24-hour `HH:MM` formatting with right-to-left digit entry (`5` → `00:05` → `00:51` → `05:14`) for fast one-handed mobile input. Entry behavior is backed by a pure reducer that owns the display value and caret position.
- **Trip Type Rules Engine:** Supports multiple rotation categories (`DOM/INTL Single Day`, `Multi-Day`, `Exception Markets`, `Transoceanic`, and `Ultra Long Range`) with dynamic `SKD` (Scheduled Duty Day) prompts.
- **Origin & Current US Time Zone Conversion:** Automatically shifts your Option Off Point from your report station's time zone (`EST`, `CST`, `MST`, `PST`, `AKST`, `HST`) to your current station's time zone.
- **Three-Tier Live Status Banner:**
  - **Green (`TIME REMAINING`):** More than 30 minutes remaining (`T-H:MM`).
  - **Yellow (`CAUTION // TIME REMAINING`):** 30 minutes or less remaining (`T-00:30` down to `T-00:01`).
  - **Red (`OVER MAX // DUTY EXCEEDED`):** Duty limit exceeded (`H:MM OVER MAX`).
- **Auditable Calculation Math:** Expandable receipt breakdown showing every step from Check-In to Option Off Point.
- **Multi-Airline Ready:** Modular `AIRLINES` configuration object allowing custom liveries, verbiage (such as `Release` vs. `Debrief`), and contractual limits.

---

## How the Calculation Works

```text
Option Off Point (Origin TZ) = Check-In + Max Duty Limit + 0:01 - Last Leg Block - Release
Option Off Point (Local TZ)  = Option Off Point (Origin TZ) ± Time Zone Shift
```

The `+ 0:01` is the **one-minute-over convention**: the displayed limit is `maxDutyMinutes + 1`. The calculation is normalized to a 24-hour (mod-1440) clock, and when the current time is more than 3 hours before check-in (in the current time zone), the duty day is treated as the next day (`now + 1440`) before computing remaining time.

---

## Architecture

Everything ships as a single zero-dependency HTML file (`index.html`). There is no build step; Tailwind and the fonts load from CDNs. The `<script>` is organized as thin wiring around pure modules:

- **Data** — `AIRLINES` (theme, release term/options, trip types with `calcMaxMins` formulas) and `US_TIMEZONES` (EST/CST/MST/PST/AKST/HST).
- **`appState`** (`let`) — the single source of truth for the active airline, selected trip type, selected release, live-clock sync, and math-drawer state.
- **Duty Calculation Engine** — `computeDutyClock(input) → DutyClockResult`. Pure: no DOM access and no side effects. It applies mod-1440 normalization and the midnight-alignment rule (`now < checkinInCurrentTz − 180` → add 1440), then returns the max extension, total duty limit, origin and final Option Off Points (with totals), the time-zone shift, the check-in converted to the current zone, the aligned now, and the remaining minutes.
- **`UI` namespace — Airline UI (C2):** pure transition functions (`selectAirlineTransition`, `tripTypeTransition`, `releaseTransition`, `releaseResetTransition`), view models (`airlineBarView`, `airlineLabels`, `tripTypeOptions`, `tripTypeView`, `releaseOptionsView`, `timeZoneOptions`), and write-only renderers (`renderAirlineBar`, `renderTripTypeSelect`, `renderReleaseOptions`, `renderTimeZoneSelects`). Wiring reads `appState`, produces a new state, and calls the renderers; it owns no policy.
- **`UI.receiptView(result, context)` — Receipt/status (C3):** turns an engine result plus presentation context into `{ primary, dayRolloverBadge, tzShiftBadge, status, receipt }`, and `UI.renderReceipt(view)` writes it to the DOM. The three status tiers (green > 30 minutes, yellow 1–30 minutes, red ≤ 0), the rollover badge, the time-zone-shift badge, and the exact class/style tokens live here, so both the calculation and its presentation are testable in isolation.
- **`Entry` namespace — Live entry policy (C1):** `reduceEntry(state, action)` is a pure reducer over `{ value, selectionStart, selectionEnd }` with `digit`, `backspace`, and `normalize` actions (selection-replace, backspace caret mapping, select-all). `normalizeBlurValue(value, policy)` is a pure blur normalizer parameterized by `{ kind: 'clock' | 'duration', defaultFormatted, allowEmpty }`.
- **`recalculate(state = appState)` — the thin adapter:** reads the DOM inputs, parses them into the engine's input shape, calls `computeDutyClock`, builds the receipt view, and renders it. It contains no calculation or presentation policy; the DOM is the adapter that supplies parsed inputs and receives output.

The pure modules are the test surface; the DOM adapters get smoke tests only. That separation is why the restructuring was possible without changing any user-visible behavior.

### Repository layout

```text
.
├── index.html          # the entire app: data, state, engine, namespaces, wiring, markup
├── test/
│   ├── engine.test.js  # 5 tests  — engine + pure parsers/formatters
│   ├── ui.test.js      # 19 tests — transitions, view models, renderers, adapter, DOM entry
│   └── entry.test.js   # 9 tests  — live-entry reducer and blur normalizer
├── GLOSSARY.md         # domain terminology
└── README.md
```

### Design notes

The restructuring followed a strict order (Airline UI view-models → receipt/status view-model → live-entry policy) with exact parity and characterization tests before each split, and each slice committed separately (the engine and Airline UI landed together, then the receipt view-model, then the entry policy). Differential harnesses compared the old inline logic against the new pure functions before the old code was removed; today's test suite is the permanent guard. Architecture review identified the entry policy, the view-model layer, and the receipt/status separation as the highest-value seams, and all three are now deep modules behind small interfaces.

---

## Quick Start & Deployment

Zero build step and zero runtime dependencies (Tailwind and Google Fonts load from CDNs).

1. **Run Locally:** Open `index.html` in any desktop or mobile web browser.
2. **Host on GitHub Pages:**
   - Push your work to the `main` branch of this repository.
   - Go to **Settings → Pages**, select the `main` branch (`/root`), and click **Save**.
   - GitHub Pages then serves `index.html` from that branch; later commits to `main` update the site.

There is no GitHub Actions workflow — deployment is the built-in GitHub Pages branch deploy.

---

## Testing

Only Node's built-in test runner is required (no dependencies to install):

```bash
node --test test/
```

33 tests, all passing:

- `test/engine.test.js` (5) — standard EST→PST conversion, midnight rollover/day offset/alignment, negative remaining time, the full `recalculate` adapter across green/yellow/red/rollover, and the primitive parsers/formatters (including right-to-left durations and 24-hour clock parsing).
- `test/ui.test.js` (19) — airline bar active pill/future slot, airline theme CSS variables and release-aware labels, trip types, release default/click/reset and airline reselection (preserves valid releases, resets invalid ones), time-zone selects, pure transitions and view models, receipt primary/audit lines, status tier boundaries (31/30/1/0/−34) with exact class and style tokens, rollover and time-zone-shift badges, purity/determinism, the adapter's exact output, and DOM entry integration through the initialized check-in input.
- `test/entry.test.js` (9) — digit entry sequences and leading zeros, backspace caret mapping, selection/select-all backspace, normalize, blur normalization for clock and duration policies, adapter side effects, and purity/determinism.

The tests load `index.html` in a `node:vm` sandbox with a small fake DOM (`FakeElement`/`FakeClassList`) and call the app's namespaces and `recalculate(state)` directly. `appState` is no longer exported; tests pass a state object to `recalculate`.

---

## Contributing & Adding New Airlines

Contributions—especially adding configurations for additional airlines—are welcome! Because this is a lightweight single-file app, everything lives inside `index.html`.

### How to Add an Airline

1. Fork the repository and open `index.html`.
2. Locate the `AIRLINES` configuration object in the `<script>` section.
3. Add a new airline entry following the existing schema:
   - `id`, `name`, `opsBadge`, and `themeLabel`
   - `releaseTerm` (e.g., `'Release'` or `'Debrief'`) and `releaseOptions`
   - `colors` (`headerBg`, `primary`, `accent`, `pillActiveBg`, etc.)
   - `tripTypes` array with `calcMaxMins(skdMins)` formulas
4. Add tests covering the new transitions and view models in `test/ui.test.js` (and `test/engine.test.js` if the trip type changes a limit).
5. Run `node --test test/`, test across mobile and desktop viewports, and open a Pull Request.

---

## Documentation

`GLOSSARY.md` defines the domain vocabulary used by the calculator and the code: **Check-In**, **Duty Limit**, **Last Leg Block**, **Option Off Point**, **Release**, **Scheduled Duty (SKD)**, **Time Zone Shift**, **Trip Type**, **Receipt**, and **Status Tier**. It also names terms to avoid (for example, *Timeout*/*cutoff* for Option Off Point, and *Calculation math*/*receipt breakdown* for Receipt) so terminology stays consistent as the code grows.

---

## License

This project is licensed under the **MIT License** — see the [LICENSE](LICENSE) file for details.