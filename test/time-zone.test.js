const test = require('node:test');
const assert = require('node:assert');

let createTimeZoneAdapter;
try {
  const mod = require('../modules/time-zone.js');
  createTimeZoneAdapter = mod.createTimeZoneAdapter;
} catch {
  const fs = require('node:fs');
  const path = require('node:path');
  const vm = require('node:vm');
  const SOURCE = fs.readFileSync(path.join(__dirname, '..', 'modules', 'time-zone.js'), 'utf8');
  const sandbox = { globalThis: {} };
  vm.createContext(sandbox);
  vm.runInContext(SOURCE, sandbox);
  createTimeZoneAdapter = sandbox.globalThis.createTimeZoneAdapter;
}

// US_TIMEZONES from the app
const US_TIMEZONES = [
  { code: 'ET', name: 'Eastern Time', iana: 'America/New_York' },
  { code: 'CT', name: 'Central Time', iana: 'America/Chicago' },
  { code: 'MT', name: 'Mountain Time', iana: 'America/Denver' },
  { code: 'PT', name: 'Pacific Time', iana: 'America/Los_Angeles' },
  { code: 'AKT', name: 'Alaska Time', iana: 'America/Anchorage' },
  { code: 'HT', name: 'Hawaii Time', iana: 'Pacific/Honolulu' }
];

test('TimeZoneModule: createTimeZoneAdapter factory exists', () => {
  assert.strictEqual(typeof createTimeZoneAdapter, 'function');
});

test('TimeZoneAdapter: getOffsetMinutes returns offset in minutes for IANA zone', () => {
  const adapter = createTimeZoneAdapter(US_TIMEZONES);
  const refDate = new Date('2026-01-15'); // Winter (standard time)

  // In January, EST = UTC-5, CST = UTC-6, MST = UTC-7, PST = UTC-8, AKST = UTC-9, HST = UTC-10
  assert.strictEqual(adapter.getOffsetMinutes('America/New_York', refDate), -5 * 60);
  assert.strictEqual(adapter.getOffsetMinutes('America/Chicago', refDate), -6 * 60);
  assert.strictEqual(adapter.getOffsetMinutes('America/Denver', refDate), -7 * 60);
  assert.strictEqual(adapter.getOffsetMinutes('America/Los_Angeles', refDate), -8 * 60);
  assert.strictEqual(adapter.getOffsetMinutes('America/Anchorage', refDate), -9 * 60);
  assert.strictEqual(adapter.getOffsetMinutes('Pacific/Honolulu', refDate), -10 * 60);
});

test('TimeZoneAdapter: getOffsetMinutes handles DST (summer)', () => {
  const adapter = createTimeZoneAdapter(US_TIMEZONES);
  const refDate = new Date('2026-07-15'); // Summer (DST)

  // In July, EDT = UTC-4, CDT = UTC-5, MDT = UTC-6, PDT = UTC-7, AKDT = UTC-8, HST = UTC-10 (no DST)
  assert.strictEqual(adapter.getOffsetMinutes('America/New_York', refDate), -4 * 60);
  assert.strictEqual(adapter.getOffsetMinutes('America/Chicago', refDate), -5 * 60);
  assert.strictEqual(adapter.getOffsetMinutes('America/Denver', refDate), -6 * 60);
  assert.strictEqual(adapter.getOffsetMinutes('America/Los_Angeles', refDate), -7 * 60);
  assert.strictEqual(adapter.getOffsetMinutes('America/Anchorage', refDate), -8 * 60);
  assert.strictEqual(adapter.getOffsetMinutes('Pacific/Honolulu', refDate), -10 * 60);
});

test('TimeZoneAdapter: getCode returns display code for IANA zone', () => {
  const adapter = createTimeZoneAdapter(US_TIMEZONES);
  const refDate = new Date('2026-01-15');

  assert.strictEqual(adapter.getCode('America/New_York', refDate), 'EST');
  assert.strictEqual(adapter.getCode('America/Chicago', refDate), 'CST');
  assert.strictEqual(adapter.getCode('America/Denver', refDate), 'MST');
  assert.strictEqual(adapter.getCode('America/Los_Angeles', refDate), 'PST');
  assert.strictEqual(adapter.getCode('America/Anchorage', refDate), 'AKST');
  assert.strictEqual(adapter.getCode('Pacific/Honolulu', refDate), 'HST');
});

