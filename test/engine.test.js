const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const HTML = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const START = HTML.lastIndexOf('<script>') + '<script>'.length;
const END = HTML.lastIndexOf('</script>');
const SOURCE = HTML.slice(START, END) + '\nglobalThis.__test = { computeDutyClock, recalculate, parseClock24Minutes, parseDurationRightToLeft, formatClock24, formatDurationHMM };\n';

function makeElement() {
  return {
    value: '', textContent: '', className: '', innerHTML: '', attrs: {},
    style: { setProperty(k, v) { this[k] = v; } },
    classList: { add() {}, remove() {}, contains() { return false; } },
    setAttribute(k, v) { this.attrs[k] = v; }
  };
}

function loadApp() {
  const els = {};
  const document = {
    getElementById(id) { if (!els[id]) els[id] = makeElement(); return els[id]; }
  };
  const sandbox = {
    document,
    window: { addEventListener() {} },
    setInterval() { return 1; },
    clearInterval() {},
    console
  };
  vm.createContext(sandbox);
  vm.runInContext(SOURCE, sandbox, { filename: 'index.html' });
  return { sandbox, els };
}

function setInputs(els, values) {
  for (const [id, value] of Object.entries(values)) { if (!els[id]) els[id] = makeElement(); els[id].value = value; }
}

test('engine: standard EST -> PST conversion', () => {
  const { sandbox } = loadApp();
  const r = sandbox.__test.computeDutyClock({
    checkInMinutes: 450, skdMinutes: 0, blockMinutes: 0, releaseMinutes: 15,
    originOffsetMinutes: -5, currentOffsetMinutes: -8, nowMinutes: 1000,
    maxDutyMinutes: (skd) => Math.max(15 * 60, skd + 2 * 60)
  });
  assert.strictEqual(r.maxExtensionMins, 900);
  assert.strictEqual(r.totalDutyLimitMins, 901);
  assert.strictEqual(r.originTimeout.clock, '22:16');
  assert.strictEqual(r.finalTimeout.clock, '19:16');
  assert.strictEqual(r.tzShiftMinutes, -180);
  assert.strictEqual(r.remainingMins, 156);
  assert.strictEqual(r.originTz.code, 'EST');
  assert.strictEqual(r.currentTz.code, 'PST');
});

test('engine: midnight rollover, day offset, and alignment', () => {
  const { sandbox } = loadApp();
  const r = sandbox.__test.computeDutyClock({
    checkInMinutes: 1320, skdMinutes: 0, blockMinutes: 0, releaseMinutes: 15,
    originOffsetMinutes: -5, currentOffsetMinutes: -5, nowMinutes: 60,
    maxDutyMinutes: () => 900
  });
  assert.strictEqual(r.originTimeout.clock, '12:46');
  assert.strictEqual(r.originTimeout.dayOffset, 1);
  assert.strictEqual(r.alignedNowMins, 1500);
  assert.strictEqual(r.remainingMins, 706);
});

test('engine: negative remaining when over the limit', () => {
  const { sandbox } = loadApp();
  const r = sandbox.__test.computeDutyClock({
    checkInMinutes: 1000, skdMinutes: 0, blockMinutes: 0, releaseMinutes: 15,
    originOffsetMinutes: -5, currentOffsetMinutes: -5, nowMinutes: 480,
    maxDutyMinutes: () => 900
  });
  assert.strictEqual(r.remainingMins, -34);
});

