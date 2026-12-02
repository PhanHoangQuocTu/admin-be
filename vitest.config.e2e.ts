import { defineConfig } from 'vitest/config';
import { nestTransform } from './test/setup/nest-transform.js';

export default defineConfig({
  plugins: [nestTransform()],
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['test/app.e2e-spec.ts', 'test/e2e/**/*.e2e-spec.ts'],
    setupFiles: ['./test/setup/reflect.ts'],
    testTimeout: 10000,
  },
});
