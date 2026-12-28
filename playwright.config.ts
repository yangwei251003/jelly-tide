import { defineConfig } from '@playwright/test'
import { devPort } from './scripts/dev-port.ts'

const origin = `http://127.0.0.1:${devPort}`
const win = process.platform === 'win32'
export default defineConfig({
  testDir: './tests/browser',
  testMatch: /.*\.spec\.ts/,
  workers: 1,
  retries: 0,
  timeout: 120000,
  expect: { timeout: 6000 },
  reporter: 'list',
  use: {
    browserName: 'chromium',
    headless: true,
    viewport: { width: 1440, height: 900 },
    baseURL: origin,
    locale: 'zh-CN',
    actionTimeout: 7500,
    navigationTimeout: 20000,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    launchOptions: {
      args: [
        '--enable-webgl',
        '--ignore-gpu-blocklist',
        ...(win && !process.env.SOFTWARE_GL
          ? ['--use-angle=d3d11']
          : ['--enable-unsafe-swiftshader', '--use-angle=swiftshader']),
      ],
    },
  },
  webServer: {
    command: 'npm run dev',
    url: origin,
    reuseExistingServer: true,
    timeout: 30000,
  },
})