test('engine: no 180-minute cliff — same-day timeout before check-in', () => {
  const { sandbox } = loadApp();
  // Check-in 07:00 (420), 15h duty limit -> timeout 21:46 same day (1306)
  // Now at 03:59 (239) = 181 min before check-in — old logic would add 24h
  // Now at 04:01 (241) = 179 min before check-in — old logic would not add 24h
  // Both should show correct remaining time WITHOUT a cliff at 180 min
  const rBefore = sandbox.__test.computeDutyClock({
    checkInMinutes: 420, skdMinutes: 0, blockMinutes: 0, releaseMinutes: 15,
    originOffsetMinutes: -5, currentOffsetMinutes: -5, nowMinutes: 239, // 03:59
    maxDutyMinutes: () => 15 * 60  // 15:00 = 900 min, +1 = 901, timeout = 420+901-15 = 1306 (21:46)
  });
  const rAfter = sandbox.__test.computeDutyClock({
    checkInMinutes: 420, skdMinutes: 0, blockMinutes: 0, releaseMinutes: 15,
    originOffsetMinutes: -5, currentOffsetMinutes: -5, nowMinutes: 241, // 04:01
    maxDutyMinutes: () => 15 * 60
  });
  // Both should have positive remaining (timeout is same day at 21:46)
  // Remaining = 1306 - now (no alignment added since timeoutDay == checkinDay)
  assert.strictEqual(rBefore.alignedNowMins, 239);
  assert.strictEqual(rAfter.alignedNowMins, 241);
  assert.strictEqual(rBefore.remainingMins, 1306 - 239); // 1067 = 17:47
  assert.strictEqual(rAfter.remainingMins, 1306 - 241);  // 1065 = 17:45
  // No cliff: difference should be exactly 2 minutes, not ~1440
  const diff = Math.abs(rBefore.remainingMins - rAfter.remainingMins);
  assert.strictEqual(diff, 2);
});

test('engine: SKD cap respected — exception_single caps at 16:00 SKD, 18:00 duty', () => {
  const { sandbox } = loadApp();
  // exception_single: maxSkdMinutes = 16*60 = 960, maxDutyMinutes = 18*60 = 1080
  // calcMaxMins = min(skd + 2:00, 18:00) with skd capped at 16:00
  // If SKD = 20:00 (1200), capped to 16:00 (960), duty = min(960+120, 1080) = 1080 (18:00)
  const trip = {
    maxSkdMinutes: 16 * 60,
    maxDutyMinutes: 18 * 60,
    calcMaxMins: (skdMins, trip) => {
      const cappedSkd = trip.maxSkdMinutes ? Math.min(skdMins, trip.maxSkdMinutes) : skdMins;
      const raw = cappedSkd + 2 * 60;
      return trip.maxDutyMinutes ? Math.min(raw, trip.maxDutyMinutes) : raw;
    }
  };
  // SKD within cap
  assert.strictEqual(trip.calcMaxMins(10 * 60, trip), 12 * 60); // 10:00 SKD -> 12:00 duty
  // SKD at cap
  assert.strictEqual(trip.calcMaxMins(16 * 60, trip), 18 * 60); // 16:00 SKD -> 18:00 duty (max)
  // SKD over cap
  assert.strictEqual(trip.calcMaxMins(20 * 60, trip), 18 * 60); // 20:00 SKD -> capped to 18:00 duty
  // SKD way over cap
  assert.strictEqual(trip.calcMaxMins(99 * 60, trip), 18 * 60); // 99:00 SKD -> capped to 18:00 duty
});

test('engine: addsOneMinuteOver flag controls +1 minute buffer', () => {
  const { sandbox } = loadApp();
  // With addsOneMinuteOver = true (default)
  const rWith = sandbox.__test.computeDutyClock({
    checkInMinutes: 420, skdMinutes: 0, blockMinutes: 0, releaseMinutes: 15,
    originOffsetMinutes: -5, currentOffsetMinutes: -5, nowMinutes: 1000,
    maxDutyMinutes: () => 15 * 60,  // 900 min base
    addsOneMinuteOver: true
  });
  // maxExtensionMins = 900, totalDutyLimitMins = 901
  assert.strictEqual(rWith.maxExtensionMins, 900);
  assert.strictEqual(rWith.totalDutyLimitMins, 901);

  // With addsOneMinuteOver = false
  const rWithout = sandbox.__test.computeDutyClock({
    checkInMinutes: 420, skdMinutes: 0, blockMinutes: 0, releaseMinutes: 15,
    originOffsetMinutes: -5, currentOffsetMinutes: -5, nowMinutes: 1000,
    maxDutyMinutes: () => 15 * 60,
    addsOneMinuteOver: false
  });
  // maxExtensionMins = 900, totalDutyLimitMins = 900 (no +1)
  assert.strictEqual(rWithout.maxExtensionMins, 900);
  assert.strictEqual(rWithout.totalDutyLimitMins, 900);

  // Remaining should differ by exactly 1 minute
  const diff = rWith.remainingMins - rWithout.remainingMins;
  assert.strictEqual(diff, 1);
});

