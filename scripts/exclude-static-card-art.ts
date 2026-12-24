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
export function excludeStaticCardArt(enabled: boolean, options: { lowResOnly?: boolean } = {}): Plugin {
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
        options.lowResOnly ? Promise.resolve(undefined) : readFile(join(sourceDir, 'M6-hd.bin')),
        readFile(join(outDir, 'data', 'ja-M6.json'), 'utf8').then(JSON.parse),
      ])
      const target = join(outDir, 'card-art-web', 'M6')
      if (!options.lowResOnly) await mkdir(join(target, 'hd'), { recursive: true })
      await mkdir(target, { recursive: true })
      for (const card of seed.cards ?? seed.value?.cards ?? []) {
        const name = M6_ARTWORK.exec(card.image ?? '')?.[1]
        if (!name) continue
        const entry = index[artKey(card.image)]
        if (!Array.isArray(entry)) throw new Error(`Missing converted M6 artwork: ${card.image}`)
        const [, offset, length, type] = entry
        if (type !== 'image/webp') throw new Error(`Unexpected M6 artwork type: ${card.image}`)
        if (options.lowResOnly) {
          await writeFile(join(target, `${name}.webp`), low.subarray(offset, offset + length))
        } else {
          const highEntry = index[artKey(card.image + '#high')]
          if (!high || !Array.isArray(highEntry) || highEntry[3] !== 'image/webp') throw new Error(`Missing converted M6 high artwork: ${card.image}`)
          const [, highOffset, highLength] = highEntry
          await Promise.all([
            writeFile(join(target, `${name}.webp`), low.subarray(offset, offset + length)),
            writeFile(join(target, 'hd', `${name}.webp`), high.subarray(highOffset, highOffset + highLength)),
          ])
        }
      }

      if (options.lowResOnly) {
        const archives = new Map<string, Buffer>()
        const archive = async (group: string) => {
          if (!archives.has(group)) archives.set(group, await readFile(join(sourceDir, `${group}.bin`)))
          return archives.get(group)!
        }
        const written = new Set<string>()
        const artRoot = join(outDir, 'card-art-web', 'tcgdex')
        for (const dataFile of (await readdir(join(outDir, 'data'))).filter(name => /^ja-[\w-]+\.json$/.test(name))) {
          const data = JSON.parse(await readFile(join(outDir, 'data', dataFile), 'utf8'))
          for (const card of data.cards ?? []) {
            if (typeof card.image !== 'string' || !card.image.startsWith('https://assets.tcgdex.net/')) continue
            const url = new URL(card.image)
            const lowURL = card.image.replace(/\/high\.webp$/, '/low.webp')
            if (written.has(lowURL)) continue
            const selected = index[artKey(lowURL)] ?? index[artKey(card.image)]
            if (!Array.isArray(selected)) continue
            const [group, offset, length, type] = selected
            if (!/^[A-Za-z0-9_-]+$/.test(group) || typeof offset !== 'number' || typeof length !== 'number') continue
            const bytes = (await archive(group)).subarray(offset, offset + length)
            const parts = url.pathname.split('/').filter(Boolean)
            parts.pop()
            const local = parts.at(-1)
            if (!local) continue
            parts[parts.length - 1] = `${local}.webp`
            const output = join(artRoot, ...parts)
            await mkdir(join(output, '..'), { recursive: true })
            // A handful of cards have no server-side low variant. Keep the
            // same compact display dimensions instead of shipping their high
            // image or silently dropping them.
            const converted = /-hd$/.test(group) || type !== 'image/webp'
              ? await sharp(bytes).resize({ width: 245, height: 337, fit: 'inside', withoutEnlargement: true }).webp({ quality: 76, effort: 5 }).toBuffer()
              : bytes
            await writeFile(output, converted)
            written.add(lowURL)
          }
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
