import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'node:path';

/**
 * Vitest configuration for the web workspace.
 *
 * Scope is intentionally narrow — these are unit/component tests for the
 * frontend defect fixes (see docs/superpowers/specs/2026-04-29-manual-test-plan).
 * E2E coverage continues to live in `cypress/`.
 */
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./vitest.setup.ts'],
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
    css: false,
  },
});
