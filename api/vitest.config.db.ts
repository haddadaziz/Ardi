import { defineConfig } from 'vitest/config';

/** Tests that need a real PostgreSQL (docker compose up -d db). */
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    setupFiles: ['reflect-metadata'],
    globalSetup: ['./test/database/global-setup.ts'],
    include: ['**/*.db-spec.ts'],
  },
});
