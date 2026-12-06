'use strict';
// Cấu hình đặt ở thư mục gốc để kiểm tra cả backend lẫn frontend; thư viện lấy từ backend/node_modules
const path = require('path');

const fromBackend = (name) => require(require.resolve(name, { paths: [path.join(__dirname, 'backend')] }));
const js = fromBackend('@eslint/js');
const globals = fromBackend('globals');

module.exports = [
  {
    ignores: ['**/node_modules/**', 'backend/uploads/**', '**/coverage/**', 'frontend/assets/vendor/**', 'tests/e2e/report/**'],
  },
  js.configs.recommended,
  {
    files: ['backend/**/*.js', 'eslint.config.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'commonjs',
      globals: { ...globals.node },
    },
    rules: {
      'no-unused-vars': ['error', { argsIgnorePattern: '^_|^next$|^req$|^res$', varsIgnorePattern: '^_', caughtErrors: 'none', ignoreRestSiblings: true }],
      'no-console': 'off',
      eqeqeq: ['error', 'always'],
      'no-var': 'error',
      'prefer-const': 'error',
      'no-eval': 'error',
      'no-implied-eval': 'error',
    },
  },
  {
    files: ['backend/tests/**/*.js'],
    languageOptions: { globals: { ...globals.node, ...globals.jest } },
  },
  {
    files: ['tests/e2e/**/*.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'commonjs',
      globals: { ...globals.node, ...globals.browser },
    },
  },
  {
    files: ['frontend/assets/js/**/*.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: { ...globals.browser, io: 'readonly', L: 'readonly' },
    },
    rules: {
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', caughtErrors: 'none' }],
      eqeqeq: ['error', 'always'],
      'no-var': 'error',
      'prefer-const': 'error',
      'no-eval': 'error',
    },
  },
];
