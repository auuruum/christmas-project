import js from '@eslint/js';
import tseslint from 'typescript-eslint';

const wallClock = [
  { object: 'Math', property: 'random', message: 'Use the seeded RNG from src/core/rng.ts.' },
  { object: 'Date', property: 'now', message: 'Use SimClock; only src/core/loop.ts reads time.' },
  {
    object: 'performance',
    property: 'now',
    message: 'Use SimClock; only src/core/loop.ts reads time.',
  },
];

export default tseslint.config(
  {
    ignores: [
      'dist/',
      'node_modules/',
      'playwright-report/',
      'test-results/',
      '.claude/',
      'coverage/',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      'no-restricted-properties': ['error', ...wallClock],
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['@dimforge/*'], message: 'Rapier may only be imported in src/physics/.' },
          ],
        },
      ],
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
    },
  },
  {
    files: ['src/core/loop.ts', 'src/core/rng.ts'],
    rules: { 'no-restricted-properties': 'off' },
  },
  {
    files: ['src/physics/**'],
    rules: { 'no-restricted-imports': 'off' },
  },
  {
    files: ['eslint.config.js'],
    ...tseslint.configs.disableTypeChecked,
  },
);
