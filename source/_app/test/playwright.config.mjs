import { fileURLToPath } from 'node:url'
import { defineConfig } from '@playwright/test'

// External targets must be disposable local instances; tests create users and submissions.
const external = process.env.BROWSER_TEST_BASE_URL
const local = `http://127.0.0.1:${process.env.BROWSER_TEST_PORT || 12345}`
const target = external ? 'release' : 'source'
const results = (suffix = '') =>
  fileURLToPath(new URL(`../../test-results/browser-${target}${suffix}`, import.meta.url))
if (external && !['127.0.0.1', 'localhost'].includes(new URL(external).hostname))
  throw new Error('Browser tests only support isolated local servers')
export default defineConfig({
  testDir: './browser',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  workers: 1,
  retries: 0,
  outputDir: results(),
  reporter: [['list'], ['html', { outputFolder: results('-report'), open: 'never' }]],
  use: {
    actionTimeout: 15_000,
    baseURL: external || local,
    browserName: 'chromium',
    channel: process.env.BROWSER_TEST_CHANNEL || 'chromium',
    viewport: { width: 1440, height: 1000 },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: external
    ? undefined
    : {
        command: 'node _app/test/browser/start-server.mjs',
        cwd: fileURLToPath(new URL('../..', import.meta.url)),
        url: local,
        reuseExistingServer: false,
      },
})
