import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { compressAssets } from './scripts/compress-assets'
import { excludeStaticCardArt } from './scripts/exclude-static-card-art'
import { toyRelativePaths } from './scripts/toy-relative-paths'

export default defineConfig(({ mode }) => {
  // Toy serves every work under a generated subpath. These flags also keep a
  // direct `vite --mode toy` preview on the same static data/card-art path as
  // the packaged build.
  if (mode === 'toy') {
    process.env.VITE_STATIC_SITE = 'true'
    process.env.VITE_TARGET = 'toy'
  }
  return {
    base: './',
    appType: 'mpa',
    plugins: [toyRelativePaths(), react(), compressAssets, excludeStaticCardArt(true, { lowResOnly: true })],
    server: { port: 5190, strictPort: true },
  }
})
