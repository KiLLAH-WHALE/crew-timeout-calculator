# Theming: one switch, whole page

The calculator has a single light/dark switch. The OS `prefers-color-scheme`
setting only chooses the **initial default**; after that the root element carries
both signals, always in lockstep.

## The rule

> Every element on the page — Tailwind utilities *and* custom CSS — is keyed off
> the same root state: `data-theme="dark"` **and** `.dark`. If those two ever
> disagree, part of the page will look wrong.

## The four touchpoints (must stay in sync)

| # | Location in `index.html` | What it does |
|---|--------------------------|--------------|
| 1 | `tailwind.config` (`darkMode: 'class'`) | Makes Tailwind's `dark:` variants follow the `.dark` class, not the OS media query. |
| 2 | Pre-paint `<script>` in `<head>` | Resolves the initial mode (`localStorage` override, else OS) and sets **both** `data-theme` and `.dark` before first paint — no flash. |
| 3 | `[data-theme="dark"]` block in `<style>` | The custom CSS custom properties (`--bg-primary`, `--brand-*`) that our own rules read. |
| 4 | `Theme.applyMode(mode, airline)` | The only function that changes the mode at runtime: sets `data-theme`, adds/removes `.dark`, then writes the airline palette for that mode. |

`Theme.applyMode` is the single writer of the palette — `applyAirline` delegates
to it rather than setting colors itself, so an airline switch can never repaint
in the wrong mode. `Theme` lives in one place in the script; the two head
touchpoints exist only because they must run before the main script does.

## Why this is fragile, and what guards it

The original bug: Tailwind was left on its default `darkMode: 'media'`, so
`dark:` utilities followed the OS while our custom CSS followed
`data-theme="dark"`. Toggling the mode produced a half-dark page (a light card
with white text, a dark radio in light mode). The fix is `darkMode: 'class'`
plus the lockstep root state.

`test/theme.test.js` is the guardrail. It asserts:

- `darkMode` is `'class'`, and no `'media'` / `'selector'` strategy has crept back;
- the pre-paint script resolves one mode and sets both signals;
- `Theme.applyMode('dark')` sets `data-theme`, adds `.dark`, and applies the dark
  palette; `'light'` does the mirror image;
- `prefers-color-scheme` is consulted only for the initial default (a manual
  override in `localStorage` wins, and an OS change only applies when the user
  has not chosen a side);
- the `<style>` block contains no `@media (prefers-color-scheme)` rules — that
  would reintroduce a second source of truth.

If you touch any of the four touchpoints, run `npm test` (or
`bash scripts/test.sh`).

## Colors at a glance

| Token | Light | Dark |
|-------|-------|------|
| `--bg-primary` (page / empty space) | white-ish | airline blue (`#003366` for Dorito) |
| `--brand-primary`, `--brand-header-bg` (header & cards) | airline blue | dark grey (`#0B1220`) |

In other words: dark mode **inverts** the blue and the dark grey, so cards stay
distinct from the page background.
