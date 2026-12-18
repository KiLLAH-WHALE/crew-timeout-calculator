const test = require('node:test');
const assert = require('node:assert');

// Load the module - supports both browser (globalThis) and Node (require)
let createTripTypeAdapter;
try {
  const mod = require('../modules/trip-type.js');
  createTripTypeAdapter = mod.createTripTypeAdapter;
} catch {
  // Browser-like loading for test environment
  const fs = require('node:fs');
  const path = require('node:path');
  const vm = require('node:vm');
  const SOURCE = fs.readFileSync(path.join(__dirname, '..', 'modules', 'trip-type.js'), 'utf8');
  const sandbox = { globalThis: {} };
  vm.createContext(sandbox);
  vm.runInContext(SOURCE, sandbox);
  createTripTypeAdapter = sandbox.globalThis.createTripTypeAdapter;
}

// Test data: Dorito trip type configs from AIRLINES
const DORITO_TRIP_TYPES = {
  single_day: {
    id: 'single_day',
    label: 'DOM/INTL Single Day Rotation',
    shortBadge: 'Max 15:00 or SKD+2:00',
    needsSkd: true,
    skdOnly: false,
    skdThresholdLabel: '15:00',
    footnote: '',
    maxSkdMinutes: 16 * 60,
    maxDutyMinutes: 17 * 60,
    addsOneMinuteOver: true
  },
  multi_day: {
    id: 'multi_day',
    label: 'DOM/INTL Multi-Day Rotation',
    shortBadge: 'Max 15:00',
    needsSkd: false,
    skdOnly: false,
    skdThresholdLabel: '15:00',
    footnote: '',
    maxDutyMinutes: 15 * 60,
    addsOneMinuteOver: true
  },
  exception_single: {
    id: 'exception_single',
    label: 'INTL Single Day Rotation > 14h (Exception Markets)*',
    shortBadge: 'Max SKD+2:00',
    needsSkd: true,
    skdOnly: true,
    skdThresholdLabel: '16:00',
    footnote: '*Exception Markets: Rotations identified pre-month in the bid packet that can be flown within one duty period due to market frequency or security issues (e.g., JFK-GEO-JFK).',
    maxSkdMinutes: 16 * 60,
    maxDutyMinutes: 18 * 60,
    addsOneMinuteOver: true
  },
  transoceanic: {
    id: 'transoceanic',
    label: 'Transoceanic',
    shortBadge: 'Max 16:00 or SKD+3:00',
    needsSkd: true,
    skdOnly: false,
    skdThresholdLabel: '16:00',
    footnote: '',
    maxSkdMinutes: 18 * 60,
    maxDutyMinutes: 19 * 60,
    addsOneMinuteOver: true
  },
  transoceanic_ulr: {
    id: 'transoceanic_ulr',
    label: 'Transoceanic > 12 Block Hours / Ultra Long Range',
    shortBadge: 'Max SKD+3:00',
    needsSkd: true,
    skdOnly: true,
    skdThresholdLabel: '12:00',
    footnote: '',
    maxSkdMinutes: 18 * 60,
    maxDutyMinutes: 19 * 60,
    addsOneMinuteOver: true
  }
};

test('TripTypeModule: createTripTypeAdapter factory exists', () => {
  assert.strictEqual(typeof createTripTypeAdapter, 'function');
});

test('TripTypeAdapter: single_day - calcMaxMins formula', () => {
  const adapter = createTripTypeAdapter(DORITO_TRIP_TYPES.single_day);
  // Formula: max(15:00, cappedSkd + 2:00), capped at maxDutyMinutes (17:00)
  // SKD within cap (10:00) -> max(15:00, 12:00) = 15:00 (900)
  assert.strictEqual(adapter.calcMaxMins(10 * 60), 15 * 60);
  // SKD at cap (16:00) -> max(15:00, 18:00) = 18:00 but capped at 17:00
  assert.strictEqual(adapter.calcMaxMins(16 * 60), 17 * 60);
  // SKD over cap (20:00) -> capped to 16:00 -> max(15:00, 18:00) = 18:00 but capped at 17:00
  assert.strictEqual(adapter.calcMaxMins(20 * 60), 17 * 60);
  // SKD way over cap (99:00) -> capped to 16:00 -> max(15:00, 18:00) = 18:00 but capped at 17:00
  assert.strictEqual(adapter.calcMaxMins(99 * 60), 17 * 60);
  // SKD below 15:00 threshold (5:00) -> max(15:00, 7:00) = 15:00
  assert.strictEqual(adapter.calcMaxMins(5 * 60), 15 * 60);
});

