import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { brotliCompressSync, constants } from 'node:zlib'
import type { Plugin } from 'vite'

export const compressAssets: Plugin = {
  name: 'ptcg-compress-assets',
  async writeBundle({ dir }, bundle) {
    if (!dir) return
    // Keep the originals for Electron and clients without Brotli.
    for (const name of Object.keys(bundle)) {
      if (!/^assets\/[\w.-]+\.(js|css)$/.test(name)) continue
      const file = join(dir, name)
      const data = await readFile(file)
      if (data.length < 4096) continue
      await writeFile(file + '.br', brotliCompressSync(data, {
        params: { [constants.BROTLI_PARAM_QUALITY]: 6 },
      }))
    }
  },
}
