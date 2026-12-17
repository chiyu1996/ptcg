import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const productsUrl = 'https://tcgcsv.com/tcgplayer/85/23637/products';
const metadataUrl = 'https://api.tcgdex.net/v2/ja/sets/S6a';

async function json(url) {
  const response = await fetch(url, { headers: { 'User-Agent': 'PokeMart-LocalSimulator/1.0.0' }, signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw Error(`${response.status}: ${url}`);
  return response.json();
}

// TCGdex's S6a metadata currently omits cards. Use the Japanese catalog's printed
// numbers to match Japanese artwork; retain its English names without inventing translations.
export async function seedJapaneseEevee() {
  const cacheFile = path.join(root, '.cache/market-research/s6a-products.json');
  const [metadata, products] = await Promise.all([
    json(metadataUrl),
    readFile(cacheFile, 'utf8').then(JSON.parse).catch(() => json(productsUrl)),
  ]);
  if (metadata.id !== 'S6a' || metadata.serie?.id !== 'S' || !products.success) throw Error('S6a: unexpected source metadata');
  const entries = new Map();
  for (const product of products.results) {
    const fields = Object.fromEntries((product.extendedData ?? []).map(e => [e.name, e.value]));
    if (product.categoryId !== 85 || product.groupId !== 23637 || !/^\d{3}\/069$/.test(fields.Number ?? '')) continue;
    const localId = fields.Number.split('/')[0];
    if (entries.has(localId)) throw Error(`S6a: ambiguous printed number ${localId}`);
    entries.set(localId, {
      id: `S6a-${localId}`, localId, number: fields.Number, name: product.name,
      image: `https://assets.tcgdex.net/ja/S/S6a/${localId}/high.webp`,
      setId: 'S6a', setName: metadata.name, language: 'ja', rarity: fields.Rarity,
      source: 'TCGplayer Japan catalog + TCGdex artwork',
    });
  }
  let cursor = 0;
  const candidates = [...entries.values()], verified = [], missing = [];
  await Promise.all(Array.from({ length: 2 }, async () => {
    while (cursor < candidates.length) {
      const card = candidates[cursor++];
      let available = false;
      for (let attempt = 0; attempt < 3 && !available; attempt++) {
        if (attempt) await new Promise(r => setTimeout(r, 700 * attempt));
        try {
          const response = await fetch(card.image, { method: 'HEAD', signal: AbortSignal.timeout(12000) });
          available = response.ok && /^image\//.test(response.headers.get('content-type') ?? '') && Number(response.headers.get('content-length')) > 1000;
          if (response.status === 404) break;
        } catch { /* Retry a transient CDN failure once. */ }
      }
      (available ? verified : missing).push(card);
    }
  }));
  if (!verified.length) throw Error('S6a: no verified Japanese artwork');
  const response = {
    set: { id: 'S6a', name: metadata.name, language: 'ja', cardCount: candidates.length, releaseDate: metadata.releaseDate, source: 'TCGplayer Japan catalog + TCGdex' },
    cards: verified.sort((a, b) => a.localId.localeCompare(b.localId)),
    source: 'TCGplayer Japan catalog + TCGdex artwork', partial: verified.length < candidates.length,
    warning: `日版目录 ${candidates.length} 张，已验证 ${verified.length} 张日文卡图。卡名沿用来源英文名称；仅从可用卡池模拟抽取，不代表官方封入率。`,
    sources: { catalog: productsUrl, metadata: metadataUrl }, generatedAt: new Date().toISOString(),
  };
  const folder = path.join(root, 'public/data');
  await mkdir(folder, { recursive: true });
  await writeFile(path.join(folder, 'ja-S6a.json'), JSON.stringify(response, null, 2));
  console.log(`ja S6a: verified ${verified.length}/${candidates.length}; excluded ${missing.map(c => c.localId).join(', ') || 'none'}`);
  return response;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await seedJapaneseEevee();
