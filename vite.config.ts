import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { compressAssets } from './scripts/compress-assets'

export default defineConfig({
  // GitHub Pages serves this repository below /ptcg/. The static-site build
  // uses relative URLs so the same bundle also works from that project path.
  base: process.env.VITE_STATIC_SITE === 'true' ? './' : '/',
  appType: 'mpa',
  plugins: [react(), compressAssets],
  server: { port: 5188, strictPort: true, proxy: { '/api': 'http://127.0.0.1:3001' } },
  test: { include: ['test/unit/**/*.test.{ts,tsx}'], environment: 'node' },
})
