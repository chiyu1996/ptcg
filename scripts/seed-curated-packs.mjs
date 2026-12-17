// Refresh the selected game packs from real catalog metadata and verified card artwork.
// Requires Node.js 22.18+ for the shared, type-only TypeScript catalog import.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { CURATED_PACKS } from '../src/game/pack-catalog.ts';
import { createCatalogService, normalizeTcgdexSet } from '../server/catalog.mjs';
import { seedJapaneseEevee } from './seed-japanese-eevee.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const folder = path.join(root, 'public/data');
const catalog = createCatalogService();
await mkdir(folder, { recursive: true });

async function json(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw Error(`${r.status}: ${url}`);
  return r.json();
}

async function japanese(id) {
  if (id === 'S6a') return seedJapaneseEevee();
  const data = await json(`https://api.tcgdex.net/v2/ja/sets/${id}`);
  if (!data.cards?.length || !data.serie?.id) throw Error(`${id}: missing catalog metadata`);
  let cursor = 0;
  const verified = [];
  await Promise.all(Array.from({ length: 10 }, async () => {
    while (cursor < data.cards.length) {
      const card = data.cards[cursor++];
      if (card.image) { verified.push(card); continue; }
      // Some old sets omit the image field even though the matching CDN resource exists.
      // Never invent names, identities, or entries without source metadata.
      const image = `https://assets.tcgdex.net/ja/${data.serie.id}/${id}/${card.localId}`;
      try {
        const response = await fetch(`${image}/high.webp`, { method: 'HEAD', signal: AbortSignal.timeout(10000) });
        if (response.ok && /^image\//.test(response.headers.get('content-type') || '') && Number(response.headers.get('content-length')) > 1000) {
          verified.push({ ...card, image });
        }
      } catch { /* Missing or unreachable artwork is excluded from the playable pool. */ }
    }
  }));
  const response = normalizeTcgdexSet({ ...data, cards: verified.sort((a, b) => a.localId.localeCompare(b.localId, undefined, { numeric: true })) }, 'ja');
  response.warning = `${response.cards.length} 张卡牌已匹配来源目录与可用卡图。仅从可用卡池模拟抽取，不代表官方封入率。`;
  return response;
}

for (const pack of CURATED_PACKS) {
  for (const language of pack.languages) {
    const file = path.join(folder, `${language}-${pack.id}.json`);
    try {
      const saved = JSON.parse(await readFile(file, 'utf8'));
      if (saved.cards?.length && !process.argv.includes('--refresh')) {
        console.log(`${language} ${pack.id}: kept ${saved.cards.length} seeded cards`);
        continue;
      }
    } catch { /* Fetch a new seed below. */ }
    const response = language === 'ja' ? await japanese(pack.id) : await catalog.getSet(pack.id, language);
    if (!response.cards?.length) throw Error(`${language} ${pack.id}: no verified cards`);
    await writeFile(file, JSON.stringify({ ...response, generatedAt: new Date().toISOString() }, null, 2));
    console.log(`${language} ${pack.id}: saved ${response.cards.length}/${response.set.cardCount} cards`);
  }
}