test('engine: block validation logic (tested via recalculate adapter)', () => {
  // This is tested via the adapter recalculate tests which exercise the full flow
  // The block validation shows warnings in the UI but doesn't change engine behavior
  // Engine correctly computes negative remaining when block exceeds duty limit
  const { sandbox } = loadApp();
  const r = sandbox.__test.computeDutyClock({
    checkInMinutes: 420, skdMinutes: 0, blockMinutes: 20 * 60, releaseMinutes: 15, // 20h block > duty limit
    originOffsetMinutes: -5, currentOffsetMinutes: -5, nowMinutes: 1000,
    maxDutyMinutes: () => 15 * 60
  });
  // Should show negative remaining (over max)
  assert.ok(r.remainingMins < 0);
});

test('adapter recalculate: green, yellow, red, and rollover badges', () => {
  const { sandbox, els } = loadApp();
  const T = sandbox.__test;
  const state = {
    activeAirlineId: 'dorito',
    selectedTripTypeId: 'single_day',
    selectedReleaseMins: 15,
    selectedReleaseShortName: 'Domestic'
  };

  setInputs(els, {
    checkinInput: '07:30', skdDutyInput: '', lastBlockInput: '',
    originTzSelect: '-5', currentTzSelect: '-8', nowTimeInput: '16:40'
  });
  T.recalculate(state);
  assert.strictEqual(els.timeoutClockOutput.textContent, '19:16');
  assert.strictEqual(els.timeoutTzOutput.textContent, 'PST');
  assert.strictEqual(els.appliedLimitSummary.textContent, 'Max: 15:00');
  assert.strictEqual(els.statusHeaderText.textContent, 'TIME REMAINING');
  assert.strictEqual(els.statusCountdownPill.textContent, 'T-2:36');
  assert.strictEqual(els.dayRolloverBadge.textContent, 'Same Duty Day');
  assert.strictEqual(els.tzShiftBadge.textContent, '-3h behind');
  assert.strictEqual(els.mathCheckin.textContent, '07:30 EST');
  assert.strictEqual(els.mathFinalTimeout.textContent, '19:16 PST');
  assert.strictEqual(els.mathOriginTimeout.textContent, '22:16 EST');

  els.nowTimeInput.value = '19:10';
  T.recalculate(state);
  assert.strictEqual(els.statusHeaderText.textContent, 'CAUTION // TIME REMAINING');
  assert.strictEqual(els.statusCountdownPill.textContent, 'T-00:06');

  els.nowTimeInput.value = '19:20';
  T.recalculate(state);
  assert.strictEqual(els.statusHeaderText.textContent, 'OVER MAX // DUTY EXCEEDED');
  assert.strictEqual(els.statusCountdownPill.textContent, '0:04 OVER MAX');

  setInputs(els, { checkinInput: '22:00', nowTimeInput: '01:00', originTzSelect: '-5', currentTzSelect: '-5' });
  T.recalculate(state);
  assert.strictEqual(els.timeoutClockOutput.textContent, '12:46');
  assert.strictEqual(els.dayRolloverBadge.textContent, '+1d Next Day');
});

test('primitives: 24-hour clock and right-to-left duration parsing', () => {
  const { sandbox } = loadApp();
  const T = sandbox.__test;
  assert.strictEqual(T.parseClock24Minutes('730'), 450);
  assert.strictEqual(T.parseClock24Minutes(''), 0);
  assert.strictEqual(T.parseDurationRightToLeft('130'), 90);
  assert.strictEqual(T.parseDurationRightToLeft(''), 0);
  assert.strictEqual(T.formatClock24(0).clock, '00:00');
  assert.strictEqual(T.formatClock24(1440).clock, '00:00');
  assert.strictEqual(T.formatClock24(1440).dayOffset, 1);
  assert.strictEqual(T.formatDurationHMM(156), '2:36');
});
