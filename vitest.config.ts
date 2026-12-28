import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

// Unit tests: plain functions run in Node, without booting Nuxt. They live in
// `test/unit/`, mirroring the source tree (`test/unit/server/utils/units.test.ts`
// tests `server/utils/units.ts`); Nuxt and Nitro auto-import whatever sits in
// `utils/`, so tests are kept out of those folders.
export default defineConfig({
  resolve: {
    // The Nuxt aliases the tested code and the tests use.
    alias: {
      '~~': fileURLToPath(new URL('.', import.meta.url)),
      '#shared': fileURLToPath(new URL('./shared', import.meta.url)),
    },
  },
  test: {
    include: ['test/unit/**/*.test.ts'],
    environment: 'node',
  },
})