test('TripTypeAdapter: multi_day - calcMaxMins formula', () => {
  const adapter = createTripTypeAdapter(DORITO_TRIP_TYPES.multi_day);
  // Formula: 15:00 fixed, capped at maxDutyMinutes (15:00)
  assert.strictEqual(adapter.calcMaxMins(0), 15 * 60);
  assert.strictEqual(adapter.calcMaxMins(10 * 60), 15 * 60);
  assert.strictEqual(adapter.calcMaxMins(20 * 60), 15 * 60);
});

test('TripTypeAdapter: exception_single - calcMaxMins formula', () => {
  const adapter = createTripTypeAdapter(DORITO_TRIP_TYPES.exception_single);
  // Formula: cappedSkd + 2:00, capped at maxDutyMinutes (18:00), SKD capped at 16:00
  assert.strictEqual(adapter.calcMaxMins(10 * 60), 12 * 60);
  assert.strictEqual(adapter.calcMaxMins(16 * 60), 18 * 60);
  assert.strictEqual(adapter.calcMaxMins(20 * 60), 18 * 60); // capped SKD 16:00 + 2:00 = 18:00
  assert.strictEqual(adapter.calcMaxMins(99 * 60), 18 * 60);
});

test('TripTypeAdapter: transoceanic - calcMaxMins formula', () => {
  const adapter = createTripTypeAdapter(DORITO_TRIP_TYPES.transoceanic);
  // Formula: max(16:00, cappedSkd + 3:00), capped at maxDutyMinutes (19:00), SKD capped at 18:00
  assert.strictEqual(adapter.calcMaxMins(10 * 60), 16 * 60); // max(16:00, 13:00) = 16:00
  assert.strictEqual(adapter.calcMaxMins(14 * 60), 17 * 60); // max(16:00, 17:00) = 17:00
  assert.strictEqual(adapter.calcMaxMins(16 * 60), 19 * 60); // max(16:00, 19:00) = 19:00 (capped)
  assert.strictEqual(adapter.calcMaxMins(18 * 60), 19 * 60); // SKD capped at 18:00, +3:00 = 21:00, capped at 19:00
  assert.strictEqual(adapter.calcMaxMins(20 * 60), 19 * 60);
});

test('TripTypeAdapter: transoceanic_ulr - calcMaxMins formula', () => {
  const adapter = createTripTypeAdapter(DORITO_TRIP_TYPES.transoceanic_ulr);
  // Formula: cappedSkd + 3:00, capped at maxDutyMinutes (19:00), SKD capped at 18:00
  assert.strictEqual(adapter.calcMaxMins(10 * 60), 13 * 60);
  assert.strictEqual(adapter.calcMaxMins(16 * 60), 19 * 60);
  assert.strictEqual(adapter.calcMaxMins(18 * 60), 19 * 60); // capped at 19:00
  assert.strictEqual(adapter.calcMaxMins(20 * 60), 19 * 60);
});

