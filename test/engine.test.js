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
