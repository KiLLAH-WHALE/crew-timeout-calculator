const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const HTML = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const START = HTML.lastIndexOf('<script>') + '<script>'.length;
const END = HTML.lastIndexOf('</script>');
const SOURCE = HTML.slice(START, END);

// Load module sources for test environment (vm doesn't execute <script src="...">)
const MODULE_SOURCES = {
  'trip-type': fs.readFileSync(
    path.join(__dirname, '..', 'modules', 'trip-type.js'),
    'utf8'
  ),
  'time-zone': fs.readFileSync(
    path.join(__dirname, '..', 'modules', 'time-zone.js'),
    'utf8'
  ),
  'alignment-policy': fs.readFileSync(
    path.join(__dirname, '..', 'modules', 'alignment-policy.js'),
    'utf8'
  ),
  engine: fs.readFileSync(
    path.join(__dirname, '..', 'modules', 'engine.js'),
    'utf8'
  ),
  airlines: fs.readFileSync(
    path.join(__dirname, '..', 'modules', 'airlines.js'),
    'utf8'
  ),
};

const SELECT_IDS = new Set([
  'tripTypeSelect',
  'originTzSelect',
  'currentTzSelect',
]);
const INITIAL_CLASSES = {
  skdInputContainer: '',
  tripTypeFootnote: 'hidden',
};

const plain = (value) => JSON.parse(JSON.stringify(value));

class FakeClassList {
  constructor(initial) {
    this.set = new Set(
      String(initial || '')
        .split(/\s+/)
        .filter(Boolean)
    );
  }
  add(...names) {
    names.forEach((name) => this.set.add(name));
  }
  remove(...names) {
    names.forEach((name) => this.set.delete(name));
  }
  contains(name) {
    return this.set.has(name);
  }
  replace(value) {
    this.set = new Set(String(value).split(/\s+/).filter(Boolean));
  }
  get value() {
    return [...this.set].join(' ');
  }
  [Symbol.iterator]() {
    return this.set[Symbol.iterator]();
  }
}

class FakeElement {
  constructor(tag, id) {
    this.tagName = (tag || 'div').toUpperCase();
    this.id = id || '';
    this.children = [];
    this.parentNode = null;
    this.value = '';
    this.attrs = {};
    this._selected = false;
    this._textContent;
    this._innerHTML;
    this._listeners = new Map();
    this._onclick = null;
    this.selectionStart = 0;
    this.selectionEnd = 0;
    this.classList = new FakeClassList('');
    this.style = {
      setProperty(key, value) {
        this[key] = value;
      },
    };
  }

  get className() {
    return this.classList.value;
  }
  set className(value) {
    this.classList.replace(value);
  }

  set innerHTML(value) {
    this._innerHTML = value;
    if (value === '') {
      this.children = [];
      this.value = '';
    }
  }
  get innerHTML() {
    return this._innerHTML || '';
  }

  set textContent(value) {
    this._textContent = String(value);
    if (value === '') {
      this.children = [];
    }
  }
  get textContent() {
    return this._textContent !== undefined
      ? this._textContent
      : this.children.map((child) => child.textContent).join('');
  }

  get selected() {
    return this._selected;
  }
  set selected(value) {
    this._selected = !!value;
    if (
      this._selected &&
      this.parentNode &&
      this.parentNode.tagName === 'SELECT'
    ) {
      this.parentNode.children.forEach((child) => {
        if (child !== this) {
          child.selected = false;
        }
      });
      this.parentNode.value = this.value;
    }
  }

  appendChild(child) {
    child.parentNode = this;
    this.children.push(child);
    if (this.tagName === 'SELECT') {
      if (this.children.length === 1) {
        this.value = child.value;
      }
      if (child.selected) {
        this.value = child.value;
      }
    }
    return child;
  }

  setAttribute(key, value) {
    this.attrs[key] = value;
  }
  getAttribute(key) {
    return this.attrs[key];
  }

  addEventListener(type, handler) {
    if (!this._listeners.has(type)) {
      this._listeners.set(type, []);
    }
    this._listeners.get(type).push(handler);
  }

  removeEventListener(type, handler) {
    const handlers = this._listeners.get(type) || [];
    const index = handlers.indexOf(handler);
    if (index >= 0) {
      handlers.splice(index, 1);
    }
  }

  click() {
    if (this._onclick) {
      this._onclick({ preventDefault() {} });
    }
    (this._listeners.get('click') || []).forEach((handler) =>
      handler({ preventDefault() {} })
    );
  }

  set onclick(handler) {
    this._onclick = handler;
  }
  get onclick() {
    return this._onclick;
  }

  dispatch(type, event = {}) {
    (this._listeners.get(type) || []).forEach((handler) => handler(event));
  }

  setSelectionRange(start, end) {
    this.selectionStart = start;
    this.selectionEnd = end;
  }

  dispatchKeydown(init) {
    let prevented = false;
    const event = {
      key: init.key,
      ctrlKey: !!init.ctrlKey,
      metaKey: !!init.metaKey,
      altKey: !!init.altKey,
      preventDefault() {
        prevented = true;
      },
    };
    for (const handler of this._listeners.get('keydown') || []) {
      handler(event);
    }
    return prevented;
  }

  dispatchInput() {
    for (const handler of this._listeners.get('input') || []) {
      handler({});
    }
  }

  dispatchBlur() {
    for (const handler of this._listeners.get('blur') || []) {
      handler({});
    }
  }

  focus() {}
}

function makeDocument() {
  const els = {};
  const root = new FakeElement('html');
  const document = {
    getElementById(id) {
      if (!els[id]) {
        const tag = SELECT_IDS.has(id) ? 'select' : 'div';
        els[id] = new FakeElement(tag, id);
        if (INITIAL_CLASSES[id] !== undefined) {
          els[id].className = INITIAL_CLASSES[id];
        }
      }
      return els[id];
    },
    createElement(tag) {
      return new FakeElement(tag);
    },
    documentElement: root,
    activeElement: null,
    querySelector(selector) {
      // Simple implementation for the test - find section:nth-of-type(2) h2
      if (selector === 'section:nth-of-type(2) h2') {
        // Return a fake element for the step 2 heading
        const el = new FakeElement('h2');
        el.textContent = 'Report Time & Time Zone';
        return el;
      }
      return null;
    },
  };
  return { document, els, root };
}

