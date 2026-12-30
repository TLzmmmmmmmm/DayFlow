import js from '@eslint/js'
import ts from 'typescript-eslint'

export default [
  { ignores: ['out/**', 'dist/**', 'release/**', '.superpowers/**', 'test-results/**', 'playwright-report/**'] },
  js.configs.recommended,
  ...ts.configs.recommended,
  {
    files: ['tests/e2e/**/*.spec.ts', 'tests/workspace/**/*.spec.ts'],
    rules: { 'no-empty-pattern': ['error', { allowObjectPatternsAsParameters: true }] }
  }
]
