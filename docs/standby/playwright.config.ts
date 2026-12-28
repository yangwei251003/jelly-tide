// Prefer this profile for long touch runs or when the computer often sleeps.
import { defineConfig } from '@playwright/test'
import { fileURLToPath } from 'node:url'
import { devPort } from '../../scripts/dev-port.ts'
import base from '../../playwright.config.ts'

export default defineConfig({
  ...base,
  testDir: '../../tests/browser',
  outputDir: `../../test-results/standby-${devPort}`,
  webServer: {
    command: 'node docs/standby/serve.mjs',
    cwd: fileURLToPath(new URL('../../', import.meta.url)),
    url: `http://127.0.0.1:${devPort}`,
    reuseExistingServer: false,
    timeout: 60000,
  },
})