function loadApp() {
  const { document, els, root } = makeDocument();
  let domReady = null;
  const window = {
    addEventListener(type, handler) {
      if (type === 'DOMContentLoaded') {
        domReady = handler;
      }
    },
  };
  const sandbox = {
    document,
    window,
    setInterval() {
      return 1;
    },
    clearInterval() {},
    console,
  };
  vm.createContext(sandbox);
  // Run module sources first to populate sandbox global with module exports
  for (const source of Object.values(MODULE_SOURCES)) {
    vm.runInContext(source, sandbox, { filename: 'module' });
  }
  vm.runInContext(SOURCE, sandbox, { filename: 'index.html' });
  return {
    sandbox,
    els,
    root,
    fireDomReady() {
      if (domReady) {
        domReady();
      }
    },
    state: () => vm.runInContext('appState', sandbox),
    airlines: () => vm.runInContext('AIRLINES', sandbox),
    timeZones: () => vm.runInContext('US_TIMEZONES', sandbox),
    airports: () => vm.runInContext('INTL_AIRPORTS', sandbox),
  };
}

const ACTIVE_PILL_CLASS =
  'py-1.5 px-3 rounded-lg font-mono text-xs font-extrabold tracking-wide shadow-sm transition';
const FUTURE_SLOT_CLASS =
  'py-1.5 px-2.5 rounded-lg font-mono text-[10px] font-medium text-slate-400/80 flex items-center justify-center border border-dashed border-white/10 select-none';
const SELECTED_RELEASE_CLASS =
  'brand-soft-card py-2.5 px-3 rounded-xl text-left border-2 transition shadow-xs';
const UNSELECTED_RELEASE_CLASS =
  'py-2.5 px-3 rounded-xl text-left border border-slate-200 bg-white hover:bg-slate-50 transition dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700';

test('airline bar: active pill and future slot for the single configured airline', () => {
  const { sandbox, els } = loadApp();
  sandbox.selectAirline('dorito');

  const bar = els.airlineSegmentedBar;
  assert.strictEqual(
    bar.className,
    'grid grid-cols-2 gap-1.5 bg-black/30 p-1 rounded-xl border border-white/10'
  );
  assert.strictEqual(bar.children.length, 2);

  const pill = bar.children[0];
  assert.strictEqual(pill.tagName, 'BUTTON');
  assert.strictEqual(pill.textContent, 'Dorito');
  assert.strictEqual(pill.style.backgroundColor, 'var(--brand-pill-active-bg)');
  assert.strictEqual(pill.style.color, 'var(--brand-pill-active-text)');
  assert.strictEqual(pill.className, ACTIVE_PILL_CLASS);

  const slot = bar.children[1];
  assert.strictEqual(slot.tagName, 'DIV');
  assert.strictEqual(slot.textContent, '+ More Airlines Soon');
  assert.strictEqual(slot.className, FUTURE_SLOT_CLASS);
});

test('airline selection: applies theme CSS variables and release-aware labels', () => {
  const { sandbox, els, root, airlines } = loadApp();
  sandbox.selectAirline('dorito');

  const colors = airlines().dorito.colors;
  assert.strictEqual(root.style['--brand-header-bg'], colors.headerBg);
  assert.strictEqual(root.style['--brand-header-text'], colors.headerText);
  assert.strictEqual(root.style['--brand-primary'], colors.primary);
  assert.strictEqual(root.style['--brand-accent'], colors.accent);
  assert.strictEqual(root.style['--brand-accent-soft'], colors.accentSoft);
  assert.strictEqual(root.style['--brand-accent-border'], colors.accentBorder);
  assert.strictEqual(root.style['--brand-pill-active-bg'], colors.pillActiveBg);
  assert.strictEqual(
    root.style['--brand-pill-active-text'],
    colors.pillActiveText
  );

  assert.strictEqual(els.step3Heading.textContent, 'Last Leg Block & Release');
  assert.strictEqual(els.releaseRequirementLabel.textContent, 'Release Type');
  assert.strictEqual(els.currentTzHelper.textContent, 'current timezone');
});

test('trip type: placeholder selected by default; user must choose trip type', () => {
  const { sandbox, els } = loadApp();
  sandbox.selectAirline('dorito');

  const select = els.tripTypeSelect;
  // 5 trip types + 1 disabled placeholder (hidden from dropdown)
  assert.strictEqual(select.children.length, 6);
  // Placeholder is selected by default (empty value)
  assert.strictEqual(select.value, '');
  assert.strictEqual(select.children[0].selected, true);
  // Placeholder at index 0 is disabled and hidden
  assert.strictEqual(select.children[0].disabled, true);
  assert.strictEqual(select.children[0].hidden, true);
  assert.strictEqual(select.children[0].textContent, 'select trip type');
  assert.strictEqual(
    select.children[1].textContent,
    'DOM/INTL Single Day Rotation'
  );

  // Badge and helper show placeholder state
  assert.strictEqual(els.activeRuleBadge.textContent, 'Select Trip Type');
  assert.strictEqual(els.skdHelperText.textContent, 'Select a trip type first');
  assert.strictEqual(els.skdInputContainer.classList.contains('hidden'), true);
  assert.strictEqual(els.tripTypeFootnote.classList.contains('hidden'), true);
});

