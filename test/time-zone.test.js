const test = require('node:test');
const assert = require('node:assert');
const { createTestSandbox } = require('./setup.js');

// Load module via shared setup
const sandbox = createTestSandbox();
const createTimeZoneAdapter = sandbox.createTimeZoneAdapter;

// US_TIMEZONES from the app
const US_TIMEZONES = [
  { code: 'ET', name: 'Eastern Time', iana: 'America/New_York' },
  { code: 'CT', name: 'Central Time', iana: 'America/Chicago' },
  { code: 'MT', name: 'Mountain Time', iana: 'America/Denver' },
  { code: 'PT', name: 'Pacific Time', iana: 'America/Los_Angeles' },
  { code: 'AKT', name: 'Alaska Time', iana: 'America/Anchorage' },
  { code: 'HT', name: 'Hawaii Time', iana: 'Pacific/Honolulu' },
];

test('TimeZoneModule: createTimeZoneAdapter factory exists', () => {
  assert.strictEqual(typeof createTimeZoneAdapter, 'function');
});

test('TimeZoneAdapter: getOffsetMinutes returns offset in minutes for IANA zone', () => {
  const adapter = createTimeZoneAdapter(US_TIMEZONES);
  const refDate = new Date('2026-01-15'); // Winter (standard time)

  // In January, EST = UTC-5, CST = UTC-6, MST = UTC-7, PST = UTC-8, AKST = UTC-9, HST = UTC-10
  assert.strictEqual(
    adapter.getOffsetMinutes('America/New_York', refDate),
    -5 * 60
  );
  assert.strictEqual(
    adapter.getOffsetMinutes('America/Chicago', refDate),
    -6 * 60
  );
  assert.strictEqual(
    adapter.getOffsetMinutes('America/Denver', refDate),
    -7 * 60
  );
  assert.strictEqual(
    adapter.getOffsetMinutes('America/Los_Angeles', refDate),
    -8 * 60
  );
  assert.strictEqual(
    adapter.getOffsetMinutes('America/Anchorage', refDate),
    -9 * 60
  );
  assert.strictEqual(
    adapter.getOffsetMinutes('Pacific/Honolulu', refDate),
    -10 * 60
  );
});

test('TimeZoneAdapter: getOffsetMinutes handles DST (summer)', () => {
  const adapter = createTimeZoneAdapter(US_TIMEZONES);
  const refDate = new Date('2026-07-15'); // Summer (DST)

  // In July, EDT = UTC-4, CDT = UTC-5, MDT = UTC-6, PDT = UTC-7, AKDT = UTC-8, HST = UTC-10 (no DST)
  assert.strictEqual(
    adapter.getOffsetMinutes('America/New_York', refDate),
    -4 * 60
  );
  assert.strictEqual(
    adapter.getOffsetMinutes('America/Chicago', refDate),
    -5 * 60
  );
  assert.strictEqual(
    adapter.getOffsetMinutes('America/Denver', refDate),
    -6 * 60
  );
  assert.strictEqual(
    adapter.getOffsetMinutes('America/Los_Angeles', refDate),
    -7 * 60
  );
  assert.strictEqual(
    adapter.getOffsetMinutes('America/Anchorage', refDate),
    -8 * 60
  );
  assert.strictEqual(
    adapter.getOffsetMinutes('Pacific/Honolulu', refDate),
    -10 * 60
  );
});

test('TimeZoneAdapter: getOffsetMinutes handles half-hour and 45-minute zones', () => {
  const adapter = createTimeZoneAdapter(US_TIMEZONES);
  const refDate = new Date('2026-01-15');

  assert.strictEqual(adapter.getOffsetMinutes('Asia/Kolkata', refDate), 330);
  assert.strictEqual(adapter.getOffsetMinutes('Asia/Kathmandu', refDate), 345);
  assert.strictEqual(
    adapter.getOffsetMinutes('Australia/Adelaide', refDate),
    630
  );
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
  const r0 = adapter.formatShift(0);
  assert.strictEqual(r0.text, 'Same TZ (0h)');
  assert.strictEqual(r0.isZero, true);
  const r180 = adapter.formatShift(180);
  assert.strictEqual(r180.text, '+3h ahead');
  assert.strictEqual(r180.isZero, false);
  const rm180 = adapter.formatShift(-180);
  assert.strictEqual(rm180.text, '-3h behind');
  assert.strictEqual(rm180.isZero, false);
  const r360 = adapter.formatShift(360);
  assert.strictEqual(r360.text, '+6h ahead');
  assert.strictEqual(r360.isZero, false);
  const rm360 = adapter.formatShift(-360);
  assert.strictEqual(rm360.text, '-6h behind');
  assert.strictEqual(rm360.isZero, false);
});

test('TimeZoneAdapter: formatShift handles fractional minutes (issue #7)', () => {
  const adapter = createTimeZoneAdapter(US_TIMEZONES);
  // Only show whole hours if exact, otherwise show hours and minutes
  const r30 = adapter.formatShift(30);
  assert.strictEqual(r30.text, '+30m ahead');
  assert.strictEqual(r30.isZero, false);
  const rm30 = adapter.formatShift(-30);
  assert.strictEqual(rm30.text, '-30m behind');
  assert.strictEqual(rm30.isZero, false);
  const r90 = adapter.formatShift(90);
  assert.strictEqual(r90.text, '+1h 30m ahead');
  assert.strictEqual(r90.isZero, false);
  const rm90 = adapter.formatShift(-90);
  assert.strictEqual(rm90.text, '-1h 30m behind');
  assert.strictEqual(rm90.isZero, false);
  const r45 = adapter.formatShift(45);
  assert.strictEqual(r45.text, '+45m ahead');
  assert.strictEqual(r45.isZero, false);
});

test('TimeZoneAdapter: getKnownZones returns all zones', () => {
  const adapter = createTimeZoneAdapter(US_TIMEZONES);
  const zones = adapter.getKnownZones();

  assert.strictEqual(zones.length, 6);
  assert.strictEqual(zones[0].iana, 'America/New_York');
  assert.strictEqual(zones[0].name, 'Eastern Time');
  assert.strictEqual(zones[1].iana, 'America/Chicago');
  assert.strictEqual(zones[1].name, 'Central Time');
  assert.strictEqual(zones[2].iana, 'America/Denver');
  assert.strictEqual(zones[2].name, 'Mountain Time');
  assert.strictEqual(zones[3].iana, 'America/Los_Angeles');
  assert.strictEqual(zones[3].name, 'Pacific Time');
  assert.strictEqual(zones[4].iana, 'America/Anchorage');
  assert.strictEqual(zones[4].name, 'Alaska Time');
  assert.strictEqual(zones[5].iana, 'Pacific/Honolulu');
  assert.strictEqual(zones[5].name, 'Hawaii Time');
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
