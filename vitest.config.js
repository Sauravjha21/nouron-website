import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/unit/**/*.test.js'],
    environment: 'jsdom',
    coverage: {
      provider: 'v8',
      include: ['src/js/lib/**', 'scripts/**'],
      thresholds: { lines: 90, functions: 85, branches: 85 },
    },
  },
});