test('TimeZoneAdapter: getCode returns DST code in summer', () => {
  const adapter = createTimeZoneAdapter(US_TIMEZONES);
  const refDate = new Date('2026-07-15');

  assert.strictEqual(adapter.getCode('America/New_York', refDate), 'EDT');
  assert.strictEqual(adapter.getCode('America/Chicago', refDate), 'CDT');
  assert.strictEqual(adapter.getCode('America/Denver', refDate), 'MDT');
  assert.strictEqual(adapter.getCode('America/Los_Angeles', refDate), 'PDT');
  assert.strictEqual(adapter.getCode('America/Anchorage', refDate), 'AKDT');
  assert.strictEqual(adapter.getCode('Pacific/Honolulu', refDate), 'HST');
});

test('TimeZoneAdapter: formatShift handles whole hours', () => {
  const adapter = createTimeZoneAdapter(US_TIMEZONES);
  assert.deepStrictEqual(adapter.formatShift(0), { text: 'Same TZ (0h)', isZero: true });
  assert.deepStrictEqual(adapter.formatShift(180), { text: '+3h ahead', isZero: false });
  assert.deepStrictEqual(adapter.formatShift(-180), { text: '-3h behind', isZero: false });
  assert.deepStrictEqual(adapter.formatShift(360), { text: '+6h ahead', isZero: false });
  assert.deepStrictEqual(adapter.formatShift(-360), { text: '-6h behind', isZero: false });
});

test('TimeZoneAdapter: formatShift handles fractional minutes (issue #7)', () => {
  const adapter = createTimeZoneAdapter(US_TIMEZONES);
  // Only show whole hours if exact, otherwise show hours and minutes
  assert.deepStrictEqual(adapter.formatShift(30), { text: '+30m ahead', isZero: false });
  assert.deepStrictEqual(adapter.formatShift(-30), { text: '-30m behind', isZero: false });
  assert.deepStrictEqual(adapter.formatShift(90), { text: '+1h 30m ahead', isZero: false });
  assert.deepStrictEqual(adapter.formatShift(-90), { text: '-1h 30m behind', isZero: false });
  assert.deepStrictEqual(adapter.formatShift(45), { text: '+45m ahead', isZero: false });
});



test('TimeZoneAdapter: getKnownZones returns all zones', () => {
  const adapter = createTimeZoneAdapter(US_TIMEZONES);
  const zones = adapter.getKnownZones();

  assert.strictEqual(zones.length, 6);
  assert.deepStrictEqual(zones[0], { iana: 'America/New_York', name: 'Eastern Time' });
  assert.deepStrictEqual(zones[1], { iana: 'America/Chicago', name: 'Central Time' });
  assert.deepStrictEqual(zones[2], { iana: 'America/Denver', name: 'Mountain Time' });
  assert.deepStrictEqual(zones[3], { iana: 'America/Los_Angeles', name: 'Pacific Time' });
  assert.deepStrictEqual(zones[4], { iana: 'America/Anchorage', name: 'Alaska Time' });
  assert.deepStrictEqual(zones[5], { iana: 'Pacific/Honolulu', name: 'Hawaii Time' });
});

test('TimeZoneAdapter: unknown IANA zone falls back gracefully', () => {
  const adapter = createTimeZoneAdapter(US_TIMEZONES);
  const refDate = new Date('2026-01-15');

  // Unknown zone - should fall back to a reasonable default
  const offset = adapter.getOffsetMinutes('Unknown/Zone', refDate);
  const code = adapter.getCode('Unknown/Zone', refDate);

  assert.ok(typeof offset === 'number');
  assert.ok(typeof code === 'string' && code.length > 0);
});

test('TimeZoneAdapter: pure and deterministic', () => {
  const adapter = createTimeZoneAdapter(US_TIMEZONES);
  const refDate = new Date('2026-01-15');

  const first = adapter.getOffsetMinutes('America/New_York', refDate);
  const second = adapter.getOffsetMinutes('America/New_York', refDate);
  assert.strictEqual(first, second);
});