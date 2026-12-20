const test = require('node:test');
const assert = require('node:assert');
const { createTestSandbox } = require('./setup.js');

// Load module via shared setup
const sandbox = createTestSandbox();
const computeDutyClock = sandbox.computeDutyClock;
const createTripTypeAdapter = sandbox.createTripTypeAdapter;
const createTimeZoneAdapter = sandbox.createTimeZoneAdapter;
const createDayBoundaryPolicy = sandbox.createDayBoundaryPolicy;
const createFixedThresholdPolicy = sandbox.createFixedThresholdPolicy;
const createNoAlignmentPolicy = sandbox.createNoAlignmentPolicy;

// Test data
const DORITO_TRIP_TYPES = {
  single_day: {
    id: 'single_day',
    label: 'DOM/INTL Single Day Rotation',
    shortBadge: 'Max 15:00 or SKD+2:00',
    needsSkd: true,
    skdOnly: false,
    skdThresholdLabel: '13:00',
    footnote: '',
    maxSkdMinutes: 16 * 60,
    maxDutyMinutes: 17 * 60,
    addsOneMinuteOver: true,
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
    addsOneMinuteOver: true,
  },
  exception_single: {
    id: 'exception_single',
    label: 'INTL Single Day Rotation > 14h (Exception Markets)*',
    shortBadge: 'Max SKD+2:00',
    needsSkd: true,
    skdOnly: true,
    skdThresholdLabel: '16:00',
    footnote: '*Exception Markets...',
    maxSkdMinutes: 16 * 60,
    maxDutyMinutes: 18 * 60,
    addsOneMinuteOver: true,
  },
  transoceanic: {
    id: 'transoceanic',
    label: 'Transoceanic',
    shortBadge: 'Max 16:00 or SKD+3:00',
    needsSkd: true,
    skdOnly: false,
    skdThresholdLabel: '13:00',
    footnote: '',
    maxSkdMinutes: 18 * 60,
    maxDutyMinutes: 19 * 60,
    addsOneMinuteOver: true,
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
    addsOneMinuteOver: true,
  },
};

const US_TIMEZONES = [
  { code: 'ET', name: 'Eastern Time', iana: 'America/New_York' },
  { code: 'CT', name: 'Central Time', iana: 'America/Chicago' },
  { code: 'MT', name: 'Mountain Time', iana: 'America/Denver' },
  { code: 'PT', name: 'Pacific Time', iana: 'America/Los_Angeles' },
  { code: 'AKT', name: 'Alaska Time', iana: 'America/Anchorage' },
  { code: 'HT', name: 'Hawaii Time', iana: 'Pacific/Honolulu' },
];

function makeEngineInput(overrides = {}) {
  const tripType = createTripTypeAdapter(DORITO_TRIP_TYPES.single_day);
  const timeZone = createTimeZoneAdapter(US_TIMEZONES);
  const alignmentPolicy = createDayBoundaryPolicy();
  const refDate = new Date('2026-01-15'); // Winter standard time

  return {
    checkInMinutes: 450, // 07:30
    skdMinutes: 10 * 60, // 10:00
    blockMinutes: 3 * 60, // 3:00
    releaseMinutes: 15,
    originOffsetMinutes: timeZone.getOffsetMinutes('America/New_York', refDate), // -300
    currentOffsetMinutes: timeZone.getOffsetMinutes(
      'America/Los_Angeles',
      refDate
    ), // -480
    originIana: 'America/New_York',
    currentIana: 'America/Los_Angeles',
    nowMinutes: 1000, // 16:40
    tripType,
    timeZone,
    alignmentPolicy,
    refDate,
    ...overrides,
  };
}

test('EngineModule: computeDutyClock function exists', () => {
  assert.strictEqual(typeof computeDutyClock, 'function');
});

test('Engine: standard EST -> PST conversion with adapters', () => {
  const input = makeEngineInput();
  const result = computeDutyClock(input);

  // single_day: max(15:00, 10:00+2:00) = 15:00 = 900, +1 = 901
  assert.strictEqual(result.maxExtensionMins, 900);
  assert.strictEqual(result.totalDutyLimitMins, 901);
  // originTimeout = 07:30 + 15:01 - 3:00 - 0:15 = 19:16
  assert.strictEqual(result.originTimeout.clock, '19:16');
  // finalTimeout = 19:16 - 3h = 16:16
  assert.strictEqual(result.finalTimeout.clock, '16:16');
  // tzShiftMinutes = (currentOffsetMinutes - originOffsetMinutes)
  // = (-480 - (-300)) = -180 minutes
  assert.strictEqual(result.tzShiftMinutes, -180);
  assert.strictEqual(result.originTzCode, 'EST');
  assert.strictEqual(result.currentTzCode, 'PST');
});

