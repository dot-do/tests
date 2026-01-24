import { defineConfig } from 'vitest/config'
import { resolve } from 'path'

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['packages/**/test/**/*.test.ts', 'packages/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      include: ['packages/*/src/**/*.ts'],
      exclude: ['**/*.d.ts', '**/index.ts'],
    },
    testTimeout: 10000,
  },
  resolve: {
    alias: {
      '@dotdo/tests-core/matchers': resolve(__dirname, 'packages/core/src/matchers/index.ts'),
      '@dotdo/tests-core/runner': resolve(__dirname, 'packages/core/src/runner/index.ts'),
      '@dotdo/tests-core/sandbox': resolve(__dirname, 'packages/core/src/sandbox/index.ts'),
      '@dotdo/tests-core/types': resolve(__dirname, 'packages/core/src/types.ts'),
      '@dotdo/tests-core': resolve(__dirname, 'packages/core/src/index.ts'),
    },
  },
})