test('trip type: multi-day hides the SKD input and keeps the threshold helper', () => {
  const { sandbox, els } = loadApp();
  sandbox.selectAirline('dorito');

  els.tripTypeSelect.value = 'multi_day';
  sandbox.handleTripTypeChange();

  assert.strictEqual(els.activeRuleBadge.textContent, 'Max 15:00');
  assert.strictEqual(
    els.skdHelperText.textContent,
    'Enter scheduled duty day if greater than 15:00'
  );
  assert.strictEqual(els.skdInputContainer.classList.contains('hidden'), true);
  assert.strictEqual(els.tripTypeFootnote.classList.contains('hidden'), true);
});

test('trip type: exception market shows the SKD input and the contractual footnote', () => {
  const { sandbox, els } = loadApp();
  sandbox.selectAirline('dorito');

  els.tripTypeSelect.value = 'exception_single';
  sandbox.handleTripTypeChange();

  assert.strictEqual(els.activeRuleBadge.textContent, 'Max SKD+2:00');
  assert.strictEqual(els.skdHelperText.textContent, 'Enter scheduled duty');
  assert.strictEqual(els.skdInputContainer.classList.contains('hidden'), false);
  assert.strictEqual(els.tripTypeFootnote.classList.contains('hidden'), false);
  assert.strictEqual(
    els.tripTypeFootnote.textContent,
    '*Exception Markets: Rotations identified pre-month in the bid packet that can be flown within one duty period due to market frequency or security issues (e.g., JFK-GEO-JFK).'
  );
});

test('release options: first option selected by default; click reselects and recalculates', () => {
  const { sandbox, els, state } = loadApp();
  sandbox.selectAirline('dorito');
  // Select a trip type first (required for recalculate to work)
  els.tripTypeSelect.value = 'single_day';
  sandbox.handleTripTypeChange();
  // Populate time zones so recalculate works with IANA values
  sandbox.populateTimeZoneSelects();
  // Set valid IANA time zone values and check-in time
  els.originTzSelect.value = 'America/New_York';
  els.currentTzSelect.value = 'America/Los_Angeles';
  // Create input elements (normally created by DOMContentLoaded)
  sandbox.document.getElementById('checkinInput');
  sandbox.document.getElementById('nowTimeInput');
  sandbox.document.getElementById('skdDutyInput');
  sandbox.document.getElementById('lastBlockInput');
  els.checkinInput.value = '07:30';
  els.nowTimeInput.value = '16:40';

  const grid = els.releaseOptionsGrid;
  assert.strictEqual(grid.children.length, 2);
  const [domestic, passport] = grid.children;

  assert.strictEqual(domestic.className, SELECTED_RELEASE_CLASS);
  assert.strictEqual(passport.className, UNSELECTED_RELEASE_CLASS);
  assert.match(domestic.innerHTML, /0:15 — Domestic \/ Standard/);
  assert.match(domestic.innerHTML, /Standard post-block/);
  assert.match(domestic.innerHTML, /border-brand-accent bg-brand-accent/);
  assert.match(domestic.innerHTML, /text-white/);
  assert.match(passport.innerHTML, /0:30 — Passport Required/);
  assert.match(passport.innerHTML, /Intl or customs/);
  assert.match(passport.innerHTML, /border-slate-400/);
  assert.doesNotMatch(
    passport.innerHTML,
    /w-1\.5 h-1\.5 rounded-full bg-white/
  );

  passport.click();

  assert.strictEqual(state().selectedReleaseMins, 30);
  assert.strictEqual(state().selectedReleaseShortName, 'Passport Req');
  assert.strictEqual(grid.children[0].className, UNSELECTED_RELEASE_CLASS);
  assert.strictEqual(grid.children[1].className, SELECTED_RELEASE_CLASS);
  assert.strictEqual(
    els.mathReleaseLabel.textContent,
    '- Release (Passport Req):'
  );
  assert.strictEqual(els.mathReleaseVal.textContent, '-00:30');
});

test('release options: resets to the airline default when the stored release is not offered', () => {
  const { sandbox, els, state, airlines } = loadApp();
  sandbox.selectAirline('dorito');

  state().selectedReleaseMins = 999;
  state().selectedReleaseShortName = 'Bogus';
  sandbox.populateReleaseOptions(airlines().dorito);

  assert.strictEqual(state().selectedReleaseMins, 15);
  assert.strictEqual(state().selectedReleaseShortName, 'Domestic');
  assert.strictEqual(
    els.releaseOptionsGrid.children[0].className,
    SELECTED_RELEASE_CLASS
  );
  assert.strictEqual(
    els.releaseOptionsGrid.children[1].className,
    UNSELECTED_RELEASE_CLASS
  );
});

test('time zone selects: populate US zones plus international airports', () => {
  const { sandbox, els, timeZones, airports } = loadApp();
  sandbox.populateTimeZoneSelects();

  const zones = timeZones();
  const intlAirports = airports();
  const expectedCount = 1 + zones.length + intlAirports.length;
  // Includes default "select" option at index 0
  assert.strictEqual(els.originTzSelect.children.length, expectedCount);
  assert.strictEqual(els.currentTzSelect.children.length, expectedCount);
  // Values are IANA identifiers (index 1 is first real US zone)
  assert.strictEqual(els.originTzSelect.children[0].value, '');
  assert.strictEqual(
    els.originTzSelect.children[0].textContent,
    'select origin TZ'
  );
  assert.strictEqual(els.originTzSelect.children[1].value, zones[0].iana);
  assert.strictEqual(els.originTzSelect.children[6].value, zones[5].iana);
  assert.strictEqual(els.currentTzSelect.children[0].value, '');
  assert.strictEqual(
    els.currentTzSelect.children[0].textContent,
    'select current time zone'
  );
  // Text content shows DST-aware codes (ET, CT, MT, PT, AKT, HT)
  assert.match(
    els.originTzSelect.children[1].textContent,
    /ET \(UTC[+-]?\d+\)/
  );
  assert.match(
    els.originTzSelect.children[6].textContent,
    /HT \(UTC[+-]?\d+\)/
  );
  assert.match(
    els.currentTzSelect.children[1].textContent,
    /Eastern Time — UTC[+-]?\d+/
  );
  assert.match(
    els.currentTzSelect.children[6].textContent,
    /Hawaii Time — UTC[+-]?\d+/
  );

  // First international airport follows the US zones
  const firstAirportOption = els.originTzSelect.children[zones.length + 1];
  assert.strictEqual(firstAirportOption.value, intlAirports[0].iana);
  assert.match(
    firstAirportOption.textContent,
    new RegExp(`${intlAirports[0].code} · ${intlAirports[0].city} — UTC`)
  );
});

