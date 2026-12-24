import { createHash } from 'node:crypto'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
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
      const packageDir = join(outDir, 'extensions', 'packs')
      await mkdir(packageDir, { recursive: true })
      const groups = new Map<string, Record<string, unknown>>()
      for (const [key, entry] of Object.entries(index)) {
        const group = Array.isArray(entry) ? entry[0] : undefined
        if (typeof group !== 'string' || !group.endsWith('-hd')) continue
        if (!groups.has(group)) groups.set(group, {})
        groups.get(group)![key] = entry
      }
      const packs = []
      for (const [id, entries] of [...groups].sort(([a], [b]) => a.localeCompare(b))) {
        const setId = id.slice(0, -3)
        const archive = await readFile(join(sourceDir, `${id}.bin`))
        let setTitle = setId
        try {
          const record = JSON.parse(await readFile(join(outDir, 'data', `ja-${setId}.json`), 'utf8'))
          setTitle = record.set?.name ?? record.value?.set?.name ?? setId
        } catch {}
        const file = `packs/${id}.ptcg-art`
        await writeFile(join(outDir, 'extensions', file), archive)
        packs.push({
          id,
          setId,
          title: `${setId} · ${setTitle}`,
          bytes: archive.length,
          sha256: artKey(archive),
          file,
          entries,
        })
      }
      await writeFile(join(outDir, 'extensions', 'catalog.json'), JSON.stringify({ schema: 1, packs }) + '\n')
      await rm(sourceDir, { recursive: true, force: true })
    },
  }
}
