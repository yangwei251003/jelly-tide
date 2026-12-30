import { defineConfig } from 'vite'
import { devPort } from './scripts/dev-port.ts'
export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    // Both Three.js chunks are imported directly. Extra preload hints can yield
    // misleading unused-preload warnings in WebKit during a quick save/reload.
    modulePreload: false,
    rollupOptions: {
      output: {
        manualChunks(id) {
          // Pure data and math have no dependency on the player, WebGL or DOM.
          // Keep this reusable across changes to art, controls or game screens.
          const path = id.replaceAll('\\', '/')
          if (
            path.includes('/src/data/') ||
            path.endsWith('/src/core/math.ts') ||
            path.endsWith('/src/assets/score.ts')
          )
            return 'archipelago'
          // Terrain, combat and save migration are independent of rendered
          // frames. Updating UI art no longer invalidates those cached bytes.
          if (path.includes('/src/game/') || path.includes('/node_modules/fflate/')) return 'survival'
          if (id.includes('node_modules/three/'))
            return id.includes('three.core') ? 'three-core' : 'three-renderer'
        },
      },
    },
  },
  server: { port: devPort, strictPort: true, watch: { ignored: ['**/.local/**', '**/releases/**'] } },
  preview: { port: 4193, strictPort: true },
})