test('TripTypeAdapter: validateSkd returns capped value and warning', () => {
  const adapter = createTripTypeAdapter(DORITO_TRIP_TYPES.single_day);
  // Within cap
  const within = adapter.validateSkd(10 * 60);
  assert.strictEqual(within.capped, 10 * 60);
  assert.strictEqual(within.warning, undefined);

  // At cap
  const atCap = adapter.validateSkd(16 * 60);
  assert.strictEqual(atCap.capped, 16 * 60);
  assert.strictEqual(atCap.warning, undefined);

  // Over cap
  const overCap = adapter.validateSkd(20 * 60);
  assert.strictEqual(overCap.capped, 16 * 60);
  assert.ok(overCap.warning);
  assert.match(overCap.warning, /capped at/);

  // Way over cap
  const wayOver = adapter.validateSkd(99 * 60);
  assert.strictEqual(wayOver.capped, 16 * 60);
  assert.ok(wayOver.warning);

  // Trip type without SKD cap (multi_day has no maxSkdMinutes)
  const multiAdapter = createTripTypeAdapter(DORITO_TRIP_TYPES.multi_day);
  const noCap = multiAdapter.validateSkd(99 * 60);
  assert.strictEqual(noCap.capped, 99 * 60);
  assert.strictEqual(noCap.warning, undefined);
});

test('TripTypeAdapter: validateSkd for skdOnly trip types', () => {
  const adapter = createTripTypeAdapter(DORITO_TRIP_TYPES.exception_single);
  // Even though it's skdOnly, validateSkd should still cap
  const over = adapter.validateSkd(20 * 60);
  assert.strictEqual(over.capped, 16 * 60);
  assert.ok(over.warning);
});

test('TripTypeAdapter: validateBlock', () => {
  const adapter = createTripTypeAdapter(DORITO_TRIP_TYPES.single_day);
  // Valid block + release
  // SKD=10h -> max duty = max(15:00, 12:00) = 15:00 (900 min) capped at 17:00
  const valid = adapter.validateBlock(5 * 60, 15, 10 * 60); // block=5h, release=15m, SKD=10h -> max duty=15h
  assert.strictEqual(valid.valid, true);
  assert.strictEqual(valid.warning, undefined);

  // Block below minimum (15 min)
  const tooShort = adapter.validateBlock(10, 15, 10 * 60);
  assert.strictEqual(tooShort.valid, false);
  assert.ok(tooShort.warning);
  assert.match(tooShort.warning, /at least/);

  // Block above maximum (17:59)
  const tooLong = adapter.validateBlock(18 * 60, 15, 10 * 60);
  assert.strictEqual(tooLong.valid, false);
  assert.ok(tooLong.warning);
  assert.match(tooLong.warning, /exceeds/);

  // Block + release exceeds duty limit
  // max duty = 15:00 (900 min), block=10h (600) + release=15m (15) = 615 < 900 OK
  const okBlock = adapter.validateBlock(10 * 60, 15, 10 * 60);
  assert.strictEqual(okBlock.valid, true);

  // Block 14h (840) + 15m = 855 < 900 OK
  const okBlock2 = adapter.validateBlock(14 * 60, 15, 10 * 60);
  assert.strictEqual(okBlock2.valid, true);

  // Block 15h (900) + 15m = 915 > 900
  const exceedsDuty = adapter.validateBlock(15 * 60, 15, 10 * 60);
  assert.strictEqual(exceedsDuty.valid, false);
  assert.ok(exceedsDuty.warning);
  assert.match(exceedsDuty.warning, /exceeds max duty/);
});

test('TripTypeAdapter: validateBlock uses capped SKD for duty limit calculation', () => {
  const adapter = createTripTypeAdapter(DORITO_TRIP_TYPES.single_day);
  // SKD 20:00 (over cap of 16:00) -> capped to 16:00 -> max duty = 17:00 (capped)
  // Block 16h + release 15m = 975, max duty = 1020 (17:00) -> valid
  const valid = adapter.validateBlock(16 * 60, 15, 20 * 60);
  assert.strictEqual(valid.valid, true);

  // Block 17h + release 15m = 1035 > 1020 -> invalid
  const invalid = adapter.validateBlock(17 * 60, 15, 20 * 60);
  assert.strictEqual(invalid.valid, false);
  assert.ok(invalid.warning);
});

