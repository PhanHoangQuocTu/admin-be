import { defineConfig } from 'vitest/config';
import { nestTransform } from './test/setup/nest-transform.js';

export default defineConfig({
  plugins: [nestTransform()],
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    include: ['test/integration/**/*.integration-spec.ts'],
    // Redis is disabled for Phase 1: the legacy cache integration spec is fully commented out.
    exclude: [
      '**/node_modules/**',
      'test/integration/cache.integration-spec.ts',
    ],
    setupFiles: ['./test/setup/reflect.ts'],
    fileParallelism: false,
    hookTimeout: 30000,
    testTimeout: 15000,
  },
});