test('international airport time zones: exclude US airports and cover shared zones by city', () => {
  const { sandbox, timeZones, airports } = loadApp();
  const intlAirports = airports();
  const codes = intlAirports.map((airport) => airport.code);

  assert.ok(intlAirports.length > 100, 'expected a broad airport list');
  assert.deepStrictEqual(Array.from(codes.slice(0, 8)), [
    'LHR',
    'AMS',
    'CDG',
    'FRA',
    'HND',
    'ICN',
    'TPE',
    'PVG',
  ]);
  for (const usCode of [
    'ATL',
    'JFK',
    'LAX',
    'ORD',
    'DFW',
    'DEN',
    'SFO',
    'SEA',
  ]) {
    assert.ok(!codes.includes(usCode), `${usCode} should not be in the list`);
  }

  const choices = sandbox.UI.timeZoneChoices(timeZones(), intlAirports);
  // Cities that share a zone remain individually searchable by city/airport.
  for (const [code, city, iana] of [
    ['FRA', 'Frankfurt', 'Europe/Berlin'],
    ['BRU', 'Brussels', 'Europe/Brussels'],
    ['AMS', 'Amsterdam', 'Europe/Amsterdam'],
    ['CDG', 'Paris', 'Europe/Paris'],
  ]) {
    const choice = choices.find((item) => item.code === code);
    assert.ok(choice, `${code} should be present`);
    assert.strictEqual(choice.city, city);
    assert.strictEqual(choice.value, iana);
  }
  const usChoice = choices.find((item) => item.code === 'ET');
  assert.strictEqual(usChoice.value, 'America/New_York');
});

test('time zone search: matches airport code, city, and country', () => {
  const { sandbox, timeZones, airports } = loadApp();
  const choices = sandbox.UI.timeZoneChoices(timeZones(), airports());
  const { searchTimeZoneChoices } = sandbox.UI;

  assert.strictEqual(searchTimeZoneChoices(choices, 'FRA')[0].code, 'FRA');
  assert.ok(
    searchTimeZoneChoices(choices, 'frankfurt').some((c) => c.code === 'FRA')
  );
  assert.strictEqual(searchTimeZoneChoices(choices, 'brussels')[0].code, 'BRU');
  assert.ok(
    searchTimeZoneChoices(choices, 'amsterdam').some((c) => c.code === 'AMS')
  );
  assert.ok(
    searchTimeZoneChoices(choices, 'japan').some((c) => c.code === 'NRT')
  );
  assert.ok(
    searchTimeZoneChoices(choices, 'germany').some((c) => c.code === 'FRA')
  );
  assert.strictEqual(searchTimeZoneChoices(choices, 'zzzzzz').length, 0);
});

test('time zone auto-detect: adds a detected option outside the US zones', () => {
  const { sandbox, timeZones, airports } = loadApp();
  const choices = sandbox.UI.timeZoneChoices(
    timeZones(),
    airports(),
    'Europe/Berlin'
  );

  assert.strictEqual(choices[0].kind, 'auto');
  assert.strictEqual(choices[0].value, 'Europe/Berlin');
  assert.match(choices[0].currentText, /Berlin \(auto-detected\) — UTC[+-]\d/);
});

test('airline reselection resets trip type to placeholder and release to first option', () => {
  const { sandbox, els, state } = loadApp();
  sandbox.selectAirline('dorito');

  els.tripTypeSelect.value = 'multi_day';
  sandbox.handleTripTypeChange();
  state().selectedReleaseMins = 30;
  state().selectedReleaseShortName = 'Passport Req';

  sandbox.selectAirline('dorito');

  // Trip type is reset to placeholder (empty), not first option
  assert.strictEqual(state().selectedTripTypeId, '');
  assert.strictEqual(state().selectedReleaseMins, 30);
  assert.strictEqual(state().selectedReleaseShortName, 'Passport Req');
  assert.strictEqual(els.tripTypeSelect.value, '');
  assert.strictEqual(
    els.releaseOptionsGrid.children[0].className,
    UNSELECTED_RELEASE_CLASS
  );
  assert.strictEqual(
    els.releaseOptionsGrid.children[1].className,
    SELECTED_RELEASE_CLASS
  );

  state().selectedReleaseMins = 999;
  state().selectedReleaseShortName = 'Bogus';
  sandbox.selectAirline('dorito');

  assert.strictEqual(state().selectedReleaseMins, 15);
  assert.strictEqual(state().selectedReleaseShortName, 'Domestic');
  assert.strictEqual(
    els.releaseOptionsGrid.children[0].className,
    SELECTED_RELEASE_CLASS
  );
  assert.strictEqual(
    els.releaseOptionsGrid.children[1].className,
    UNSELECTED_RELEASE_CLASS
  );
});

