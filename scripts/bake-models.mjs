// Bake inventory thumbnails from the same geometry placed in the world.
// Run from the project root with Playwright Chromium available.
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { writeFile } from 'node:fs/promises'

const server = await createServer({
  server: { port: 17403, host: '127.0.0.1', strictPort: false, hmr: false, open: false },
  logLevel: 'warn',
})
await server.listen()
const browser = await chromium.launch({
  args: ['--ignore-gpu-blocklist', '--enable-webgl', '--enable-unsafe-swiftshader'],
})
try {
  const page = await browser.newPage()
  page.on('console', (m) => {
    if (m.type() === 'error') console.error(m.text())
  })
  const site = server.resolvedUrls.local[0]
  await page.route('**/bake.html', (r) =>
    r.fulfill({ contentType: 'text/html', body: '<canvas></canvas>' }),
  )
  await page.goto(`${site}bake.html`)
  const result = await page.evaluate(async () => {
    const T = await import('/node_modules/three/build/three.module.js')
    const { library, enemies } = await import('/src/data/world.ts')
    const { asset } = await import('/src/render/props.ts')
    const { types, shape, jelly } = await import('/src/render/critters.ts')
    const { items } = await import('/src/data/catalog.ts')
    const ids = [...library, ...Object.keys(enemies)],
      size = 192,
      columns = 8,
      rows = Math.ceil(ids.length / columns)
    const canvas = document.querySelector('canvas')
    const renderer = new T.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: true,
    })
    renderer.setSize(columns * size, rows * size)
    renderer.setClearColor(0, 0)
    renderer.setScissorTest(true)
    const scene = new T.Scene(),
      cam = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 150)
    const front = new T.DirectionalLight(0xffedcf, 2.48),
      rim = new T.DirectionalLight(0xffecbe, 2.16)
    front.position.set(-5, 7, 5)
    rim.position.set(4, 3, -4)
    scene.add(new T.HemisphereLight(0xe1f6ff, 0xbca891, 1.69), front, rim)
    const matte = new T.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.74,
      metalness: 0.08,
      side: T.DoubleSide,
    })
    const gel = new T.MeshPhongMaterial({
      vertexColors: true,
      transparent: true,
      shininess: 48,
      opacity: 0.63,
      specular: 0xddffff,
      side: T.DoubleSide,
    })
    cam.position.set(0, 0, 45)
    for (const [i, id] of ids.entries()) {
      const obj = new T.Group()
      const creature = types.includes(id)
      const geos = creature ? shape(id) : [asset(id, id === 'boat' ? 4 : 1)]
      geos.forEach((g, j) => {
        if (g.attributes.position.count)
          obj.add(new T.Mesh(g, creature && j === 0 && jelly(id) ? gel : matte))
      })
      obj.rotation.set(
        [
          'bell',
          'tarn',
          'well',
          'fire',
          'starfish',
          'coral',
          'geode',
          'shell',
          'rock',
          'flowers',
          'reed',
        ].includes(id)
          ? 0.64
          : id === 'owl'
            ? 0.47
            : id === 'tern'
              ? 0.67
              : 0.39,
        id === 'owl' ? 0.104 : id === 'tern' ? -0.73 : creature ? -0.46 : -0.635,
        0,
        'XYZ',
      )
      obj.updateMatrixWorld()
      const rect = new T.Box3().setFromObject(obj, true),
        sq = rect.getSize(new T.Vector3())
      const span = 1.822 / Math.max(sq.x, sq.y)
      if (!Number.isFinite(span)) throw Error(`Missing artwork ${id}`)
      obj.scale.setScalar(span)
      obj.position.copy(rect.getCenter(new T.Vector3())).multiplyScalar(-span)
      const x = (i % columns) * size,
        y = (rows - 1 - Math.floor(i / columns)) * size
      renderer.setViewport(x, y, size, size)
      renderer.setScissor(x, y, size, size)
      scene.add(obj)
      renderer.render(scene, cam)
      scene.remove(obj)
    }
    return { ids, columns, rows, keys: Object.keys(items), data: canvas.toDataURL('image/webp', 0.84) }
  })
  if (!result.data.startsWith('data:image/webp')) throw Error('Chromium WebP required')
  await writeFile('src/art/models.webp', Buffer.from(result.data.split(',')[1], 'base64'))
  console.log(`${result.ids.length} models, ${result.columns} × ${result.rows}`)
  console.log(result.ids.join(' '), result.keys.join(' '))
} finally {
  await browser.close()
  await server.close()
}