test('Engine: standard EST -> PST conversion with adapters (block=0)', () => {
  const input = makeEngineInput({ blockMinutes: 0 });
  const result = computeDutyClock(input);

  assert.strictEqual(result.maxExtensionMins, 900);
  assert.strictEqual(result.totalDutyLimitMins, 901);
  assert.strictEqual(result.originTimeout.clock, '22:16');
  assert.strictEqual(result.finalTimeout.clock, '19:16');
  assert.strictEqual(result.tzShiftMinutes, -180);
  assert.strictEqual(result.originTzCode, 'EST');
  assert.strictEqual(result.currentTzCode, 'PST');
  // remaining = 1336 - 180 - 1000 = 156
  assert.strictEqual(result.remainingMins, 156);
});

test('Engine: midnight rollover, day offset, and alignment (DayBoundaryPolicy)', () => {
  const input = makeEngineInput({
    checkInMinutes: 1320, // 22:00
    skdMinutes: 0,
    blockMinutes: 0,
    releaseMinutes: 15,
    originOffsetMinutes: -300,
    currentOffsetMinutes: -300,
    originIana: 'America/New_York',
    currentIana: 'America/New_York',
    nowMinutes: 60, // 01:00
    refDate: new Date('2026-01-15'),
  });
  const result = computeDutyClock(input);

  // maxExtensionMins = 900 (15:00), totalDutyLimitMins = 901
  // originTimeoutTotal = 1320 + 901 - 15 = 2206
  // 2206 / 1440 = 1 day, 2206 % 1440 = 766 = 12:46
  assert.strictEqual(result.originTimeout.clock, '12:46');
  assert.strictEqual(result.originTimeout.dayOffset, 1);
  // tzShift = 0
  // finalTimeout = 2206
  // checkinInCurrentTz = 1320
  // checkinDay = 0, timeoutDay = 1
  // checkinClock = 1320
  // now = 60 < 1320 AND timeoutDay > checkinDay -> align
  // alignedNowMins = 60 + 1440 = 1500
  assert.strictEqual(result.alignedNowMins, 1500);
  // remaining = 2206 - 1500 = 706
  assert.strictEqual(result.remainingMins, 706);
});

test('Engine: no 180-minute cliff — same-day timeout before check-in (issue #5)', () => {
  const input = makeEngineInput({
    checkInMinutes: 420, // 07:00
    skdMinutes: 0,
    blockMinutes: 0,
    releaseMinutes: 15,
    originOffsetMinutes: -300,
    currentOffsetMinutes: -300,
    originIana: 'America/New_York',
    currentIana: 'America/New_York',
    refDate: new Date('2026-01-15'),
  });

  // timeout = 420 + 901 - 15 = 1306 (21:46) SAME DAY
  // now = 239 (03:59) = 181 min before check-in
  const rBefore = computeDutyClock({ ...input, nowMinutes: 239 });
  // now = 241 (04:01) = 179 min before check-in
  const rAfter = computeDutyClock({ ...input, nowMinutes: 241 });

  // Both should have NO alignment (timeoutDay == checkinDay == 0)
  assert.strictEqual(rBefore.alignedNowMins, 239);
  assert.strictEqual(rAfter.alignedNowMins, 241);

  // Remaining = 1306 - now
  assert.strictEqual(rBefore.remainingMins, 1306 - 239); // 1067
  assert.strictEqual(rAfter.remainingMins, 1306 - 241); // 1065

  // No cliff: difference should be exactly 2 minutes, not ~1440
  const diff = Math.abs(rBefore.remainingMins - rAfter.remainingMins);
  assert.strictEqual(diff, 2);
});

test('Engine: addsOneMinuteOver flag controls +1 minute buffer (issue #8)', () => {
  const baseInput = makeEngineInput({
    checkInMinutes: 420,
    skdMinutes: 0,
    blockMinutes: 0,
    releaseMinutes: 15,
    originOffsetMinutes: -300,
    currentOffsetMinutes: -300,
    nowMinutes: 1000,
    originIana: 'America/New_York',
    currentIana: 'America/New_York',
    refDate: new Date('2026-01-15'),
  });

  // With addsOneMinuteOver = true (default)
  const tripTypeWith = createTripTypeAdapter({
    ...DORITO_TRIP_TYPES.single_day,
    addsOneMinuteOver: true,
  });
  const rWith = computeDutyClock({ ...baseInput, tripType: tripTypeWith });
  assert.strictEqual(rWith.maxExtensionMins, 900);
  assert.strictEqual(rWith.totalDutyLimitMins, 901);

  // With addsOneMinuteOver = false
  const tripTypeWithout = createTripTypeAdapter({
    ...DORITO_TRIP_TYPES.single_day,
    addsOneMinuteOver: false,
  });
  const rWithout = computeDutyClock({
    ...baseInput,
    tripType: tripTypeWithout,
  });
  assert.strictEqual(rWithout.maxExtensionMins, 900);
  assert.strictEqual(rWithout.totalDutyLimitMins, 900);

  // Remaining should differ by exactly 1 minute
  const diff = rWith.remainingMins - rWithout.remainingMins;
  assert.strictEqual(diff, 1);
});