test('DOMContentLoaded: initializes controls and wires change/click handlers', () => {
  const { els, fireDomReady, sandbox } = loadApp();
  fireDomReady();

  assert.strictEqual(els.airlineSegmentedBar.children[0].textContent, 'Dorito');
  assert.strictEqual(
    els.airlineSegmentedBar.children[1].textContent,
    '+ More Airlines Soon'
  );
  // No trip type selected by default - placeholder is shown
  assert.strictEqual(els.tripTypeSelect.value, '');
  assert.strictEqual(els.tripTypeSelect.children.length, 6); // 5 trip types + 1 placeholder
  assert.strictEqual(els.activeRuleBadge.textContent, 'Select Trip Type');
  assert.strictEqual(els.skdInputContainer.classList.contains('hidden'), true);
  assert.strictEqual(els.releaseOptionsGrid.children.length, 2);
  assert.strictEqual(
    els.releaseOptionsGrid.children[0].className,
    SELECTED_RELEASE_CLASS
  );
  const airportCount = vm.runInContext('INTL_AIRPORTS', sandbox).length;
  assert.ok(
    els.originTzSelect.children.length >=
      1 + sandbox.US_TIMEZONES.length + airportCount
  );
  assert.ok(
    els.currentTzSelect.children.length >=
      1 + sandbox.US_TIMEZONES.length + airportCount
  );

  // Set up valid time zones and check-in for recalculate
  els.originTzSelect.value = 'America/New_York';
  els.currentTzSelect.value = 'America/Los_Angeles';
  sandbox.document.getElementById('checkinInput');
  sandbox.document.getElementById('nowTimeInput');
  sandbox.document.getElementById('skdDutyInput');
  sandbox.document.getElementById('lastBlockInput');
  els.checkinInput.value = '07:30';
  els.nowTimeInput.value = '16:40';

  // Trip type change through the wired change listener
  els.tripTypeSelect.value = 'multi_day';
  els.tripTypeSelect.dispatch('change');
  assert.strictEqual(els.activeRuleBadge.textContent, 'Max 15:00');
  assert.strictEqual(els.skdInputContainer.classList.contains('hidden'), true);

  // Release click through the wired click listener
  els.releaseOptionsGrid.children[1].click();
  assert.strictEqual(
    els.releaseOptionsGrid.children[0].className,
    UNSELECTED_RELEASE_CLASS
  );
  assert.strictEqual(
    els.releaseOptionsGrid.children[1].className,
    SELECTED_RELEASE_CLASS
  );
  assert.strictEqual(
    els.mathReleaseLabel.textContent,
    '- Release (Passport Req):'
  );
});

test('clock mode: manual focuses the time input and live resyncs', () => {
  const { els, fireDomReady, state } = loadApp();
  fireDomReady();

  const nowInput = els.nowTimeInput;
  let focusCalls = 0;
  let selectCalls = 0;
  nowInput.focus = () => {
    focusCalls += 1;
  };
  nowInput.select = () => {
    selectCalls += 1;
  };

  assert.strictEqual(state().isLiveClockSynced, true);
  assert.match(els.syncLiveBtn.className, /bg-emerald-500/);

  els.manualTimeBtn.click();
  assert.strictEqual(state().isLiveClockSynced, false);
  assert.strictEqual(focusCalls, 1);
  assert.strictEqual(selectCalls, 1);
  assert.match(els.manualTimeBtn.className, /bg-amber-500/);
  assert.match(els.syncLiveBtn.className, /bg-white\/10/);

  nowInput.value = '12:34';
  els.syncLiveBtn.click();
  assert.strictEqual(state().isLiveClockSynced, true);
  assert.match(nowInput.value, /^\d{2}:\d{2}$/);
  assert.match(els.syncLiveBtn.className, /bg-emerald-500/);
  assert.match(els.manualTimeBtn.className, /bg-white\/10/);
});

test('UI transitions: airline selection, trip type validation, and release selection/reset', () => {
  const { sandbox, airlines } = loadApp();
  const UI = sandbox.UI;
  const d = airlines().dorito;
  const base = {
    activeAirlineId: 'dorito',
    selectedTripTypeId: 'single_day',
    selectedReleaseMins: 15,
    selectedReleaseShortName: 'Domestic',
  };

  assert.strictEqual(
    UI.selectAirlineTransition(base, 'unknown', airlines()),
    base
  );
  assert.deepStrictEqual(
    plain(UI.selectAirlineTransition(base, 'dorito', airlines())),
    { ...base }
  );

  assert.strictEqual(
    UI.tripTypeTransition(base, d, 'multi_day').selectedTripTypeId,
    'multi_day'
  );
  assert.strictEqual(
    UI.tripTypeTransition(base, d, 'unknown').selectedTripTypeId,
    'single_day'
  );

  assert.strictEqual(UI.releaseTransition(base, d, 30).selectedReleaseMins, 30);
  assert.strictEqual(
    UI.releaseTransition(base, d, 30).selectedReleaseShortName,
    'Passport Req'
  );
  assert.strictEqual(UI.releaseTransition(base, d, 999), base);

  const reset = UI.releaseResetTransition(
    { ...base, selectedReleaseMins: 999 },
    d
  );
  assert.strictEqual(reset.selectedReleaseMins, 15);
  assert.strictEqual(reset.selectedReleaseShortName, 'Domestic');
  assert.strictEqual(UI.releaseResetTransition(base, d), base);
});

