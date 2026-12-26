/**
 * Theme system guardrails.
 *
 * The light/dark switch used to have two sources of truth: Tailwind's `dark:`
 * utilities followed the OS (`darkMode: 'media'`) while the custom CSS followed
 * `data-theme`. The result was a half-themed page. These tests pin the single
 * source of truth described in THEMING.md:
 *
 *   1. tailwind.config uses darkMode: 'class'
 *   2. the pre-paint head script sets BOTH data-theme and .dark
 *   3. Theme.applyMode sets BOTH data-theme and .dark, and swaps the palette
 *   4. prefers-color-scheme is only consulted for the initial default
 *   5. no @media (prefers-color-scheme) rules in our own CSS
 */

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const HTML = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

// The app's main inline script (the last <script> block).
const SOURCE = HTML.slice(
  HTML.lastIndexOf('<script>') + '<script>'.length,
  HTML.lastIndexOf('</script>')
);

// The module <script src> files the main script depends on.
const MODULE_SOURCES = [
  'trip-type',
  'time-zone',
  'alignment-policy',
  'engine',
  'airlines',
].map((name) =>
  fs.readFileSync(path.join(ROOT, 'modules', `${name}.js`), 'utf8')
);

// --- Source extraction helpers ---------------------------------------------

function headScripts() {
  const head = HTML.slice(0, HTML.indexOf('</head>'));
  const blocks = [];
  const open = /<script>/g;
  let match;
  while ((match = open.exec(head))) {
    const start = match.index + '<script>'.length;
    const end = head.indexOf('</script>', start);
    blocks.push(head.slice(start, end));
    open.lastIndex = end;
  }
  return blocks;
}

const HEAD_SCRIPTS = headScripts();
const TAILWIND_CONFIG = HEAD_SCRIPTS[0];
const PREPAINT_SCRIPT = HEAD_SCRIPTS[1];
const STYLE_BLOCK = HTML.slice(
  HTML.indexOf('<style>'),
  HTML.indexOf('</style>')
);

// --- Fake root/document for running Theme in a vm --------------------------

function makeThemeSandbox({ saved = null, prefersDark = false } = {}) {
  const classes = new Set();
  const props = {};
  const root = {
    attrs: {},
    style: {
      setProperty(key, value) {
        props[key] = value;
      },
      getPropertyValue(key) {
        return props[key];
      },
    },
    setAttribute(key, value) {
      this.attrs[key] = String(value);
    },
    getAttribute(key) {
      return key in this.attrs ? this.attrs[key] : null;
    },
    classList: {
      add(...names) {
        names.forEach((name) => classes.add(name));
      },
      remove(...names) {
        names.forEach((name) => classes.delete(name));
      },
      contains(name) {
        return classes.has(name);
      },
    },
  };

  const store = saved ? { themeMode: saved } : {};
  const localStorage = {
    getItem(key) {
      return key in store ? store[key] : null;
    },
    setItem(key, value) {
      store[key] = String(value);
    },
    removeItem(key) {
      delete store[key];
    },
  };

  const window = {
    addEventListener() {},
    matchMedia(query) {
      return {
        matches: query.includes('dark') ? prefersDark : false,
        addEventListener() {},
        removeEventListener() {},
      };
    },
    location: { search: '' },
  };

  const document = {
    documentElement: root,
    getElementById() {
      return null;
    },
    querySelector() {
      return null;
    },
    addEventListener() {},
  };

  const sandbox = {
    document,
    window,
    localStorage,
    console,
    setInterval() {
      return 1;
    },
    clearInterval() {},
  };
  vm.createContext(sandbox);
  for (const source of MODULE_SOURCES) {
    vm.runInContext(source, sandbox, { filename: 'module' });
  }
  vm.runInContext(SOURCE, sandbox, { filename: 'index.html' });
  return { sandbox, root, classes, props, store, window };
}

const themeCall = (sandbox, expression) => vm.runInContext(expression, sandbox);

// --- 1. Tailwind strategy --------------------------------------------------

