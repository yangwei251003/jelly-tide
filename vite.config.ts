import { defineConfig } from 'vite'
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
          if (id.includes('node_modules/three/'))
            return id.includes('three.core') ? 'three-core' : 'three-renderer'
        },
      },
    },
  },
  server: { port: 5193, strictPort: true, watch: { ignored: ['**/.local/**', '**/releases/**'] } },
  preview: { port: 4193, strictPort: true },
})
