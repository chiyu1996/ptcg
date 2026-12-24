import { createHash } from 'node:crypto'
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import sharp from 'sharp'
import type { Plugin } from 'vite'

const M6_ARTWORK = /^https:\/\/www\.pokemon-card\.com\/assets\/images\/card_images\/large\/M6\/([A-Za-z0-9_-]+)\.jpe?g$/i
const artKey = (value: string | Uint8Array) => createHash('sha256').update(value).digest('hex')

// The static site requests most card art directly from TCGdex. M6 has one
// official source for both sizes, so publish its converted low/high WebPs as
// individual files and omit the server-only byte-range archives.
export function excludeStaticCardArt(enabled: boolean): Plugin {
  let outDir = ''
  return {
    name: 'ptcg-exclude-static-card-art',
    apply: 'build',
    configResolved(config) {
      outDir = config.build.outDir
    },
    async writeBundle() {
      if (!enabled) return
      const sourceDir = join(outDir, 'card-art')
      const [index, low, high, seed] = await Promise.all([
        readFile(join(sourceDir, 'index.json'), 'utf8').then(JSON.parse),
        readFile(join(sourceDir, 'M6.bin')),
        readFile(join(sourceDir, 'M6-hd.bin')),
        readFile(join(outDir, 'data', 'ja-M6.json'), 'utf8').then(JSON.parse),
      ])
      const target = join(outDir, 'card-art-web', 'M6')
      await mkdir(join(target, 'hd'), { recursive: true })
      for (const card of seed.cards ?? seed.value?.cards ?? []) {
        const name = M6_ARTWORK.exec(card.image ?? '')?.[1]
        if (!name) continue
        for (const [suffix, archive, directory] of [['', low, target], ['#high', high, join(target, 'hd')]] as const) {
          const entry = index[artKey(card.image + suffix)]
          if (!Array.isArray(entry)) throw new Error(`Missing converted M6 artwork: ${card.image}`)
          const [, offset, length, type] = entry
          if (type !== 'image/webp') throw new Error(`Unexpected M6 artwork type: ${card.image}`)
          await writeFile(join(directory, `${name}.webp`), archive.subarray(offset, offset + length))
        }
      }
      for (const directory of [join(outDir, 'characters', 'guests'), join(outDir, 'characters', 'guests', 'avatars')]) {
        for (const name of await readdir(directory)) {
          if (!name.endsWith('.png')) continue
          const source = join(directory, name)
          const webp = await sharp(source).webp({ quality: 82, effort: 6, alphaQuality: 85, smartSubsample: true }).toBuffer()
          await writeFile(source.slice(0, -4) + '.webp', webp)
          await rm(source)
        }
      }
      await rm(sourceDir, { recursive: true, force: true })
    },
  }
}
