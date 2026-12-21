import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig, devices } from '@playwright/test'

// The same file vite.config.ts reads: a parallel worktree's web port, and the
// database its fixtures write to. Variables already in the environment win.
const worktreeEnv = fileURLToPath(new URL('../.env.worktree', import.meta.url))
if (existsSync(worktreeEnv)) process.loadEnvFile(worktreeEnv)

const devOrigin = `http://localhost:${process.env.VOXLIB_WEB_PORT ?? 5173}`

// Focus movement, live region announcements and keyboard traversal only behave
// correctly in a real browser, so the accessibility outcomes in SC-002, SC-003
// and SC-004 are measured here rather than in a simulated document.
export default defineConfig({
  testDir: './tests',
  // Node's own runner owns tests/unit (pnpm test:unit). Playwright would
  // otherwise collect its *.test.ts files too and fail on node:test.
  testIgnore: 'unit/**',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : [['list']],

  use: {
    baseURL: process.env.VOXLIB_WEB_ORIGIN ?? devOrigin,
    trace: 'on-first-retry',
    // The suite checks the site with motion off, so no check measures a
    // half-faded element (axe's contrast results would mean nothing) and no spec
    // waits for an exit. tests/a11y/motion.spec.ts turns it on, and is the only
    // one that proves an entrance or an exit runs (019 FR-011, R13).
    reducedMotion: 'reduce',
  },

  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],

  // Reuses an already running dev server locally, and starts one in CI. The API
  // has to be up separately: the catalogue reads it, and the dev server only
  // proxies through to it. With VOXLIB_WEB_ORIGIN set the site is somebody else's
  // to start (`pnpm test:a11y:built` serves the build from its own API).
  webServer: process.env.VOXLIB_WEB_ORIGIN
    ? undefined
    : {
        command: 'pnpm dev',
        url: devOrigin,
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
      },
})
