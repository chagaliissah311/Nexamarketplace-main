import path from 'path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  envDir: false,
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: [],
    testTimeout: 10000,
    exclude: ['tests/e2e/**', '**/node_modules/**', '.next/**', '.kilo/**'],
  },
});