test('UI view models: airline bar, trip type, release, and time zone projections', () => {
  const { sandbox, airlines, timeZones } = loadApp();
  const UI = sandbox.UI;
  const d = airlines().dorito;
  const state = {
    activeAirlineId: 'dorito',
    selectedTripTypeId: 'multi_day',
    selectedReleaseMins: 30,
    selectedReleaseShortName: 'Passport Req',
  };

  const bar = UI.airlineBarView(airlines(), state);
  assert.strictEqual(
    bar.className,
    'grid grid-cols-2 gap-1.5 bg-black/30 p-1 rounded-xl border border-white/10'
  );
  assert.strictEqual(bar.buttons[0].isSelected, true);
  assert.strictEqual(
    bar.buttons[0].backgroundColor,
    'var(--brand-pill-active-bg)'
  );
  assert.strictEqual(bar.buttons[0].color, 'var(--brand-pill-active-text)');
  assert.strictEqual(bar.buttons[0].className, ACTIVE_PILL_CLASS);
  assert.strictEqual(bar.futureSlot.textContent, '+ More Airlines Soon');

  assert.deepStrictEqual(plain(UI.airlineLabels(d)), {
    step3Heading: 'Last Leg Block & Release',
    releaseRequirementLabel: 'Release Type',
    currentTzHelper: 'current timezone',
    reportTerm: 'Report Time',
  });

  const tripOptions = UI.tripTypeOptions(d, 'exception_single');
  // tripTypeOptions returns only real trip types (no placeholder)
  assert.strictEqual(tripOptions.length, 5);
  assert.strictEqual(tripOptions[2].selected, true); // exception_single is at index 2

  const exceptionTrip = d.tripTypes.find(
    (trip) => trip.id === 'exception_single'
  );
  assert.deepStrictEqual(plain(UI.tripTypeView(d, exceptionTrip)), {
    activeRuleBadge: 'Max SKD+2:00',
    skdHelperText: 'Enter scheduled duty',
    skdContainerHidden: false,
    footnoteText: exceptionTrip.footnote,
    footnoteHidden: false,
  });

  const releases = UI.releaseOptionsView(d, state);
  assert.strictEqual(releases.selectedReleaseMins, 30);
  assert.strictEqual(releases.selectedReleaseShortName, 'Passport Req');
  assert.strictEqual(releases.buttons[0].isSelected, false);
  assert.strictEqual(releases.buttons[1].isSelected, true);
  assert.match(releases.buttons[1].innerHTML, /Passport Required/);

  const invalidRelease = UI.releaseOptionsView(d, {
    ...state,
    selectedReleaseMins: 999,
  });
  assert.strictEqual(invalidRelease.selectedReleaseMins, 15);
  assert.strictEqual(invalidRelease.buttons[0].isSelected, true);

  const zones = UI.timeZoneOptions(timeZones());
  // timeZoneOptions returns only real time zones (no placeholder)
  assert.strictEqual(zones.origin.length, 6);
  assert.strictEqual(zones.current.length, 6);
  assert.strictEqual(zones.origin[0].value, 'America/New_York');
  // Text content shows DST-aware codes
  assert.match(zones.origin[0].textContent, /ET \(UTC[+-]?\d+\)/);
  assert.match(zones.current[5].textContent, /Hawaii Time — UTC[+-]?\d+/);
});
function receiptResult(overrides = {}) {
  return {
    maxExtensionMins: 900,
    originTimeout: { clock: '22:16', dayOffset: 0 },
    finalTimeout: { clock: '19:16', dayOffset: 0 },
    tzShiftMinutes: -180,
    originTzCode: 'EST',
    currentTzCode: 'PST',
    remainingMins: 156,
    ...overrides,
  };
}

const receiptContext = {
  checkinMinutes: 450,
  blockMinutes: 0,
  releaseMinutes: 15,
  tripShortBadge: 'Max 15:00 or SKD+2:00',
  releaseTerm: 'Release',
  selectedReleaseShortName: 'Domestic',
};

const GREEN_STATUS = {
  tier: 'green',
  headerText: 'TIME REMAINING',
  bannerClassName:
    'bg-emerald-600 text-white px-4 py-2.5 flex items-center justify-between border-b border-transparent transition-colors duration-200',
  bannerStyle: { backgroundColor: '', borderColor: '', color: '' },
  dotClassName: 'w-2.5 h-2.5 rounded-full bg-white animate-pulse',
  dotStyle: { backgroundColor: '' },
  pillClassName:
    'font-mono text-sm font-extrabold bg-black/25 px-3 py-0.5 rounded-full tabular-nums',
  pillStyle: { backgroundColor: '', color: '' },
};

const YELLOW_STATUS = {
  tier: 'yellow',
  headerText: 'CAUTION // TIME REMAINING',
  bannerClassName:
    'px-4 py-2.5 flex items-center justify-between border-b-2 transition-colors duration-200',
  bannerStyle: {
    backgroundColor: '#FFFBEB',
    borderColor: '#F59E0B',
    color: '#92400E',
  },
  dotClassName: 'w-2.5 h-2.5 rounded-full animate-pulse',
  dotStyle: { backgroundColor: '#D97706' },
  pillClassName:
    'font-mono text-sm font-extrabold px-3 py-0.5 rounded-full tabular-nums shadow-xs',
  pillStyle: { backgroundColor: '#F59E0B', color: '#FFFFFF' },
};

const RED_STATUS = {
  tier: 'red',
  headerText: 'OVER MAX // DUTY EXCEEDED',
  bannerClassName:
    'bg-rose-600 text-white px-4 py-2.5 flex items-center justify-between border-b border-transparent transition-colors duration-200',
  bannerStyle: { backgroundColor: '', borderColor: '', color: '' },
  dotClassName: 'w-2.5 h-2.5 rounded-full bg-white animate-pulse',
  dotStyle: { backgroundColor: '' },
  pillClassName:
    'font-mono text-sm font-extrabold bg-black/25 px-3 py-0.5 rounded-full tabular-nums',
  pillStyle: { backgroundColor: '', color: '' },
};

test('receipt view: primary outputs and exact audit lines', () => {
  const { sandbox } = loadApp();
  const view = sandbox.UI.receiptView(receiptResult(), receiptContext);

  assert.strictEqual(view.primary.timeoutClock, '19:16');
  assert.strictEqual(view.primary.timeoutTz, 'PST');
  assert.strictEqual(view.primary.appliedLimitSummary, 'Max: 15:00');
  assert.deepStrictEqual(plain(view.receipt), {
    checkin: '07:30 EST',
    limitLabel: '+ Limit (Max 15:00 or SKD+2:00):',
    limitValue: '+15:00',
    blockValue: '-00:00',
    releaseLabel: '- Release (Domestic):',
    releaseValue: '-00:15',
    originTimeout: '22:16 EST',
    tzShift: '-3h (EST → PST)',
    finalTimeout: '19:16 PST',
  });
});

