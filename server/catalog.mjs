import { load } from 'cheerio';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OFFICIAL = 'https://asia.pokemon-card.com';
const JAPAN = 'https://www.pokemon-card.com';
const TCGDEX = 'https://api.tcgdex.net/v2';
const clean = value => String(value || '').replace(/\s+/g, ' ').trim();
const absolute = value => { if(!clean(value))return undefined;try { const url = new URL(value, OFFICIAL); return /^https?:$/.test(url.protocol) ? url.href.replace(/^http:/,'https:') : undefined; } catch { return undefined; } };
const failure = (message, status=502) => Object.assign(new Error(message), {status});
const validLanguage = lang => { if (!['ja','zh-tw'].includes(lang)) throw failure('只支援日文與繁體中文卡牌。',400); };
const validId = id => { if (typeof id !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_.-]{0,79}$/.test(id)) throw failure('系列編號無效。',400); };
const imageUrl = image => image ? (/\.(webp|png|jpe?g)(\?|$)/i.test(image) ? image : `${image}/high.webp`) : undefined;

export function parseOfficialSets(html) {
 const $=load(html); const sets=new Map();
 $('a.expansionLink').each((_,element)=>{
  const node=$(element);const url=new URL(node.attr('href')||'',OFFICIAL);const id=url.searchParams.get('expansionCodes');
  if(!id || !/^[A-Za-z0-9_.-]+$/.test(id))return;
  const name=clean(node.find('.expansionTitle').text());if(!name)return;
  sets.set(id,{id,name,language:'zh-tw',cardCount:0,image:absolute(node.find('img').attr('src')),source:'Pokémon Taiwan official'});
 });return [...sets.values()];
}

