import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { loadEnv } from 'vite'
import { sitePlugin } from './scripts/site'

export default defineConfig(({mode}) => ({
  appType: 'mpa',
  plugins: [react(), sitePlugin(loadEnv(mode, process.cwd(), 'SITE_URL').SITE_URL)],
  server: { port: 5188, strictPort: true, proxy: { '/api': 'http://127.0.0.1:3001' } },
  test: { include: ['src/**/*.test.ts'], environment: 'node' },
}))
