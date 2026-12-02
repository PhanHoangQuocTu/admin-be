import { defineConfig } from 'vitest/config';
import { nestTransform } from './test/setup/nest-transform.js';

export default defineConfig({
  plugins: [nestTransform()],
  // Resolves the path aliases declared in tsconfig.json, including the ones
  // added by `nest g library`. Requires Vite 8, which ships this option.
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: [
      'src/**/*.spec.ts',
      'test/setup/**/*.spec.ts',
      'test/unit/**/*.spec.ts',
    ],
    // Redis is disabled for Phase 1: the legacy CacheService spec is fully commented out.
    exclude: ['**/node_modules/**', 'test/unit/cache.service.spec.ts'],
    setupFiles: ['./test/setup/reflect.ts'],
  },
});
