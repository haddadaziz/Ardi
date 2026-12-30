import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    setupFiles: ['reflect-metadata'],
    env: {
      DATABASE_URL: 'postgresql://test:test@localhost:1/test',
      JWT_ACCESS_SECRET: 'secret-of-the-tests-0123456789abcdef',
      WEB_ORIGIN: 'http://localhost:3000',
    },
    include: ['**/*.e2e-spec.ts'],
  },
});
