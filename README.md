# Flight Crew Duty & Timeout Calculator

A fast, mobile-first 24-hour duty time calculator designed for flight crew members to quickly determine their exact **Option Off Point** (the minute a duty period exceeds contractual limits due to delays) across US time zones.

> **FOR EDUCATIONAL PURPOSES ONLY**  
> Verify all legality figures and calculations against your official company work rules and contract.

---

## Features

- **Strict 24-Hour Clock & Live RTL Entry:** All times use 24-hour `HH:MM` formatting with right-to-left digit entry (`5` → `00:05` → `00:51` → `05:14`) for fast one-handed mobile input.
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

---

## Quick Start & Deployment

This project is built as a zero-dependency single HTML file (`index.html`).

1. **Run Locally:** Open `index.html` in any desktop or mobile web browser.
2. **Host on GitHub Pages:**
   - Rename `duty_calculator.html` to `index.html` and push it to your GitHub repository.
   - Go to **Settings → Pages**, select the `main` branch (`/root`), and click **Save**.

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
4. Test your changes across mobile and desktop viewports and open a Pull Request.

---

## License

This project is licensed under the **MIT License** — see the [LICENSE](LICENSE) file for details.
