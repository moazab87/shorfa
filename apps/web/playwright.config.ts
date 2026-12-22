import { defineConfig, devices } from '@playwright/test';

const WEB = process.env.E2E_BASE_URL ?? 'http://localhost:3000';
const reuse = !process.env.CI;

/**
 * End-to-end journeys against the real stack (plan §4): API, worker and web started from their
 * builds, with PostgreSQL, Redis and Mailpit from `docker compose`. Run `pnpm build` first.
 */
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL: WEB, trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    {
      name: 'mobile-360',
      use: { ...devices['Desktop Chrome'], viewport: { width: 360, height: 780 }, hasTouch: true },
    },
  ],
  webServer: [
    {
      command: 'node dist/main.http.js',
      cwd: '../api',
      url: 'http://127.0.0.1:3001/health/live',
      reuseExistingServer: reuse,
      // Sign-ups from one machine would hit the per-IP limit across runs.
      env: { RATE_LIMIT_REGISTER: '1000/3600', RATE_LIMIT_LOGIN_IP: '1000/900' },
    },
    {
      command: 'node dist/main.worker.js',
      cwd: '../api',
      reuseExistingServer: reuse,
      wait: { stdout: /Worker started/ },
    },
    { command: 'pnpm start', url: WEB, reuseExistingServer: reuse },
  ],
});
