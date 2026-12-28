// Keep Vite and Playwright on the same origin. On some Windows hosts 5193
// is inside a reserved virtual network range. Existing worlds are origin-bound.
const configured = process.env.TIDE_DEV_PORT ?? '17393'
export const devPort = Number(configured)
if (!/^\d{1,5}$/.test(configured) || devPort < 1 || devPort > 65535) {
  throw new Error('TIDE_DEV_PORT must be an integer between 1 and 65535')
}