test('tailwind config: dark: variants follow the .dark class, not the OS', () => {
  assert.match(
    TAILWIND_CONFIG,
    /darkMode:\s*'class'/,
    'darkMode must be "class"'
  );
  assert.doesNotMatch(
    TAILWIND_CONFIG,
    /darkMode:\s*'media'/,
    'darkMode "media" reintroduces OS coupling'
  );
  assert.doesNotMatch(
    TAILWIND_CONFIG,
    /darkMode:\s*\[/,
    'a selector-array strategy is not supported across CDN versions'
  );
  assert.match(
    TAILWIND_CONFIG,
    /tailwind\.config\s*=/,
    'config must be assigned to tailwind.config'
  );
});

// --- 2. Pre-paint script ---------------------------------------------------

test('pre-paint script: resolves one mode and sets both data-theme and .dark', () => {
  assert.match(
    PREPAINT_SCRIPT,
    /setAttribute\('data-theme',\s*mode\)/,
    'the head script must set data-theme'
  );
  assert.match(
    PREPAINT_SCRIPT,
    /classList\.add\('dark'\)/,
    'the head script must add the dark class'
  );
  assert.match(
    PREPAINT_SCRIPT,
    /classList\.remove\('dark'\)/,
    'the head script must remove the dark class for light mode'
  );
  assert.match(
    PREPAINT_SCRIPT,
    /localStorage\.getItem\('themeMode'\)/,
    'a saved manual override must win'
  );
  assert.match(
    PREPAINT_SCRIPT,
    /prefers-color-scheme:\s*dark/,
    'the OS preference supplies the initial default'
  );
  assert.match(
    PREPAINT_SCRIPT,
    /data-theme/,
    'data-theme is the resolved mode carrier'
  );
});

test('pre-paint script: only one place resolves the initial mode', () => {
  assert.strictEqual(
    (PREPAINT_SCRIPT.match(/prefers-color-scheme/g) || []).length,
    1
  );
  assert.strictEqual(
    (PREPAINT_SCRIPT.match(/setAttribute\('data-theme'/g) || []).length,
    1
  );
});

// --- 3. Theme.applyMode ----------------------------------------------------

test('Theme.applyMode: dark sets data-theme, .dark, and the inverted palette', () => {
  const { sandbox, root, classes, props } = makeThemeSandbox();
  themeCall(sandbox, "Theme.applyMode('dark', AIRLINES.dorito)");

  assert.strictEqual(root.getAttribute('data-theme'), 'dark');
  assert.ok(classes.has('dark'), '`.dark` must accompany data-theme="dark"');
  // Dark mode inverts blue and dark grey: cards/header go dark grey, page goes blue.
  assert.strictEqual(props['--brand-header-bg'], '#0B1220');
  assert.strictEqual(props['--brand-primary'], '#0B1220');
  assert.strictEqual(props['--brand-accent'], '#D2353E');
  assert.strictEqual(props['--brand-pill-active-bg'], '#D2353E');
  const bgPrimary =
    sandbox.document.documentElement.style.getPropertyValue('--bg-primary');
  assert.ok(
    bgPrimary === undefined || bgPrimary === '',
    '--bg-primary is owned by CSS, not the palette writer'
  );
});

test('Theme.applyMode: light clears .dark and restores the airline palette', () => {
  const { sandbox, root, classes, props, store } = makeThemeSandbox({
    saved: 'dark',
  });
  themeCall(sandbox, "Theme.applyMode('light', AIRLINES.dorito)");

  assert.strictEqual(root.getAttribute('data-theme'), 'light');
  assert.ok(!classes.has('dark'), '`.dark` must be removed in light mode');
  const colors = themeCall(sandbox, 'AIRLINES.dorito.colors');
  assert.strictEqual(props['--brand-header-bg'], colors.headerBg);
  assert.strictEqual(props['--brand-primary'], colors.primary);
  assert.strictEqual(props['--brand-accent'], colors.accent);
  assert.strictEqual(props['--brand-pill-active-bg'], colors.pillActiveBg);
  assert.strictEqual(
    store.themeMode,
    'dark',
    'applyMode must not touch the saved preference'
  );
});

test('Theme.applyMode: mode switch is fully reversible', () => {
  const { sandbox, root, classes } = makeThemeSandbox();
  themeCall(sandbox, "Theme.applyMode('dark', AIRLINES.dorito)");
  themeCall(sandbox, "Theme.applyMode('light', AIRLINES.dorito)");
  themeCall(sandbox, "Theme.applyMode('dark', AIRLINES.dorito)");

  assert.strictEqual(root.getAttribute('data-theme'), 'dark');
  assert.ok(classes.has('dark'));
  assert.strictEqual(
    (HTML.match(/classList\.add\('dark'\)/g) || []).length,
    2,
    'only the head script and Theme.applyMode may add the dark class'
  );
});

// --- 4. prefers-color-scheme is the default only ---------------------------

test('Theme.resolveMode: OS preference only when the user has not chosen', () => {
  const dark = makeThemeSandbox({ prefersDark: true });
  assert.strictEqual(themeCall(dark.sandbox, 'Theme.resolveMode()'), 'dark');
  const light = makeThemeSandbox({ prefersDark: false });
  assert.strictEqual(themeCall(light.sandbox, 'Theme.resolveMode()'), 'light');

  const savedDark = makeThemeSandbox({ saved: 'dark', prefersDark: false });
  assert.strictEqual(
    themeCall(savedDark.sandbox, 'Theme.resolveMode()'),
    'dark',
    'manual choice beats a light OS'
  );
  const savedLight = makeThemeSandbox({ saved: 'light', prefersDark: true });
  assert.strictEqual(
    themeCall(savedLight.sandbox, 'Theme.resolveMode()'),
    'light',
    'manual choice beats a dark OS'
  );
});

test('OS theme change listener: applies a mode only while no manual override exists', () => {
  const { sandbox, store } = makeThemeSandbox({ prefersDark: true });
  // The holiday: no saved preference -> the app keeps following the OS.
  assert.strictEqual(store.themeMode, undefined);
  const listenerStart = SOURCE.search(
    /matchMedia\('\(prefers-color-scheme: dark\)'\)\s*\.addEventListener/
  );
  assert.ok(listenerStart !== -1, 'OS theme change listener must exist');
  const listener = SOURCE.slice(listenerStart);
  const guard = listener.slice(0, listener.indexOf('});'));
  assert.match(
    guard,
    /!localStorage\.getItem\('themeMode'\)/,
    'the listener must no-op after a manual override'
  );
  assert.match(
    guard,
    /Theme\.applyMode\(mode,/,
    'the listener must go through Theme.applyMode'
  );
  assert.ok(sandbox);
});

// --- 5. No second source of truth in our CSS ------------------------------

test('custom CSS: theme is keyed off [data-theme="dark"], never the OS media query', () => {
  assert.match(
    STYLE_BLOCK,
    /\[data-theme=["']dark["']\]/,
    'custom dark rules must be keyed off data-theme'
  );
  assert.doesNotMatch(
    STYLE_BLOCK,
    /@media[^{]*prefers-color-scheme/,
    'an @media (prefers-color-scheme) rule would create a second source of truth'
  );
  assert.doesNotMatch(
    HTML,
    /@media[^{]*prefers-color-scheme/,
    'the OS media query may only be read from JS, for the initial default'
  );
});

test('theme toggle: writes the override and re-applies through Theme.applyMode', () => {
  const wiring = SOURCE.slice(
    SOURCE.indexOf("getElementById('themeToggleBtn')")
  );
  const handler = wiring.slice(0, wiring.indexOf('});'));
  assert.match(
    handler,
    /localStorage\.setItem\('themeMode'/,
    'the toggle must persist the choice'
  );
  assert.match(
    handler,
    /Theme\.applyMode\(newMode,/,
    'the toggle must not set root state by hand'
  );
  assert.doesNotMatch(
    handler,
    /classList\.(add|remove)\(/,
    'the toggle must not set the .dark class itself'
  );
  assert.doesNotMatch(
    handler,
    /setAttribute\('data-theme'/,
    'the toggle must not set data-theme itself'
  );
});