test('Engine: SKD cap respected via tripType adapter (issue #6)', () => {
  const input = makeEngineInput({
    skdMinutes: 20 * 60, // 20:00 - over cap of 16:00
    blockMinutes: 0,
    releaseMinutes: 15,
  });
  const result = computeDutyClock(input);

  // SKD capped at 16:00 -> max duty = min(16:00+2:00, 17:00) = 17:00 = 1020
  // +1 = 1021
  assert.strictEqual(result.maxExtensionMins, 1020);
  assert.strictEqual(result.totalDutyLimitMins, 1021);
});

test('Engine: multi_day trip type (no SKD)', () => {
  const tripType = createTripTypeAdapter(DORITO_TRIP_TYPES.multi_day);
  const timeZone = createTimeZoneAdapter(US_TIMEZONES);
  const alignmentPolicy = createDayBoundaryPolicy();
  const refDate = new Date('2026-01-15');

  const input = {
    checkInMinutes: 420,
    skdMinutes: 0,
    blockMinutes: 0,
    releaseMinutes: 15,
    originOffsetMinutes: timeZone.getOffsetMinutes('America/New_York', refDate),
    currentOffsetMinutes: timeZone.getOffsetMinutes(
      'America/Los_Angeles',
      refDate
    ),
    originIana: 'America/New_York',
    currentIana: 'America/Los_Angeles',
    nowMinutes: 1000,
    tripType,
    timeZone,
    alignmentPolicy,
    refDate,
  };
  const result = computeDutyClock(input);

  // multi_day: maxDutyMinutes = 15:00 = 900, +1 = 901
  assert.strictEqual(result.maxExtensionMins, 900);
  assert.strictEqual(result.totalDutyLimitMins, 901);
});

test('Engine: exception_single trip type (SKD only)', () => {
  const tripType = createTripTypeAdapter(DORITO_TRIP_TYPES.exception_single);
  const timeZone = createTimeZoneAdapter(US_TIMEZONES);
  const alignmentPolicy = createDayBoundaryPolicy();
  const refDate = new Date('2026-01-15');

  const input = {
    checkInMinutes: 420,
    skdMinutes: 10 * 60,
    blockMinutes: 0,
    releaseMinutes: 15,
    originOffsetMinutes: timeZone.getOffsetMinutes('America/New_York', refDate),
    currentOffsetMinutes: timeZone.getOffsetMinutes(
      'America/Los_Angeles',
      refDate
    ),
    originIana: 'America/New_York',
    currentIana: 'America/Los_Angeles',
    nowMinutes: 1000,
    tripType,
    timeZone,
    alignmentPolicy,
    refDate,
  };
  const result = computeDutyClock(input);

  // exception_single: SKD 10:00 + 2:00 = 12:00 = 720, capped at 18:00 = 1080
  // +1 = 721
  assert.strictEqual(result.maxExtensionMins, 720);
  assert.strictEqual(result.totalDutyLimitMins, 721);
});

test('Engine: transoceanic trip type', () => {
  const tripType = createTripTypeAdapter(DORITO_TRIP_TYPES.transoceanic);
  const timeZone = createTimeZoneAdapter(US_TIMEZONES);
  const alignmentPolicy = createDayBoundaryPolicy();
  const refDate = new Date('2026-01-15');

  const input = {
    checkInMinutes: 420,
    skdMinutes: 14 * 60,
    blockMinutes: 0,
    releaseMinutes: 15,
    originOffsetMinutes: timeZone.getOffsetMinutes('America/New_York', refDate),
    currentOffsetMinutes: timeZone.getOffsetMinutes(
      'America/Los_Angeles',
      refDate
    ),
    originIana: 'America/New_York',
    currentIana: 'America/Los_Angeles',
    nowMinutes: 1000,
    tripType,
    timeZone,
    alignmentPolicy,
    refDate,
  };
  const result = computeDutyClock(input);

  // transoceanic: max(16:00, 14:00+3:00) = max(960, 1020) = 1020, capped at 19:00 = 1140
  // +1 = 1021
  assert.strictEqual(result.maxExtensionMins, 1020);
  assert.strictEqual(result.totalDutyLimitMins, 1021);
});

