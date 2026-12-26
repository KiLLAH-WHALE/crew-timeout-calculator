/**
 * Shared test setup for loading modules.
 * Provides consistent module loading across all test files.
 */

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const MODULE_NAMES = [
  'trip-type',
  'time-zone',
  'alignment-policy',
  'engine',
  'airlines',
];

/**
 * Loads all module sources into a vm sandbox.
 * @param {Object} sandbox - The vm context to load modules into
 * @returns {Object} Object with module exports
 */
function loadModules(sandbox) {
  const exports = {};
  for (const name of MODULE_NAMES) {
    const source = fs.readFileSync(
      path.join(__dirname, '..', 'modules', name + '.js'),
      'utf8'
    );
    vm.runInContext(source, sandbox, { filename: name + '.js' });
    // Capture exports from sandbox global (vm context uses sandbox as global)
    for (const key of Object.keys(sandbox)) {
      const isData =
        key === 'AIRLINES' || key === 'US_TIMEZONES' || key === 'INTL_AIRPORTS';
      if (
        !key.startsWith('_') &&
        (typeof sandbox[key] === 'function' || isData)
      ) {
        exports[key] = sandbox[key];
      }
    }
  }
  return exports;
}

/**
 * Creates a test sandbox with modules loaded and basic DOM stubs.
 * @returns {Object} Sandbox with document, window, console, setInterval, clearInterval
 */
function createTestSandbox() {
  const sandbox = {
    document: {
      getElementById: () => ({
        value: '',
        classList: {
          add() {},
          remove() {},
          contains() {
            return false;
          },
        },
        style: {},
        textContent: '',
        innerHTML: '',
        setAttribute() {},
      }),
      createElement: () => ({}),
    },
    window: { addEventListener() {} },
    setInterval: () => 1,
    clearInterval: () => {},
    console,
  };
  vm.createContext(sandbox);
  loadModules(sandbox);
  return sandbox;
}

module.exports = { loadModules, createTestSandbox, MODULE_NAMES };
