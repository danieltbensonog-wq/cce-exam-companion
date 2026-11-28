import { defineConfig } from 'vitest/config';

// Keep the Cloudflare/Vite plugin out of the unit-test runner. Tests exercise
// pure modules only and do not need the Workers development environment.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts']
  }
});
