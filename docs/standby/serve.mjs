// Run long voyages against a static test build. No live-reload socket or file
// watcher. This is separate from dist and only serves the local loopback.
import { mkdtemp, readFile } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { tmpdir } from 'node:os'
import { pathToFileURL } from 'node:url'
import { build, preview } from 'vite'
import { devPort } from '../../scripts/dev-port.ts'

export async function serveLab(port = devPort) {
  const outDir = await mkdtemp(join(tmpdir(), 'jelly-tide-qa-'))
  await build({
    logLevel: 'error',
    // Only the read-only measurements in src/main.ts use this value.
    define: { 'import.meta.env.DEV': 'true' },
    build: { outDir, emptyOutDir: false },
  })
  const html = await readFile(join(outDir, 'index.html'), 'utf8')
  if (html.includes('/@vite/client')) throw Error('The test site cannot depend on live reload')
  const config = { host: '127.0.0.1', port, strictPort: true, open: false }
  return preview({ build: { outDir }, preview: config, logLevel: 'error' })
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await serveLab()
  console.log(`Local QA at http://127.0.0.1:${devPort}/`)
}