test('receipt view: status tier boundaries and exact presentation tokens', () => {
  const { sandbox } = loadApp();
  const UI = sandbox.UI;
  const cases = [
    { remainingMins: 31, pillText: 'T-0:31', status: GREEN_STATUS },
    { remainingMins: 30, pillText: 'T-00:30', status: YELLOW_STATUS },
    { remainingMins: 1, pillText: 'T-00:01', status: YELLOW_STATUS },
    { remainingMins: 0, pillText: '0:00 OVER MAX', status: RED_STATUS },
    { remainingMins: -34, pillText: '0:34 OVER MAX', status: RED_STATUS },
  ];

  for (const testCase of cases) {
    const view = UI.receiptView(
      receiptResult({ remainingMins: testCase.remainingMins }),
      receiptContext
    );
    assert.strictEqual(view.status.tier, testCase.status.tier);
    assert.strictEqual(view.status.headerText, testCase.status.headerText);
    assert.strictEqual(view.status.pillText, testCase.pillText);
    assert.strictEqual(
      view.status.bannerClassName,
      testCase.status.bannerClassName
    );
    assert.deepStrictEqual(
      plain(view.status.bannerStyle),
      testCase.status.bannerStyle
    );
    assert.strictEqual(view.status.dotClassName, testCase.status.dotClassName);
    assert.deepStrictEqual(
      plain(view.status.dotStyle),
      testCase.status.dotStyle
    );
    assert.strictEqual(
      view.status.pillClassName,
      testCase.status.pillClassName
    );
    assert.deepStrictEqual(
      plain(view.status.pillStyle),
      testCase.status.pillStyle
    );
  }
});

test('receipt view: day rollover badge text and exact class tokens', () => {
  const { sandbox } = loadApp();
  const UI = sandbox.UI;
  const cases = [
    {
      dayOffset: 0,
      text: 'Same Duty Day',
      className:
        'text-[11px] font-mono font-bold px-2.5 py-1 rounded-lg bg-slate-100 text-slate-600 border border-slate-200',
    },
    {
      dayOffset: 1,
      text: '+1d Next Day',
      className:
        'text-[11px] font-mono font-bold px-2.5 py-1 rounded-lg bg-amber-100 text-amber-900 border border-amber-300',
    },
    {
      dayOffset: -1,
      text: '-1d Prev Day',
      className:
        'text-[11px] font-mono font-bold px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 border border-slate-200',
    },
  ];

  for (const testCase of cases) {
    const view = UI.receiptView(
      receiptResult({
        finalTimeout: { clock: '12:46', dayOffset: testCase.dayOffset },
      }),
      receiptContext
    );
    assert.strictEqual(view.dayRolloverBadge.text, testCase.text);
    assert.strictEqual(view.dayRolloverBadge.className, testCase.className);
  }
});

test('receipt view: time zone shift badge', () => {
  const { sandbox } = loadApp();
  const UI = sandbox.UI;
  assert.strictEqual(
    UI.receiptView(receiptResult({ tzShiftMinutes: 0 }), receiptContext)
      .tzShiftBadge.text,
    'Same TZ (0h)'
  );
  assert.strictEqual(
    UI.receiptView(receiptResult({ tzShiftMinutes: -180 }), receiptContext)
      .tzShiftBadge.text,
    '-3h behind'
  );
  assert.strictEqual(
    UI.receiptView(receiptResult({ tzShiftMinutes: 120 }), receiptContext)
      .tzShiftBadge.text,
    '+2h ahead'
  );
  assert.strictEqual(
    UI.receiptView(receiptResult({ tzShiftMinutes: -30 }), receiptContext)
      .tzShiftBadge.text,
    '-30m behind'
  );
  assert.strictEqual(
    UI.receiptView(receiptResult({ tzShiftMinutes: 90 }), receiptContext)
      .tzShiftBadge.text,
    '+1h 30m ahead'
  );
  assert.strictEqual(
    UI.receiptView(receiptResult({ tzShiftMinutes: -45 }), receiptContext)
      .tzShiftBadge.text,
    '-45m behind'
  );
});

test('receipt view: pure and deterministic', () => {
  const { sandbox } = loadApp();
  const result = receiptResult();
  const snapshot = plain(result);
  const first = sandbox.UI.receiptView(result, receiptContext);
  const second = sandbox.UI.receiptView(result, receiptContext);

  assert.deepStrictEqual(plain(first), plain(second));
  assert.deepStrictEqual(plain(result), snapshot);
});

