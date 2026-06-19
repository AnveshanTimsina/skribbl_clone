/** @type {import('eslint').Linter.Config} */
module.exports = {
  root: true,
  parser: '@typescript-eslint/parser',
  parserOptions: {
    ecmaVersion: 2022,
    sourceType: 'module',
  },
  plugins: ['@typescript-eslint'],
  extends: [
    'eslint:recommended',
    'plugin:@typescript-eslint/recommended',
    'prettier',
  ],
  env: {
    es2022: true,
    node: true,
    browser: true,
  },
  ignorePatterns: [
    'dist/',
    'build/',
    'node_modules/',
    '*.cjs',
    'vite.config.ts',
    '**/prisma/generated/**',
  ],
  rules: {
    // Sections 0.6: no `any` anywhere.
    '@typescript-eslint/no-explicit-any': 'error',
    '@typescript-eslint/no-unused-vars': [
      'error',
      { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
    ],
  },
  overrides: [
    {
      // Core principle 0.6: server logging via pino only — ban console.* in server.
      files: ['packages/server/**/*.ts'],
      rules: {
        'no-console': 'error',
      },
    },
    {
      // Allow console in the client (browser dev) and the temp ping button.
      files: ['packages/client/**/*.{ts,tsx}'],
      rules: {
        'no-console': 'off',
      },
    },
  ],
};
