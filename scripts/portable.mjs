import { build } from 'vite'
import { readFile, writeFile, mkdir } from 'node:fs/promises'

// A separate browser-only build, also used by the offline smoke test.
// It deliberately ships the exact same shaders, UI and simulation as the website.
const output = 'releases/果冻屿-孤岛求生.html'
const bundles = await build({
  configFile: false,
  publicDir: false,
  build: {
    target: 'es2022',
    write: false,
    cssCodeSplit: false,
    assetsInlineLimit: 10485760,
    modulePreload: false,
    rolldownOptions: { input: 'src/main.ts', output: { format: 'iife', codeSplitting: false } },
  },
})
const files = (Array.isArray(bundles) ? bundles : [bundles]).flatMap((b) => b.output)
const chunks = files.filter((f) => f.type === 'chunk')
const styles = files.filter((f) => f.fileName.endsWith('.css'))
if (files.length !== 2 || styles.length !== 1 || chunks.length !== 1)
  throw Error('Unexpected external resources in portable build')
const logo = `data:image/svg+xml;base64,${(await readFile('public/mark.svg')).toString('base64')}`
const template = await readFile('index.html', 'utf8')
const license = await readFile('public/NOTICE.txt', 'utf8')
const code = chunks[0].code.replace(/<\/script/gi, '<\\/script')
const page = template
  .replace('</head>', () => `<style>${styles[0].source}</style>\n</head>`)
  .replace(
    '<script type="module" src="/src/main.ts"></script>',
    () => `<!--\n${license.replaceAll('--', '—')}\n-->\n<script>${code}</script>`,
  )
  .replaceAll('./mark.svg', logo)
if (page.includes('src="/src/') || !page.includes('<script>')) throw Error('Missing portable entry')
await mkdir('releases', { recursive: true })
await writeFile(output, page)
console.log(output, Buffer.byteLength(page), 'bytes')
