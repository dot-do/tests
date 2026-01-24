import { defineConfig } from 'tsup'

export default defineConfig({
  entry: [
    'src/index.ts',
    'src/formatters.ts',
    'src/vitest/index.ts',
  ],
  format: ['esm'],
  dts: true,
  clean: true,
  sourcemap: true,
  banner: {
    js: '#!/usr/bin/env node',
  },
  // External dependencies that should not be bundled
  external: [
    'vitest',
    'vitest/node',
    'esbuild',
  ],
})
