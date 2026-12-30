import { defineConfig } from 'vitest/config';

/** Tests that need a real PostgreSQL (docker compose up -d db). */
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    setupFiles: ['reflect-metadata'],
    env: {
      // Replaced by the ardi_test database, see test/database/global-setup.ts.
      DATABASE_URL: 'postgresql://test:test@localhost:1/test',
      JWT_ACCESS_SECRET: 'secret-of-the-tests-0123456789abcdef',
    },
    globalSetup: ['./test/database/global-setup.ts'],
    include: ['**/*.db-spec.ts'],
  },
});
