// Lint for the iPad's browser floor: Safari 15 / iOS 15 (see "browserslist" in
// package.json). ecmaVersion 2020 rejects newer syntax; eslint-plugin-compat
// rejects browser APIs Safari 15 doesn't have. Don't silence a compat error:
// pick another API.
import compat from 'eslint-plugin-compat';
import globals from 'globals';
import js from '@eslint/js';

export default [
  {
    ignores: ['node_modules/', 'supabase/', 'e2e/screenshots/', 'test-results/', 'playwright-report/'],
  },
  {
    files: ['js/**/*.js'],
    ...js.configs.recommended,
    ...compat.configs['flat/recommended'],
    languageOptions: {
      ecmaVersion: 2020,
      sourceType: 'module',
      globals: globals.browser,
    },
    rules: {
      ...js.configs.recommended.rules,
      'compat/compat': 'error',
      // Array.prototype.toSorted/toReversed/toSpliced/with are Safari 16+, and
      // compat can't see them on arbitrary arrays, so ban the names outright.
      'no-restricted-properties': ['error',
        { property: 'toSorted', message: 'Safari 16+. Use slice().sort().' },
        { property: 'toReversed', message: 'Safari 16+. Use slice().reverse().' },
        { property: 'toSpliced', message: 'Safari 16+.' },
        { property: 'with', message: 'Array.prototype.with is Safari 16+.' },
        { object: 'AbortSignal', property: 'timeout', message: 'Safari 16+. Use setTimeout + AbortController.' },
      ],
    },
  },
  {
    files: ['*.js', 'e2e/**/*.{js,mjs}'],
    ...js.configs.recommended,
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: globals.node,
    },
  },
];
