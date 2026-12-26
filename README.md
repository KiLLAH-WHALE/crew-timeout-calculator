# Flight Crew Duty & Timeout Calculator

**Live: [crewtimeout.com](https://crewtimeout.com)**

[![CI](https://github.com/KiLLAH-WHALE/crew-timeout-calculator/actions/workflows/ci.yml/badge.svg)](https://github.com/KiLLAH-WHALE/crew-timeout-calculator/actions/workflows/ci.yml)

![Crew Timeout Calculator on a mobile phone, showing a domestic single-day duty scenario in light mode](assets/screenshot.jpg)

A mobile-first, 24-hour duty time calculator for flight crew. It finds the Option Off Point across US and international stations. The Option Off Point is the minute a duty period passes its contractual limit due to delays.

> For educational purposes only.
> Verify all legality figures and calculations against your official company work rules and contract.

## What it does

Enter your report time, scheduled duty, last-leg block time, and release type. Pick the origin and current stations from US time zones or searchable international airport codes; the current time zone is auto-detected from the device on first load. The calculator shows the Option Off Point in your current time zone — the exact minute your duty would exceed the contractual limit — with a live status banner and an expandable audit trail of the arithmetic.

## Features

- **Strict 24-hour clock and live RTL entry.** All times use 24-hour `HH:MM`. Digits enter right to left, so typing `5` yields `00:05`, then `00:51`, then `05:14`. This order suits one-handed mobile input.
- **Trip type rules.** `DOM/INTL Single Day`, `Multi-Day`, `Exception Markets`, `Transoceanic`, and `Ultra Long Range`. Some trip types prompt for scheduled duty (`SKD`). Trip type has no default; the app shows `MISSING TRIP TYPE` until you choose one.
- **Time zone conversion.** Shifts the Option Off Point from the report station's zone to the current station's zone, including half-hour and 45-minute offsets.
- **Three-tier status banner.** Green `TIME REMAINING` (more than 30 minutes), yellow `CAUTION` (30 minutes or less), red `OVER MAX // DUTY EXCEEDED`.
- **Receipt.** An expandable breakdown shows every step from report time to the Option Off Point.
- **Light and dark themes.** One switch drives the whole page. See [THEMING.md](THEMING.md).
- **Multiple airlines.** The `AIRLINES` config holds custom liveries, wording, and contractual limits. An airline can call report time 'Check-In' and release 'Debrief'.
- **Zero dependencies, zero tracking.** Plain HTML and JS; Tailwind and fonts come from CDNs. No build step, no analytics, no cookies.

## How the calculation works

```text
Option Off Point (Origin TZ) = Report Time + Max Duty Limit + 0:01 - Last Leg Block - Release
Option Off Point (Local TZ)  = Option Off Point (Origin TZ) ± Time Zone Shift
```

The `+ 0:01` is the one-minute-over convention. The displayed limit is `maxDutyMinutes + 1`. The calculation normalizes to a 24-hour clock, modulo 1440. When the current time is more than 3 hours before report time in the current time zone, the duty day is treated as the next day, `now + 1440`, before computing remaining time.

## Architecture

`index.html` plus plain-JS modules. Pure modules own all policy and carry the test suite; the inline script is thin DOM wiring around them. Full module map, repository layout, and hosting details: [ARCHITECTURE.md](ARCHITECTURE.md).

## Quick start

Nothing to install for the app itself. Node 18+ is only needed for the test suite.

```bash
python3 -m http.server    # then open http://localhost:8000
```

Opening `index.html` directly also works if your browser allows `file://` subresources. The live site runs on Cloudflare Pages; every push to `main` redeploys automatically. See [ARCHITECTURE.md](ARCHITECTURE.md#hosting-and-deployment).

## Testing

```bash
npm test    # full suite, Node's built-in runner
```

What each file covers and how to add tests: [CONTRIBUTING.md](CONTRIBUTING.md#testing).

## Contributing

Bug reports, feature requests, new airline configs, and docs are all welcome. Start with [CONTRIBUTING.md](CONTRIBUTING.md); reviewers hold every diff to [CODING_STANDARDS.md](CODING_STANDARDS.md).

Found a wrong number? Open an issue quoting your contract's rule. This app is only as correct as its data.

## Documentation

| Doc                                        | What's in it                                                          |
| ------------------------------------------ | --------------------------------------------------------------------- |
| [ARCHITECTURE.md](ARCHITECTURE.md)         | Module map, repository layout, design notes, hosting                  |
| [CONTRIBUTING.md](CONTRIBUTING.md)         | Dev setup, testing, adding airlines, pull-request process             |
| [GLOSSARY.md](GLOSSARY.md)                 | Domain vocabulary: Option Off Point, SKD, Release, and terms to avoid |
| [THEMING.md](THEMING.md)                   | The light/dark switch, its four touchpoints, and its guardrail test   |
| [CODING_STANDARDS.md](CODING_STANDARDS.md) | Judgement-call rules a linter cannot enforce                          |
| [AGENTS.md](AGENTS.md)                     | Navigation guide for AI coding agents                                 |

## License

MIT. See [LICENSE](LICENSE).