export function parseOfficialCardPage(html) {
 const $=load(html);const cards=new Map();const pages=new Set();
 $('li.card a[href*="/detail/"]').each((_,element)=>{
  const node=$(element);const detailUrl=absolute(node.attr('href'));const id=detailUrl?.match(/\/detail\/(\d+)\//)?.[1];
  const image=absolute(node.find('img').attr('data-original')||node.find('img').attr('src'));
  if(id&&image)cards.set(id,{id:`official-tw-${id}`,localId:id,name:clean(node.find('img').attr('alt'))||`卡牌 ${id}`,image,detailUrl});
 });
 $('a[href*="pageNo="]').each((_,element)=>{const page=Number(new URL($(element).attr('href'),OFFICIAL).searchParams.get('pageNo'));if(page>0&&page<=1000)pages.add(page)});
 return {cards:[...cards.values()],pages:[...pages].sort((a,b)=>a-b)};
}

export function parseOfficialCardDetail(html) {
 const $=load(html);const name=clean($('title').text().split('|')[0]);
 const number=clean($('.collectorNumber').first().text());const href=$('.expansionLinkColumn a[href*="expansionCodes="]').first().attr('href');
 const setId=href?new URL(href,OFFICIAL).searchParams.get('expansionCodes'):undefined;
 return {name, ...(number?{number}:{}),...(setId?{setId}:{})};
}

const canonicalName = value => clean(value).normalize('NFKC').normalize('NFC').replace(/\s+/g,'');
export function parseJapaneseProducts(html) {
 const products=[];
 // Read literal product metadata published by the official search UI; never execute upstream scripts.
 const expression=/\{\s*name:\s*["']pg["']\s*,\s*value:\s*["']([^"']+)["']\s*,\s*group:\s*["']group-item-name["']\s*,\s*label:\s*["']([^"']+)["']\s*\}/g;
 for(const match of html.matchAll(expression)){
  const label=clean(match[2]).normalize('NFC');
  if(!/^(?:拡張パック|強化拡張パック|ハイクラスパック)\s*[「『]/u.test(label))continue;
  const name=label.match(/[「『]([^」』]+)[」』]/u)?.[1];if(name)products.push({productId:match[1],name:canonicalName(name),label});
 }
 return products;
}

export function parseJapaneseCardDetail(html) {
 const $=load(html),box=$('.LeftBox'),subtext=box.find('.subtext').first();
 const name=clean($('h1.Heading1').first().text());
 const setId=clean(subtext.find('img.img-regulation').attr('alt'));
 const number=clean(subtext.text()).match(/(\d+)\s*\/\s*(\d+)/);
 const imagePath=box.find('img.fit').first().attr('src');
 const rarityFile=subtext.find('img[src*="/rarity/"]').attr('src')||'';
 const code=rarityFile.match(/ic_rare_(?:[a-z]+_)?([a-z]+)\.gif/i)?.[1]?.toUpperCase();
 const rarity=['C','U','UC','R','RR','RRR','SR','SAR','AR','UR','HR','S','SSR','CHR','CSR','ACE','TR','MUR','MA','BWR'].includes(code)?code:undefined;
 return {name,setId,...(number?{number:`${number[1]}/${number[2]}`,localId:number[1]}:{}),...(imagePath?{image:new URL(imagePath,JAPAN).href}:{}),...(rarity?{rarity}:{})};
}

function normalizeSet(item,language) {
 const image=language==='ja'&&item.id==='SV8a'?'https://www.pokemon-card.com/ex/sv8a/assets/images/hero-pack.png':undefined;
 return {id:item.id,name:item.name||item.id,language,cardCount:Number(item.cardCount?.total??item.cardCount??0),...(item.releaseDate?{releaseDate:item.releaseDate}:{}),...(item.logo?{logo:imageUrl(item.logo)}:{}),...(image?{image}:{}),source:'TCGdex'};
}

export function normalizeTcgdexSet(data,language) {
 const set=normalizeSet(data,language);
 const available=(data.cards||[]).filter(card=>card.image);
 const cards=available.map(card=>({id:card.id,localId:card.localId||card.id,name:card.name||card.id,image:imageUrl(card.image),setId:set.id,setName:set.name,language,...(card.rarity&&card.rarity!=='None'?{rarity:card.rarity}:{}),number:card.localId||card.id,source:'TCGdex'}));
 const missing=Math.max(0,set.cardCount-cards.length);
 return {set,cards,source:'TCGdex',partial:missing>0,...(missing?{warning:`TCGdex 此系列有 ${missing} 張卡牌缺少可用圖像；僅 ${cards.length} 張進入模擬卡池。`}:{warning:'稀有度缺漏的卡牌標示為未知；模擬抽取不代表官方封入率。'})};
}

async function mapLimit(items,limit,fn) {
 const output=new Array(items.length);let position=0;
 await Promise.all(Array.from({length:Math.min(items.length,limit)},async()=>{while(position<items.length){const i=position++;output[i]=await fn(items[i],i)}}));return output;
}

export function createCatalogService({fetchImpl=globalThis.fetch, seedDir=path.join(ROOT,'public/data'),cacheDir=path.join(ROOT,'.cache/catalog'),ttlMs=24*60*60*1000,timeoutMs=12000,detailConcurrency=6,maxPages=100,retryMs=60000}={}) {
 const memory=new Map();const inflight=new Map();const scheduled=new Set();
 function scheduleRefresh(key,loader){
  if(scheduled.has(key))return;scheduled.add(key);
  setTimeout(()=>{scheduled.delete(key);cached(key,loader,true).catch(()=>{});},0).unref();
 }
 async function request(url,type='json') {
  try {const response=await fetchImpl(url,{signal:AbortSignal.timeout(timeoutMs),headers:{'User-Agent':'PTCG-Card-Shop/1.0 (catalog research)','Accept':type==='json'?'application/json':'text/html'}});if(!response.ok)throw Error(`HTTP ${response.status}`);return type==='json'?await response.json():await response.text();}
  catch(error){throw failure(`卡牌來源暫時無法連線（${new URL(url).hostname}）：${error.message}`);}
 }
 async function cached(key,loader,refresh=false) {
  if(!refresh&&memory.has(key)&&Date.now()-memory.get(key).time<ttlMs)return memory.get(key).value;
  if(inflight.has(key))return inflight.get(key);
  const pending=(async()=>{
   let stored;try{stored=JSON.parse(await readFile(path.join(cacheDir,key+'.json'),'utf8'));}catch{}
   if(Array.isArray(stored?.value?.cards)&&!stored.value.cards.length)stored=undefined;
   if(!refresh&&stored&&Date.now()-stored.time<ttlMs){memory.set(key,stored);return stored.value;}
   let seed;try{seed=JSON.parse(await readFile(path.join(seedDir,key+'.json'),'utf8'));}catch{}
   if(Array.isArray(seed?.cards)&&!seed.cards.length)seed=undefined;
   if(!refresh&&(stored?.value||seed)){
    const previous=stored?.value||seed;const value={...previous,stale:true,source:`${previous.source} · ${stored?'stale':'verified seed'} cache`};
    memory.set(key,{time:Date.now()-ttlMs+Math.min(ttlMs,retryMs),value});scheduleRefresh(key,loader);return value;
   }
   try {
    const value=await loader();const previous=stored?.value||seed;
    if(value.partial&&Array.isArray(value.sets)){
     const priorSets=[...(seed?.sets||[]),...(stored?.value?.sets||[])];
     const merged=new Map(priorSets.map(set=>[set.id,set]));
     for(const set of value.sets){const prior=merged.get(set.id);merged.set(set.id,{...prior,...set,cardCount:set.cardCount||prior?.cardCount||0});}
     const preserved={...value,sets:[...merged.values()],...(priorSets.length?{stale:true,source:`${value.source} + verified cache`,warning:`${value.warning||''} 部分系列沿用已驗證快取，稍後會重試來源。`}:{})};
     const record={time:Date.now()-ttlMs+Math.min(ttlMs,retryMs),value:preserved};
     memory.set(key,record);await mkdir(cacheDir,{recursive:true});await writeFile(path.join(cacheDir,key+'.json'),JSON.stringify(record));return preserved;
    }
    if(value.partial&&Array.isArray(value.cards)&&Array.isArray(previous?.cards)&&value.cards.length<previous.cards.length){
     const preserved={...previous,stale:true,source:`${previous.source} · stale cache`,warning:`${previous.warning||''} 本次來源僅取得 ${value.cards.length} 張卡牌，保留較完整的已驗證快取。`};
     memory.set(key,{time:Date.now()-ttlMs+Math.min(ttlMs,retryMs),value:preserved});return preserved;
    }
    const record={time:Date.now(),value};memory.set(key,record);await mkdir(cacheDir,{recursive:true});await writeFile(path.join(cacheDir,key+'.json'),JSON.stringify(record));return value;
   }
   catch(error){const previous=stored?.value||seed;if(previous){const value={...previous,stale:true,source:`${previous.source} · stale cache`,warning:[previous.warning,'上游暫時無法連線，顯示已驗證快取。'].filter(Boolean).join(' ')};memory.set(key,{time:Date.now()-ttlMs+Math.min(ttlMs,retryMs),value});return value;}throw error;}
  })();inflight.set(key,pending);try{return await pending;}finally{inflight.delete(key);}
 }
 async function getSets(language='zh-tw', {refresh=false}={}) {
  validLanguage(language);return cached(`sets-${language}`,async()=>{
   if(language==='ja') {const data=await request(`${TCGDEX}/ja/sets`);if(!Array.isArray(data)||!data.length)throw failure('日文系列來源沒有可用目錄。');return {sets:data.map(item=>normalizeSet(item,language)),source:'TCGdex'};}
   const officialIndex=async()=>{
    const queue=[1],visited=new Set(),sets=new Map();let partial=false;
    while(queue.length){
     const batch=queue.splice(0,4).filter(n=>!visited.has(n));if(!batch.length)continue;
     if(visited.size+batch.length>maxPages){partial=true;break;}
     batch.forEach(n=>visited.add(n));
     const results=await Promise.allSettled(batch.map(n=>request(`${OFFICIAL}/tw/card-search/${n===1?'':`?pageNo=${n}`}`,'text')));
     for(const result of results){
      if(result.status==='rejected'){partial=true;continue;}
      parseOfficialSets(result.value).forEach(set=>sets.set(set.id,set));
      for(const n of parseOfficialCardPage(result.value).pages)if(!visited.has(n)&&!queue.includes(n))queue.push(n);
     }
    }
    if(!sets.size)throw failure('官方系列目錄暫時無法讀取。');
    return {sets:[...sets.values()],partial};
   };
   const [official,tcg]=await Promise.allSettled([officialIndex(),request(`${TCGDEX}/zh-tw/sets`)]);
   const tcgSets=tcg.status==='fulfilled'&&Array.isArray(tcg.value)?tcg.value.map(item=>normalizeSet(item,language)):[];
   const officialSets=official.status==='fulfilled'?official.value.sets:[];
   if(!tcgSets.length&&!officialSets.length)throw failure('繁體中文系列來源暫時沒有可用目錄。');
   const byId=new Map(tcgSets.map(set=>[set.id,set]));for(const set of officialSets)byId.set(set.id,{...byId.get(set.id),...set,cardCount:byId.get(set.id)?.cardCount||0});
   const partial=official.status==='rejected'||Boolean(official.value?.partial)||!tcgSets.length;
   const source=[officialSets.length?'Pokémon Taiwan official':undefined,tcgSets.length?'TCGdex':undefined].filter(Boolean).join(' + ');
   return {sets:[...byId.values()],source,partial,...(partial?{warning:'部分系列目錄來源暫時無法連線，目前顯示已取得的系列資料。'}:{})};
  },refresh);
 }
 async function officialSet(id) {
  const index=await getSets('zh-tw');const set=index.sets.find(set=>set.id===id);if(!set)throw failure('找不到此繁體中文系列。',404);
  const pendingPages=[1];const visited=new Set();const cardsById=new Map();let truncated=false;
  while(pendingPages.length){
   const batch=pendingPages.splice(0,4).filter(n=>!visited.has(n));if(!batch.length)continue;
   if(visited.size+batch.length>maxPages){truncated=true;break;}
   for(const n of batch)visited.add(n);
   const results=await Promise.allSettled(batch.map(n=>request(`${OFFICIAL}/tw/card-search/list/?expansionCodes=${encodeURIComponent(id)}&pageNo=${n}`,'text')));
   for(const result of results){if(result.status==='rejected'){if(!cardsById.size)throw result.reason;truncated=true;continue;}const page=parseOfficialCardPage(result.value);for(const card of page.cards)cardsById.set(card.id,card);for(const n of page.pages)if(!visited.has(n)&&!pendingPages.includes(n))pendingPages.push(n);}
  }
  if(!cardsById.size)throw failure('官方此系列目前沒有可讀取的卡圖。',404);
  let missingDetails=0;
  const cards=await mapLimit([...cardsById.values()],Math.max(1,Math.min(12,detailConcurrency)),async card=>{
   const {detailUrl,...base}=card;
   try {const details=await cached(`detail-tw-${card.localId}`,async()=>parseOfficialCardDetail(await request(detailUrl,'text')));
    if(details.setId!==id||!details.name||!details.number){missingDetails++;return {...base,setId:id,setName:set.name,language:'zh-tw',source:'Pokémon Taiwan official'};}
    return {...base,name:details.name,number:details.number,localId:details.number.split('/')[0],setId:id,setName:set.name,language:'zh-tw',source:'Pokémon Taiwan official'};
   }catch{missingDetails++;return {...base,setId:id,setName:set.name,language:'zh-tw',source:'Pokémon Taiwan official'};}
  });
  return {set:{...set,cardCount:Math.max(set.cardCount,cards.length)},cards,source:'Pokémon Taiwan official',partial:truncated||missingDetails>0,warning:[truncated?'部分分頁無法載入，卡池可能不完整。':'',missingDetails?`${missingDetails} 張卡牌詳情無法取得，保留官方卡牌 ID。`:'','官方圖鑑可能含平行版卡圖；稀有度未提供，模擬抽取不代表官方封入率。'].filter(Boolean).join(' ')};
 }
 async function japaneseSet(data,normalized) {
  const id=data.id;
  const productMetadata=await cached('products-ja',async()=>({products:parseJapaneseProducts(await request(`${JAPAN}/card-search/index.php`,'text')),source:'Pokémon Japan official'}));
  const product=productMetadata.products.find(item=>item.name===canonicalName(data.name));
  if(!product)throw failure('官方日文目錄沒有可確認對應的商品，保留原始來源。');
  const pageUrl=n=>`${JAPAN}/card-search/resultAPI.php?pg=${encodeURIComponent(product.productId)}&regulation=all&page=${n}`;
  const first=await request(pageUrl(1));
  if(first.result!==1||!Array.isArray(first.cardList)||!first.cardList.length)throw failure('官方日文卡牌結果暫時無法讀取。');
  const pageCount=Math.max(1,Number(first.maxPage)||1),limit=Math.min(pageCount,maxPages);
  let partial=pageCount>maxPages;
  const pages=await mapLimit(Array.from({length:limit-1},(_,i)=>i+2),4,async n=>{
   try{const value=await request(pageUrl(n));if(value.result!==1||!Array.isArray(value.cardList))throw Error('Invalid page');return value.cardList;}catch{partial=true;return [];}
  });
  const candidates=new Map();
  for(const item of [first.cardList,...pages].flat()){
   const image=item.cardThumbFile?new URL(item.cardThumbFile,JAPAN).href:undefined;
   const imageSet=image?.match(/\/card_images\/large\/([^/]+)\//)?.[1];
   // The official API product filter may include shared cards. Verify the actual printed expansion too.
   if(!/^\d+$/.test(String(item.cardID))||imageSet?.toLowerCase()!==id.toLowerCase())continue;
   candidates.set(String(item.cardID),{id:`official-ja-${item.cardID}`,localId:String(item.cardID),name:clean(item.cardNameAltText||item.cardNameViewText)||String(item.cardID),image});
  }
  let missingDetails=0;
  const details=await mapLimit([...candidates.values()],Math.max(1,Math.min(12,detailConcurrency)),async card=>{
   try{
    const detail=await cached(`detail-ja-${card.localId}`,async()=>parseJapaneseCardDetail(await request(`${JAPAN}/card-search/details.php/card/${card.localId}/regu/all`,'text')));
    if(detail.setId?.toLowerCase()!==id.toLowerCase())return undefined;
    if(!detail.name||!detail.number||!detail.image){missingDetails++;return {...card,setId:id,setName:data.name,language:'ja',source:'Pokémon Japan official'};}
    return {...card,...detail,setId:id,setName:data.name,language:'ja',source:'Pokémon Japan official'};
   }catch{missingDetails++;return {...card,setId:id,setName:data.name,language:'ja',source:'Pokémon Japan official'};}
  });
  const merged=new Map(normalized.cards.map(card=>[card.id,card]));const matched=new Set();
  for(const card of details.filter(Boolean)){
   // Without a printed number we cannot safely merge an official image into an existing pool.
   if(!card.number&&normalized.cards.length)continue;
   const existing=(data.cards||[]).find(item=>item.localId===card.localId&&!matched.has(item.id));
   if(existing){matched.add(existing.id);merged.set(existing.id,{...card,id:existing.id});}else merged.set(card.id,card);
  }
  if(!merged.size)throw failure('官方日文商品沒有可確認同系列的卡牌。');
  const cards=[...merged.values()].sort((a,b)=>String(a.localId).localeCompare(String(b.localId),undefined,{numeric:true}));
  const missing=Math.max(0,normalized.set.cardCount-cards.length);
  partial=partial||missingDetails>0||missing>0;
  return {set:{...normalized.set,cardCount:Math.max(normalized.set.cardCount,cards.length),source:'TCGdex + Pokémon Japan official'},cards,source:'TCGdex + Pokémon Japan official',partial,warning:[missing?`官方目前可確認 ${cards.length} 張圖像，TCGdex 目錄另有 ${missing} 張尚未對應。`:'',missingDetails?`${missingDetails} 張官方卡牌詳情暫缺，保留官方 ID。`:'',partial?'目前卡池為已取得並確認同系列的卡牌。':'','官方資料僅提供卡牌內容；模擬抽取不代表官方封入率。'].filter(Boolean).join(' ')};
 }
 async function getSet(id,language='zh-tw',{refresh=false}={}) {
  validLanguage(language);validId(id);return cached(`${language}-${id}`,async()=>{
   if(language==='zh-tw') {
    try{return await officialSet(id);}catch(officialError){
     try{const data=normalizeTcgdexSet(await request(`${TCGDEX}/${language}/sets/${encodeURIComponent(id)}`),language);if(!data.cards.length)throw officialError;return {...data,warning:`官方卡庫暫時無法載入，使用 TCGdex。 ${data.warning||''}`};}catch{throw officialError;}
    }
   }
   const data=await request(`${TCGDEX}/${language}/sets/${encodeURIComponent(id)}`);
   if(!data?.id||!Array.isArray(data.cards))throw failure('系列資料格式不完整。');
   const normalized=normalizeTcgdexSet(data,language);
   if(normalized.partial||!normalized.cards.length){
    try{return await japaneseSet(data,normalized);}catch(error){if(!normalized.cards.length)throw failure(`此日文系列暫無可用卡圖，官方來源目前無法載入。${error.message}`);return {...normalized,partial:true,warning:`${normalized.warning||''} 官方日文補充暫時無法完成：${error.message}`};}
   }
   return normalized;
  },refresh);
 }
 return {getSets,getSet};
}