test('TripTypeAdapter: metadata getters', () => {
  const adapter = createTripTypeAdapter(DORITO_TRIP_TYPES.single_day);
  assert.strictEqual(adapter.getBadge(), 'Max 15:00 or SKD+2:00');
  assert.strictEqual(adapter.getFootnote(), null); // empty footnote returns null
  assert.strictEqual(adapter.getSkdHelperText(), 'Enter scheduled duty day if greater than 15:00');
  assert.strictEqual(adapter.needsSkd(), true);
  assert.strictEqual(adapter.getSkdThresholdLabel(), '15:00');
  assert.strictEqual(adapter.addsOneMinuteOver(), true);
  assert.strictEqual(adapter.getMaxSkdMinutes(), 16 * 60);
  assert.strictEqual(adapter.getMaxDutyMinutes(), 17 * 60);
});

test('TripTypeAdapter: multi_day metadata', () => {
  const adapter = createTripTypeAdapter(DORITO_TRIP_TYPES.multi_day);
  assert.strictEqual(adapter.getBadge(), 'Max 15:00');
  assert.strictEqual(adapter.getFootnote(), null); // empty footnote returns null
  assert.strictEqual(adapter.getSkdHelperText(), 'Enter scheduled duty day if greater than 15:00');
  assert.strictEqual(adapter.needsSkd(), false);
  assert.strictEqual(adapter.getSkdThresholdLabel(), '15:00');
  assert.strictEqual(adapter.addsOneMinuteOver(), true);
  assert.strictEqual(adapter.getMaxSkdMinutes(), null);
  assert.strictEqual(adapter.getMaxDutyMinutes(), 15 * 60);
});

test('TripTypeAdapter: exception_single metadata', () => {
  const adapter = createTripTypeAdapter(DORITO_TRIP_TYPES.exception_single);
  assert.strictEqual(adapter.getBadge(), 'Max SKD+2:00');
  assert.ok(adapter.getFootnote());
  assert.match(adapter.getFootnote(), /Exception Markets/);
  assert.strictEqual(adapter.getSkdHelperText(), 'Enter scheduled duty');
  assert.strictEqual(adapter.needsSkd(), true);
  assert.strictEqual(adapter.getSkdThresholdLabel(), '16:00');
  assert.strictEqual(adapter.addsOneMinuteOver(), true);
  assert.strictEqual(adapter.getMaxSkdMinutes(), 16 * 60);
  assert.strictEqual(adapter.getMaxDutyMinutes(), 18 * 60);
});

test('TripTypeAdapter: transoceanic metadata', () => {
  const adapter = createTripTypeAdapter(DORITO_TRIP_TYPES.transoceanic);
  assert.strictEqual(adapter.getBadge(), 'Max 16:00 or SKD+3:00');
  assert.strictEqual(adapter.getSkdHelperText(), 'Enter scheduled duty day if greater than 16:00');
  assert.strictEqual(adapter.needsSkd(), true);
  assert.strictEqual(adapter.getMaxSkdMinutes(), 18 * 60);
  assert.strictEqual(adapter.getMaxDutyMinutes(), 19 * 60);
});

test('TripTypeAdapter: transoceanic_ulr metadata', () => {
  const adapter = createTripTypeAdapter(DORITO_TRIP_TYPES.transoceanic_ulr);
  assert.strictEqual(adapter.getBadge(), 'Max SKD+3:00');
  assert.strictEqual(adapter.getSkdHelperText(), 'Enter scheduled duty');
  assert.strictEqual(adapter.needsSkd(), true);
  assert.strictEqual(adapter.getMaxSkdMinutes(), 18 * 60);
  assert.strictEqual(adapter.getMaxDutyMinutes(), 19 * 60);
});

test('TripTypeAdapter: pure and deterministic', () => {
  const adapter = createTripTypeAdapter(DORITO_TRIP_TYPES.single_day);
  const input = 10 * 60;
  const first = adapter.calcMaxMins(input);
  const second = adapter.calcMaxMins(input);
  assert.strictEqual(first, second);
});