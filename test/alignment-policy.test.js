const test = require('node:test');
const assert = require('node:assert');
const { createTestSandbox } = require('./setup.js');

// Load module via shared setup
const sandbox = createTestSandbox();
const createDayBoundaryPolicy = sandbox.createDayBoundaryPolicy;
const createFixedThresholdPolicy = sandbox.createFixedThresholdPolicy;
const createNoAlignmentPolicy = sandbox.createNoAlignmentPolicy;

test('AlignmentPolicy: createDayBoundaryPolicy factory exists', () => {
  assert.strictEqual(typeof createDayBoundaryPolicy, 'function');
});

test('AlignmentPolicy: createFixedThresholdPolicy factory exists', () => {
  assert.strictEqual(typeof createFixedThresholdPolicy, 'function');
});

test('AlignmentPolicy: createNoAlignmentPolicy factory exists', () => {
  assert.strictEqual(typeof createNoAlignmentPolicy, 'function');
});

test('DayBoundaryPolicy: aligns when timeout day > checkin day and now before checkin clock', () => {
  const policy = createDayBoundaryPolicy();

  // Check-in 07:00 (420), timeout 21:46 (1306) SAME DAY (day 0)
  // Now 03:59 (239) = before checkin clock (420), but timeoutDay == checkinDay (0)
  // Should NOT align
  let aligned = policy.align(239, 420, 1306);
  assert.strictEqual(aligned, 239);

  // Now 04:01 (241) = before checkin clock (420), but timeoutDay == checkinDay (0)
  // Should NOT align
  aligned = policy.align(241, 420, 1306);
  assert.strictEqual(aligned, 241);

  // Check-in 22:00 (1320), timeout 12:46 NEXT DAY (12:46 + 1440 = 2686)
  // checkinDay = 0, timeoutDay = 1
  // Now 01:00 (60) < checkinClock (1320 % 1440 = 1320) -> should align (add 1440)
  aligned = policy.align(60, 1320, 2686);
  assert.strictEqual(aligned, 60 + 1440);

  // Now 23:00 (1380) > checkinClock (1320) -> should NOT align
  aligned = policy.align(1380, 1320, 2686);
  assert.strictEqual(aligned, 1380);
});

test('DayBoundaryPolicy: handles negative checkinInCurrentTzMinutes', () => {
  const policy = createDayBoundaryPolicy();

  // Check-in -100 (previous day), timeout 500 (same day as now?)
  // checkinDay = -1, timeoutDay = 0
  // Now 0 < checkinClock (1340) -> should align
  // checkinClock = ((-100 % 1440) + 1440) % 1440 = 1340
  let aligned = policy.align(0, -100, 500);
  assert.strictEqual(aligned, 1440);

  // Now 1400 > checkinClock (1340) -> should NOT align
  aligned = policy.align(1400, -100, 500);
  assert.strictEqual(aligned, 1400);
});

test('DayBoundaryPolicy: same day timeout never aligns', () => {
  const policy = createDayBoundaryPolicy();

  // Both checkin and timeout on day 0
  // now before checkin clock
  let aligned = policy.align(100, 420, 1000);
  assert.strictEqual(aligned, 100);

  // now after checkin clock
  aligned = policy.align(500, 420, 1000);
  assert.strictEqual(aligned, 500);
});

test('DayBoundaryPolicy: timeout day before checkin day never aligns', () => {
  const policy = createDayBoundaryPolicy();

  // checkinDay = 1, timeoutDay = 0 (shouldn't happen in practice, but handle gracefully)
  let aligned = policy.align(100, 1500, 500);
  assert.strictEqual(aligned, 100);
});

test('FixedThresholdPolicy: aligns when now < checkin - threshold', () => {
  const policy = createFixedThresholdPolicy(180); // 3 hours = 180 minutes

  // now = 239 (03:59), checkin = 420 (07:00), diff = 181 > 180 -> align
  let aligned = policy.align(239, 420, 1306);
  assert.strictEqual(aligned, 239 + 1440);

  // now = 241 (04:01), checkin = 420 (07:00), diff = 179 < 180 -> no align
  aligned = policy.align(241, 420, 1306);
  assert.strictEqual(aligned, 241);

  // now exactly at threshold boundary
  // checkin - now = 180 -> align (using < threshold, so 180 is not < 180)
  aligned = policy.align(240, 420, 1306); // diff = 180
  assert.strictEqual(aligned, 240);
});

test('FixedThresholdPolicy: custom threshold', () => {
  const policy = createFixedThresholdPolicy(60); // 1 hour

  // now = 360 (06:00), checkin = 420 (07:00), diff = 60 -> not < 60
  let aligned = policy.align(360, 420, 1306);
  assert.strictEqual(aligned, 360);

  // now = 359 (05:59), diff = 61 > 60 -> align
  aligned = policy.align(359, 420, 1306);
  assert.strictEqual(aligned, 359 + 1440);
});

test('FixedThresholdPolicy: ignores timeout day entirely', () => {
  const policy = createFixedThresholdPolicy(180);

  // Even if timeout is same day, it aligns based on threshold
  let aligned = policy.align(239, 420, 1000); // timeout same day
  assert.strictEqual(aligned, 239 + 1440);

  aligned = policy.align(241, 420, 1000);
  assert.strictEqual(aligned, 241);
});

test('NoAlignmentPolicy: never aligns', () => {
  const policy = createNoAlignmentPolicy();

  let aligned = policy.align(239, 420, 1306);
  assert.strictEqual(aligned, 239);

  aligned = policy.align(241, 420, 1306);
  assert.strictEqual(aligned, 241);

  aligned = policy.align(60, 1320, 2686);
  assert.strictEqual(aligned, 60);

  aligned = policy.align(0, -100, 500);
  assert.strictEqual(aligned, 0);
});

test('AlignmentPolicy: all policies are pure and deterministic', () => {
  const dayPolicy = createDayBoundaryPolicy();
  const fixedPolicy = createFixedThresholdPolicy(180);
  const noPolicy = createNoAlignmentPolicy();

  assert.strictEqual(
    dayPolicy.align(100, 420, 1306),
    dayPolicy.align(100, 420, 1306)
  );
  assert.strictEqual(
    fixedPolicy.align(100, 420, 1306),
    fixedPolicy.align(100, 420, 1306)
  );
  assert.strictEqual(
    noPolicy.align(100, 420, 1306),
    noPolicy.align(100, 420, 1306)
  );
});
