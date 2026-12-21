import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

// NestJS needs decorator metadata for dependency injection. Following the NestJS 12 SWC recipe,
// unplugin-swc compiles test files so that metadata is emitted.
export default defineConfig({
  test: {
    include: ['src/**/*.spec.ts', 'test/**/*.int-spec.ts', 'test/**/*.e2e-spec.ts'],
    // Integration and HTTP tests start containers (Testcontainers); allow time for image pulls.
    hookTimeout: 120_000,
    testTimeout: 30_000,
  },
  plugins: [swc.vite({ module: { type: 'es6' } })],
});
