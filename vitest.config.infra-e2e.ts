import { defineConfig } from 'vitest/config';
import { nestTransform } from './test/setup/nest-transform.js';

export default defineConfig({
  plugins: [nestTransform()],
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    include: ['test/infra-e2e/**/*.e2e-spec.ts'],
    setupFiles: ['./test/setup/reflect.ts'],
    fileParallelism: false,
    hookTimeout: 30000,
    testTimeout: 15000,
  },
});