test('adapter recalculate: receipt/status view-model writes exact classes and audit lines', () => {
  const { sandbox, els } = loadApp();
  const T = sandbox;
  const state = {
    activeAirlineId: 'dorito',
    selectedTripTypeId: 'single_day',
    selectedReleaseMins: 15,
    selectedReleaseShortName: 'Domestic',
  };

  const setInputs = (values) => {
    for (const [id, value] of Object.entries(values)) {
      if (!els[id]) {
        els[id] = new FakeElement(SELECT_IDS.has(id) ? 'select' : 'div', id);
      }
      els[id].value = value;
    }
  };

  // Use IANA zones (new format). In December (standard time), these are EST/PST.
  setInputs({
    checkinInput: '07:30',
    skdDutyInput: '',
    lastBlockInput: '',
    originTzSelect: 'America/New_York',
    currentTzSelect: 'America/Los_Angeles',
    nowTimeInput: '16:40',
  });
  T.recalculate(state);
  assert.strictEqual(els.timeoutClockOutput.textContent, '19:16');
  // In standard time (winter), America/Los_Angeles is PST
  assert.match(els.timeoutTzOutput.textContent, /^(PST|PDT)$/);
  assert.strictEqual(els.appliedLimitSummary.textContent, 'Max: 15:00');
  assert.strictEqual(els.statusBanner.className, GREEN_STATUS.bannerClassName);
  assert.strictEqual(els.statusBanner.style.backgroundColor, '');
  assert.strictEqual(els.statusDot.className, GREEN_STATUS.dotClassName);
  assert.strictEqual(els.statusDot.style.backgroundColor, '');
  assert.strictEqual(els.statusHeaderText.textContent, 'TIME REMAINING');
  assert.strictEqual(
    els.statusCountdownPill.className,
    GREEN_STATUS.pillClassName
  );
  assert.strictEqual(els.statusCountdownPill.textContent, 'T-2:36');
  assert.strictEqual(els.dayRolloverBadge.textContent, 'Same Duty Day');
  assert.strictEqual(
    els.dayRolloverBadge.className,
    'text-[11px] font-mono font-bold px-2.5 py-1 rounded-lg bg-slate-100 text-slate-600 border border-slate-200'
  );
  assert.strictEqual(els.tzShiftBadge.textContent, '-3h behind');
  assert.strictEqual(els.mathCheckin.textContent, '07:30 EST');
  assert.strictEqual(
    els.mathLimitLabel.textContent,
    '+ Limit (Max 15:00 or SKD+2:00):'
  );
  assert.strictEqual(els.mathLimitVal.textContent, '+15:00');
  assert.strictEqual(els.mathBlockVal.textContent, '-00:00');
  assert.strictEqual(els.mathReleaseLabel.textContent, '- Release (Domestic):');
  assert.strictEqual(els.mathReleaseVal.textContent, '-00:15');
  assert.strictEqual(els.mathOriginTimeout.textContent, '22:16 EST');
  assert.strictEqual(els.mathTzShift.textContent, '-3h (EST → PST)');
  assert.strictEqual(els.mathFinalTimeout.textContent, '19:16 PST');

  setInputs({ nowTimeInput: '19:10' });
  T.recalculate(state);
  assert.strictEqual(els.statusBanner.className, YELLOW_STATUS.bannerClassName);
  assert.strictEqual(els.statusBanner.style.backgroundColor, '#FFFBEB');
  assert.strictEqual(els.statusBanner.style.borderColor, '#F59E0B');
  assert.strictEqual(els.statusBanner.style.color, '#92400E');
  assert.strictEqual(els.statusDot.className, YELLOW_STATUS.dotClassName);
  assert.strictEqual(els.statusDot.style.backgroundColor, '#D97706');
  assert.strictEqual(
    els.statusHeaderText.textContent,
    'CAUTION // TIME REMAINING'
  );
  assert.strictEqual(
    els.statusCountdownPill.className,
    YELLOW_STATUS.pillClassName
  );
  assert.strictEqual(els.statusCountdownPill.style.backgroundColor, '#F59E0B');
  assert.strictEqual(els.statusCountdownPill.style.color, '#FFFFFF');
  assert.strictEqual(els.statusCountdownPill.textContent, 'T-00:06');

  setInputs({ nowTimeInput: '19:20' });
  T.recalculate(state);
  assert.strictEqual(els.statusBanner.className, RED_STATUS.bannerClassName);
  assert.strictEqual(els.statusBanner.style.backgroundColor, '');
  assert.strictEqual(els.statusDot.className, RED_STATUS.dotClassName);
  assert.strictEqual(els.statusDot.style.backgroundColor, '');
  assert.strictEqual(
    els.statusHeaderText.textContent,
    'OVER MAX // DUTY EXCEEDED'
  );
  assert.strictEqual(
    els.statusCountdownPill.className,
    RED_STATUS.pillClassName
  );
  assert.strictEqual(els.statusCountdownPill.style.backgroundColor, '');
  assert.strictEqual(els.statusCountdownPill.style.color, '');
  assert.strictEqual(els.statusCountdownPill.textContent, '0:04 OVER MAX');

  // Use IANA zones (new format). In standard time, America/New_York is EST.
  setInputs({
    checkinInput: '22:00',
    nowTimeInput: '01:00',
    originTzSelect: 'America/New_York',
    currentTzSelect: 'America/New_York',
  });
  T.recalculate(state);
  assert.strictEqual(els.timeoutClockOutput.textContent, '12:46');
  assert.strictEqual(els.dayRolloverBadge.textContent, '+1d Next Day');
  assert.strictEqual(
    els.dayRolloverBadge.className,
    'text-[11px] font-mono font-bold px-2.5 py-1 rounded-lg bg-amber-100 text-amber-900 border border-amber-300'
  );
  assert.match(els.mathOriginTimeout.textContent, /12:46 (EST|EDT)/);
  assert.match(els.mathFinalTimeout.textContent, /12:46 (EST|EDT)/);
});

test('DOM entry: typing into the initialized check-in input uses the pure policy', () => {
  const { els, fireDomReady } = loadApp();
  fireDomReady();

  const checkin = els.checkinInput;
  checkin.value = '';
  checkin.selectionStart = 0;
  checkin.selectionEnd = 0;

  checkin.dispatchKeydown({ key: '7' });
  assert.strictEqual(checkin.value, '00:07');
  assert.strictEqual(checkin.selectionStart, 5);
  assert.strictEqual(checkin.selectionEnd, 5);

  checkin.dispatchKeydown({ key: '3' });
  assert.strictEqual(checkin.value, '00:73');

  checkin.dispatchKeydown({ key: '0' });
  assert.strictEqual(checkin.value, '07:30');

  checkin.value = '07:30';
  checkin.selectionStart = 0;
  checkin.selectionEnd = 2;
  checkin.dispatchKeydown({ key: '1' });
  assert.strictEqual(checkin.value, '01:30');

  checkin.value = '07:30';
  checkin.selectionStart = 5;
  checkin.selectionEnd = 5;
  checkin.dispatchKeydown({ key: 'Backspace' });
  assert.strictEqual(checkin.value, '00:73');

  checkin.value = '130';
  checkin.selectionStart = 3;
  checkin.selectionEnd = 3;
  checkin.dispatchInput();
  assert.strictEqual(checkin.value, '01:30');

  checkin.value = '730';
  checkin.dispatchBlur();
  assert.strictEqual(checkin.value, '07:30');
});