test('Engine: transoceanic_ulr trip type', () => {
  const tripType = createTripTypeAdapter(DORITO_TRIP_TYPES.transoceanic_ulr);
  const timeZone = createTimeZoneAdapter(US_TIMEZONES);
  const alignmentPolicy = createDayBoundaryPolicy();
  const refDate = new Date('2026-01-15');

  const input = {
    checkInMinutes: 420,
    skdMinutes: 10 * 60,
    blockMinutes: 0,
    releaseMinutes: 15,
    originOffsetMinutes: timeZone.getOffsetMinutes('America/New_York', refDate),
    currentOffsetMinutes: timeZone.getOffsetMinutes(
      'America/Los_Angeles',
      refDate
    ),
    originIana: 'America/New_York',
    currentIana: 'America/Los_Angeles',
    nowMinutes: 1000,
    tripType,
    timeZone,
    alignmentPolicy,
    refDate,
  };
  const result = computeDutyClock(input);

  // transoceanic_ulr: 10:00 + 3:00 = 13:00 = 780, capped at 19:00 = 1140
  // +1 = 781
  assert.strictEqual(result.maxExtensionMins, 780);
  assert.strictEqual(result.totalDutyLimitMins, 781);
});

test('Engine: DST handling (summer offsets)', () => {
  const tripType = createTripTypeAdapter(DORITO_TRIP_TYPES.single_day);
  const timeZone = createTimeZoneAdapter(US_TIMEZONES);
  const alignmentPolicy = createDayBoundaryPolicy();
  const refDate = new Date('2026-07-15'); // Summer DST

  const input = {
    checkInMinutes: 450,
    skdMinutes: 0,
    blockMinutes: 0,
    releaseMinutes: 15,
    originOffsetMinutes: timeZone.getOffsetMinutes('America/New_York', refDate), // -240 (EDT)
    currentOffsetMinutes: timeZone.getOffsetMinutes(
      'America/Los_Angeles',
      refDate
    ), // -420 (PDT)
    originIana: 'America/New_York',
    currentIana: 'America/Los_Angeles',
    nowMinutes: 1000,
    tripType,
    timeZone,
    alignmentPolicy,
    refDate,
  };
  const result = computeDutyClock(input);

  // tzShift = (-420 - (-240)) = -180 minutes (still 3h difference)
  assert.strictEqual(result.tzShiftMinutes, -180);
  // Codes should be EDT/PDT
  assert.strictEqual(result.originTzCode, 'EDT');
  assert.strictEqual(result.currentTzCode, 'PDT');
});

test('Engine: FixedThresholdPolicy (old behavior) for comparison', () => {
  const tripType = createTripTypeAdapter(DORITO_TRIP_TYPES.single_day);
  const timeZone = createTimeZoneAdapter(US_TIMEZONES);
  const alignmentPolicy = createFixedThresholdPolicy(180);
  const refDate = new Date('2026-01-15');

  const input = {
    checkInMinutes: 420,
    skdMinutes: 0,
    blockMinutes: 0,
    releaseMinutes: 15,
    originOffsetMinutes: -300,
    currentOffsetMinutes: -300,
    originIana: 'America/New_York',
    currentIana: 'America/New_York',
    nowMinutes: 239, // 03:59
    tripType,
    timeZone,
    alignmentPolicy,
    refDate,
  };
  const result = computeDutyClock(input);

  // Old behavior: 239 < 420 - 180 = 240 -> aligns (adds 1440)
  assert.strictEqual(result.alignedNowMins, 239 + 1440);
});

test('Engine: NoAlignmentPolicy for testing', () => {
  const tripType = createTripTypeAdapter(DORITO_TRIP_TYPES.single_day);
  const timeZone = createTimeZoneAdapter(US_TIMEZONES);
  const alignmentPolicy = createNoAlignmentPolicy();
  const refDate = new Date('2026-01-15');

  const input = {
    checkInMinutes: 1320,
    skdMinutes: 0,
    blockMinutes: 0,
    releaseMinutes: 15,
    originOffsetMinutes: -300,
    currentOffsetMinutes: -300,
    originIana: 'America/New_York',
    currentIana: 'America/New_York',
    nowMinutes: 60,
    tripType,
    timeZone,
    alignmentPolicy,
    refDate,
  };
  const result = computeDutyClock(input);

  // Never aligns
  assert.strictEqual(result.alignedNowMins, 60);
});

test('Engine: pure and deterministic', () => {
  const input = makeEngineInput();
  const first = computeDutyClock(input);
  const second = computeDutyClock(input);
  assert.deepStrictEqual(first, second);
});
