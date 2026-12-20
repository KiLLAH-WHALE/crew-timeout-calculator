const globals = require('globals');

module.exports = [
  {
    files: ['**/*.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'script',
      globals: {
        ...globals.browser,
        ...globals.node,
        ...globals.es2022,
      },
    },
    rules: {
      'no-unused-vars': 'warn',
      'no-undef': 'warn',
      eqeqeq: ['error', 'always'],
      curly: ['error', 'all'],
      'no-eval': 'error',
      'no-implied-eval': 'error',
    },
  },
  {
    files: ['test/**/*.test.js'],
    languageOptions: {
      globals: {
        ...globals.node,
        test: 'readonly',
        assert: 'readonly',
        describe: 'readonly',
        it: 'readonly',
      },
    },
  },
  {
    ignores: ['node_modules/', 'modules/'],
  },
];
