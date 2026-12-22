import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

// Measurement runs (not part of `pnpm test`): `pnpm --filter @shorfa/api spike:rls`.
export default defineConfig({
  test: { include: ['test/spike/**/*.spike.ts'], testTimeout: 900_000, hookTimeout: 900_000 },
  plugins: [swc.vite({ module: { type: 'es6' } })],
});
