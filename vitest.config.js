import { defineConfig } from 'vitest/config'

// Unit tests for pure helpers. The Playwright tests live in tests/e2e.
export default defineConfig({
  test: { include: ['tests/unit/**/*.test.js'] },
})
