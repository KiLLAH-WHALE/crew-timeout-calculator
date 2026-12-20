const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const HTML = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const START = HTML.lastIndexOf('<script>') + '<script>'.length;
const END = HTML.lastIndexOf('</script>');
const SOURCE = HTML.slice(START, END);

class FakeInput {
  constructor(value = '') {
    this.value = value;
    this.selectionStart = value.length;
    this.selectionEnd = value.length;
    this._listeners = new Map();
  }

  addEventListener(type, handler) {
    if (!this._listeners.has(type)) {
      this._listeners.set(type, []);
    }
    this._listeners.get(type).push(handler);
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
}

function loadApp() {
  const sandbox = {
    document: { getElementById: () => null, createElement: () => ({}) },
    window: { addEventListener() {} },
    setInterval() {
      return 1;
    },
    clearInterval() {},
    console,
  };
  vm.createContext(sandbox);
  vm.runInContext(SOURCE, sandbox);
  return sandbox;
}

const state = (value, start = value.length, end = start) => ({
  value,
  selectionStart: start,
  selectionEnd: end,
});

test('entry reducer: right-to-left digit entry keeps the caret at the end', () => {
  const { Entry } = loadApp();

  const cases = [
    [state(''), '5', '00:05'],
    [state('00:00'), '5', '00:05'],
    [state('00:05'), '1', '00:51'],
    [state('00:51'), '4', '05:14'],
    [state('05:14'), '5', '51:45'],
    [state('07:30'), '9', '73:09'],
    [state('07:30', 0, 2), '3', '03:30'],
    [state('07:30', 2, 5), '9', '00:79'],
    [state('07:30', 3, 5), '9', '00:79'],
  ];

  for (const [input, key, expected] of cases) {
    const next = Entry.reduceEntry(input, { type: 'digit', key });
    assert.strictEqual(next.value, expected);
    assert.strictEqual(next.selectionStart, expected.length);
    assert.strictEqual(next.selectionEnd, expected.length);
  }
});

test('entry reducer: digit entry sequences and leading-zero handling', () => {
  const { Entry } = loadApp();
  const sequence = ['5', '1', '4', '1', '5'];
  const expected = ['00:05', '00:51', '05:14', '51:41', '14:15'];
  let current = state('');

  sequence.forEach((key, index) => {
    current = Entry.reduceEntry(current, { type: 'digit', key });
    assert.strictEqual(current.value, expected[index]);
    assert.strictEqual(current.selectionStart, expected[index].length);
  });

  const zeros = [
    [state(''), '0', '00:00'],
    [state('00:00'), '0', '00:00'],
    [state('00:00'), '5', '00:05'],
  ];
  for (const [input, key, expectedValue] of zeros) {
    assert.strictEqual(
      Entry.reduceEntry(input, { type: 'digit', key }).value,
      expectedValue
    );
  }
});

test('entry reducer: backspace deletes the digit before the caret with the original caret mapping', () => {
  const { Entry } = loadApp();

  const cases = [
    [state('07:30', 5), '00:73', 5],
    [state('07:30', 3), '00:30', 1],
    [state('15:14', 5), '01:51', 5],
    [state('00:05', 5), '', 0],
    [state('07:30', 0), '07:30', 0],
  ];

  for (const [input, expectedValue, expectedCaret] of cases) {
    const next = Entry.reduceEntry(input, { type: 'backspace' });
    assert.strictEqual(next.value, expectedValue);
    assert.strictEqual(next.selectionStart, expectedCaret);
    assert.strictEqual(next.selectionEnd, expectedCaret);
  }
});

test('entry reducer: backspace selection and select-all', () => {
  const { Entry } = loadApp();

  const selection = Entry.reduceEntry(state('07:30', 2, 5), {
    type: 'backspace',
  });
  assert.strictEqual(selection.value, '00:07');
  assert.strictEqual(selection.selectionStart, 5);
  assert.strictEqual(selection.selectionEnd, 5);

  const selectAll = Entry.reduceEntry(state('07:30', 0, 5), {
    type: 'backspace',
  });
  assert.strictEqual(selectAll.value, '');
  assert.strictEqual(selectAll.selectionStart, 0);
  assert.strictEqual(selectAll.selectionEnd, 0);
});

test('entry reducer: normalize action formats pasted/normalized digit input', () => {
  const { Entry } = loadApp();

  const cases = [
    [state('130', 3), '01:30', 5],
    [state('0000', 4), '00:00', 5],
    [state('07:30', 5), '07:30', 5],
    [state('abc', 3), '', 0],
  ];

  for (const [input, expectedValue, expectedCaret] of cases) {
    const next = Entry.reduceEntry(input, { type: 'normalize' });
    assert.strictEqual(next.value, expectedValue);
    assert.strictEqual(next.selectionStart, expectedCaret);
    assert.strictEqual(next.selectionEnd, expectedCaret);
  }
});

test('entry blur normalizer: clock and duration policies', () => {
  const { Entry } = loadApp();

  const clockCases = [
    [
      '730',
      { kind: 'clock', defaultFormatted: '00:00', allowEmpty: false },
      '07:30',
    ],
    [
      '07:30',
      { kind: 'clock', defaultFormatted: '00:00', allowEmpty: false },
      '07:30',
    ],
    [
      '25:99',
      { kind: 'clock', defaultFormatted: '00:00', allowEmpty: false },
      '23:59',
    ],
    [
      '',
      { kind: 'clock', defaultFormatted: '07:30', allowEmpty: false },
      '07:30',
    ],
    ['', { kind: 'clock', defaultFormatted: '07:30', allowEmpty: true }, ''],
    [
      '730',
      { kind: 'clock', defaultFormatted: '07:30', allowEmpty: true },
      '07:30',
    ],
  ];

  for (const [value, policy, expected] of clockCases) {
    assert.strictEqual(Entry.normalizeBlurValue(value, policy), expected);
  }

  const durationCases = [
    ['130', '01:30'],
    ['45', '00:45'],
    ['0', '00:00'],
    ['', ''],
    ['   ', ''],
  ];

  for (const [value, expected] of durationCases) {
    assert.strictEqual(
      Entry.normalizeBlurValue(value, { kind: 'duration' }),
      expected
    );
  }
});

test('entry adapter: digit/backspace/input write reduced values, carets, and side effects', () => {
  const sandbox = loadApp();
  let recalcs = 0;
  let edits = 0;
  sandbox.recalculate = () => {
    recalcs++;
  };

  const input = new FakeInput('');
  sandbox.attach24hClockBehavior(input, {
    defaultFormatted: '00:00',
    allowEmpty: true,
    onManualEdit: () => {
      edits++;
    },
  });

  assert.strictEqual(input.dispatchKeydown({ key: '5' }), true);
  assert.strictEqual(input.value, '00:05');
  assert.strictEqual(input.selectionStart, 5);
  assert.strictEqual(input.selectionEnd, 5);
  assert.strictEqual(edits, 1);
  assert.strictEqual(recalcs, 1);

  assert.strictEqual(input.dispatchKeydown({ key: '1' }), true);
  assert.strictEqual(input.value, '00:51');
  assert.strictEqual(edits, 2);
  assert.strictEqual(recalcs, 2);

  input.value = '07:30';
  input.selectionStart = 0;
  input.selectionEnd = 2;
  assert.strictEqual(input.dispatchKeydown({ key: '3' }), true);
  assert.strictEqual(input.value, '03:30');
  assert.strictEqual(input.selectionStart, 5);
  assert.strictEqual(input.selectionEnd, 5);
  assert.strictEqual(edits, 3);
  assert.strictEqual(recalcs, 3);

  input.value = '07:30';
  input.selectionStart = 5;
  input.selectionEnd = 5;
  assert.strictEqual(input.dispatchKeydown({ key: 'Backspace' }), true);
  assert.strictEqual(input.value, '00:73');
  assert.strictEqual(input.selectionStart, 5);
  assert.strictEqual(edits, 4);
  assert.strictEqual(recalcs, 4);

  input.value = '130';
  input.selectionStart = 3;
  input.selectionEnd = 3;
  input.dispatchInput();
  assert.strictEqual(input.value, '01:30');
  assert.strictEqual(input.selectionStart, 5);
  assert.strictEqual(edits, 5);
  assert.strictEqual(recalcs, 5);

  input.value = '730';
  input.dispatchBlur();
  assert.strictEqual(input.value, '07:30');
  assert.strictEqual(recalcs, 6);

  input.value = '';
  input.dispatchBlur();
  assert.strictEqual(input.value, '');
});

test('entry adapter: duration blur uses the duration policy', () => {
  const sandbox = loadApp();
  sandbox.recalculate = () => {};

  const input = new FakeInput('130');
  sandbox.attachDurationRTLBehavior(input);
  input.dispatchBlur();
  assert.strictEqual(input.value, '01:30');

  const empty = new FakeInput('');
  sandbox.attachDurationRTLBehavior(empty);
  empty.dispatchBlur();
  assert.strictEqual(empty.value, '');
});
test('entry reducer: pure and deterministic', () => {
  const { Entry } = loadApp();
  const input = state('07:30', 5);
  const snapshot = { ...input };
  const first = Entry.reduceEntry(input, { type: 'backspace' });
  const second = Entry.reduceEntry(input, { type: 'backspace' });

  assert.deepStrictEqual(first, second);
  assert.deepStrictEqual(input, snapshot);
});
