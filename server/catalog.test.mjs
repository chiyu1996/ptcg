import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { parseOfficialSets, parseOfficialCardPage, parseOfficialCardDetail, parseJapaneseProducts, parseJapaneseCardDetail, normalizeTcgdexSet, createCatalogService } from './catalog.mjs';
import { createApp } from './index.mjs';

const indexHtml = `<a class="expansionLink" href="/tw/card-search/list/?expansionCodes=SV8a"><img src="/tw/card-img/products/sv8a.png"><h3 class="expansionTitle">高級擴充包「太晶慶典ex」</h3></a>`;
const page = (id, next='') => `<li class="card"><a href="/tw/card-search/detail/${id}/"><img data-original="https://asia.pokemon-card.com/tw/card-img/tw${id}.png"></a></li>${next}`;
const detail = (name='含羞苞',number='001/187') => `<title>${name} | 訓練家網站</title><span class="collectorNumber">${number}</span><section class="expansionLinkColumn"><a href="/tw/card-search/list/?expansionCodes=SV8a">太晶慶典ex</a></section>`;
const jsonResponse = value => new Response(JSON.stringify(value), {headers:{'content-type':'application/json'}});
const tset = {id:'SV8a',name:'テラスタルフェスex',cardCount:{total:2},cards:[{id:'SV8a-001',localId:'001',name:'スボミー',image:'https://assets.tcgdex.net/ja/SV/SV8a/001',rarity:'None'},{id:'SV8a-002',localId:'002',name:'リーフィア'}]};
const dirs = async () => { const root=await mkdtemp(path.join(tmpdir(),'ptcg-test-'));return {seedDir:root,cacheDir:path.join(root,'cache')}; };

test('official set parser preserves actual product identity and absolute imagery',()=>{
 const [set]=parseOfficialSets(indexHtml); assert.equal(set.id,'SV8a');assert.equal(set.language,'zh-tw');assert.match(set.name,/太晶慶典/);assert.equal(set.image,'https://asia.pokemon-card.com/tw/card-img/products/sv8a.png');
});
test('official card parser discovers the next pagination window and deduplicates ids',()=>{
 const parsed=parseOfficialCardPage(page('11526','<a href="?pageNo=6&amp;expansionCodes=SV8a">6</a>')+page('11526')); assert.equal(parsed.cards.length,1);assert.equal(parsed.cards[0].localId,'11526');assert.deepEqual(parsed.pages,[6]);
});
test('official details use the actual name, printed number and verified series',()=>{
 assert.deepEqual(parseOfficialCardDetail(detail()),{name:'含羞苞',number:'001/187',setId:'SV8a'});
});
test('TCGdex normalization preserves unknown rarity and only exposes image-backed cards',()=>{
 const data=normalizeTcgdexSet(tset,'ja');assert.equal(data.set.cardCount,2);assert.equal(data.cards.length,1);assert.equal(data.cards[0].image,'https://assets.tcgdex.net/ja/SV/SV8a/001/high.webp');assert.equal(data.cards[0].rarity,undefined);assert.equal(data.partial,true);assert.match(data.warning,/1/);
});
test('invalid language and set id reject before network access',async()=>{
 const service=createCatalogService({...await dirs(),fetchImpl:()=>{throw new Error('must not request')}});
 await assert.rejects(service.getSets('en'),{status:400});await assert.rejects(service.getSet('../secret','ja'),{status:400});
});
test('upstream failures without verified cache remain failures',async()=>{
 const service=createCatalogService({...await dirs(),fetchImpl:async()=>new Response('unavailable',{status:503})});
 await assert.rejects(service.getSets('ja'),{status:502});
});
test('concurrent requests share one upstream request and persisted cache survives service restart',async()=>{
 const locations=await dirs();let requests=0;const fetchImpl=async()=>{requests++;await new Promise(r=>setTimeout(r,10));return jsonResponse({...tset,cardCount:{total:1},cards:[tset.cards[0]]})};
 const service=createCatalogService({...locations,fetchImpl});const [a,b]=await Promise.all([service.getSet('SV8a','ja'),service.getSet('SV8a','ja')]);assert.deepEqual(a,b);assert.equal(requests,1);
 const restarted=createCatalogService({...locations,fetchImpl:async()=>{throw Error('offline')}});assert.equal((await restarted.getSet('SV8a','ja')).cards[0].name,'スボミー');
});
test('verified seeds return immediately with explicit cached provenance',async()=>{
 const locations=await dirs();await writeFile(path.join(locations.seedDir,'ja-SV8a.json'),JSON.stringify(normalizeTcgdexSet(tset,'ja')));
 const service=createCatalogService({...locations,fetchImpl:async()=>{throw Error('offline')}});const value=await service.getSet('SV8a','ja');assert.equal(value.stale,true);assert.match(value.source,/cache/);assert.equal(value.cards[0].name,'スボミー');
});
test('official traversal follows newly discovered pages and bounded details without number guessing',async()=>{
 let active=0,maxActive=0;const visited=[];const service=createCatalogService({...await dirs(),detailConcurrency:2,fetchImpl:async input=>{
 const url=new URL(input);visited.push(url.href);
 if(url.hostname==='api.tcgdex.net') return jsonResponse([]);
 if(url.pathname==='/tw/card-search/')return new Response(indexHtml);
 if(url.pathname.includes('/detail/')){active++;maxActive=Math.max(maxActive,active);await new Promise(r=>setTimeout(r,5));active--;return new Response(detail('含羞苞',url.pathname.includes('11526')?'001/187':'002/187'));}
 const n=url.searchParams.get('pageNo')||'1';return new Response(n==='1'?page('11526','<a href="?pageNo=2&amp;expansionCodes=SV8a">2</a>'):n==='2'?page('11527','<a href="?pageNo=3&amp;expansionCodes=SV8a">3</a>'):page('11528'));
 }});
 const result=await service.getSet('SV8a','zh-tw',{refresh:true});assert.equal(result.cards.length,3);assert.equal(result.cards[0].name,'含羞苞');assert.equal(result.cards[0].localId,'001');assert.ok(visited.some(x=>x.includes('pageNo=3')));assert.ok(maxActive<=2);assert.equal(result.cards[2].id,'official-tw-11528');
});
test('HTTP exposes health, validates input, and returns source failures as JSON',async t=>{
 const app=createApp({catalog:createCatalogService({...await dirs(),fetchImpl:async()=>new Response('',{status:503})})});const server=app.listen(0);t.after(()=>server.close());await new Promise(r=>server.once('listening',r));const base=`http://localhost:${server.address().port}`;
 assert.equal((await fetch(base+'/api/health')).status,200);assert.equal((await fetch(base+'/api/sets?lang=en')).status,400);const response=await fetch(base+'/api/sets?lang=ja');assert.equal(response.status,502);assert.match((await response.json()).error,/來源|upstream/i);
});

test('missing catalog backup returns JSON 404 before the SPA catch-all',async t=>{
 const app=createApp();const server=app.listen(0);t.after(()=>server.close());await new Promise(r=>server.once('listening',r));
 const response=await fetch(`http://localhost:${server.address().port}/data/ja-NO_SUCH_SET.json`);
 assert.equal(response.status,404);assert.match(response.headers.get('content-type'),/application\/json/);assert.equal(typeof (await response.json()).error,'string');
});

test('official set index traverses pagination so older series retain official product images',async()=>{
 const locations=await dirs();const service=createCatalogService({...locations,fetchImpl:async input=>{
  const url=new URL(input);if(url.hostname==='api.tcgdex.net')return jsonResponse([]);
  if(url.searchParams.get('pageNo')==='2')return new Response(indexHtml.replaceAll('SV8a','SV8').replaceAll('太晶慶典ex','超電突圍'));
  return new Response(indexHtml+'<a href="/tw/card-search/?pageNo=2">2</a>');
 }});
 const result=await service.getSets('zh-tw');assert.equal(result.sets.length,2);assert.ok(result.sets.find(s=>s.id==='SV8').image);
});

test('Japanese starter set exposes its verified official Japanese pack image',()=>{
 assert.equal(normalizeTcgdexSet(tset,'ja').set.image,'https://www.pokemon-card.com/ex/sv8a/assets/images/hero-pack.png');
 assert.equal(normalizeTcgdexSet(tset,'zh-tw').set.image,undefined);
});

test('official entries without usable image attributes never become fabricated image URLs',()=>{
 const data=parseOfficialCardPage('<li class="card"><a href="/tw/card-search/detail/11526/"><img src=""></a></li>');assert.equal(data.cards.length,0);
 const sets=parseOfficialSets('<a class="expansionLink" href="?expansionCodes=X"><h3 class="expansionTitle">Example</h3></a>');assert.equal(sets[0].image,undefined);
});

test('expired disk cache survives upstream failure with an explicit stale warning',async()=>{
 const locations=await dirs();const service=createCatalogService({...locations,fetchImpl:async()=>jsonResponse(tset)});await service.getSet('SV8a','ja');
 const restarted=createCatalogService({...locations,ttlMs:0,fetchImpl:async()=>new Response('',{status:503})});const result=await restarted.getSet('SV8a','ja');assert.equal(result.stale,true);assert.match(result.source,/stale cache/);assert.equal(result.cards.length,1);
});

test('mismatched official detail never supplies another series name or number',async()=>{
 const service=createCatalogService({...await dirs(),fetchImpl:async input=>{
  const url=new URL(input);if(url.hostname==='api.tcgdex.net')return jsonResponse([]);
  if(url.pathname==='/tw/card-search/')return new Response(indexHtml);
  if(url.pathname.includes('/detail/'))return new Response(detail('Wrong card','099/100').replace('expansionCodes=SV8a','expansionCodes=OTHER'));
  return new Response(page('11526'));
 }});
 const result=await service.getSet('SV8a','zh-tw');assert.equal(result.partial,true);assert.equal(result.cards[0].localId,'11526');assert.equal(result.cards[0].number,undefined);assert.notEqual(result.cards[0].name,'Wrong card');
});

const jaProductHtml = `<script>PTC.master = {list:[{name:"pg",value:"955",group:"group-item-name",label:"拡張パック「ストームエメラルダ」"},{name:"pg",value:"999",group:"group-item-name",label:"プレミアムボックス「ストームエメラルダ」"}]}</script>`;
const jaDetail = (n='001',code='M6') => `<h1 class="Heading1">ヘラクロス</h1><div class="LeftBox"><img class="fit" src="/assets/images/card_images/large/${code}/050339_P_HERAKUROSU.jpg"><div class="subtext"><img class="img-regulation" alt="${code}"> ${n}&nbsp;/&nbsp;076 <img src="/assets/images/card/rarity/ic_rare_c_c.gif"></div></div>`;

test('Japanese product matching canonicalizes combining kana and excludes unrelated premium products',()=>{
 const products=parseJapaneseProducts(jaProductHtml);assert.equal(products.find(p=>p.productId==='955').name,'ストームエメラルダ');assert.equal(products.length,1);
});
test('Japanese details preserve official expansion, collector number, Japanese name, full image and rarity',()=>{
 const detail=parseJapaneseCardDetail(jaDetail());assert.equal(detail.setId,'M6');assert.equal(detail.number,'001/076');assert.equal(detail.name,'ヘラクロス');assert.equal(detail.rarity,'C');assert.equal(detail.image,'https://www.pokemon-card.com/assets/images/card_images/large/M6/050339_P_HERAKUROSU.jpg');
});
test('Japanese missing-image fallback traverses all official pages and rejects unrelated expansion cards',async()=>{
 const pages=[];let active=0,maxActive=0;
 const service=createCatalogService({...await dirs(),detailConcurrency:2,fetchImpl:async input=>{
  const url=new URL(input);
  if(url.hostname==='api.tcgdex.net')return jsonResponse({id:'M6',name:'ストームエメラルダ',cardCount:{total:2},cards:[{id:'M6-001',localId:'001',name:'ヘラクロス'},{id:'M6-002',localId:'002',name:'ヘラクロス'}]});
  if(url.pathname.endsWith('/index.php'))return new Response(jaProductHtml);
  if(url.pathname.includes('resultAPI.php')){assert.equal(url.searchParams.get('pg'),'955');assert.equal(url.searchParams.get('regulation'),'all');const page=Number(url.searchParams.get('page'));pages.push(page);return jsonResponse({result:1,maxPage:2,hitCnt:3,cardList:page===1?[{cardID:'50339',cardThumbFile:'/assets/images/card_images/large/M6/a.jpg',cardNameAltText:'ヘラクロス'},{cardID:'999',cardThumbFile:'/assets/images/card_images/large/OTHER/x.jpg',cardNameAltText:'Other'}]:[{cardID:'50340',cardThumbFile:'/assets/images/card_images/large/M6/b.jpg',cardNameAltText:'ヘラクロス'}]});}
  active++;maxActive=Math.max(maxActive,active);await new Promise(r=>setTimeout(r,5));active--;return new Response(jaDetail(url.pathname.includes('50340')?'002':'001'));
 }});
 const result=await service.getSet('M6','ja');assert.equal(result.cards.length,2);assert.deepEqual(pages,[1,2]);assert.equal(result.cards[0].id,'M6-001');assert.equal(result.cards[1].localId,'002');assert.ok(maxActive<=2);assert.match(result.source,/Japan official/);assert.ok(result.cards.every(card=>card.setId==='M6'));
});
test('seed first response schedules one deduplicated refresh, then serves and persists fresh data',{timeout:3000},async()=>{
 const locations=await dirs();await writeFile(path.join(locations.seedDir,'sets-ja.json'),JSON.stringify({sets:[{id:'OLD'}],source:'TCGdex'}));
 let calls=0,release,notifyStarted;const ready=new Promise(r=>release=r);const started=new Promise(r=>notifyStarted=r);const service=createCatalogService({...locations,fetchImpl:async()=>{calls++;notifyStarted();await ready;return jsonResponse([{id:'NEW',name:'New',cardCount:1}]);}});
 assert.equal((await service.getSets('ja')).sets[0].id,'OLD');await started;assert.equal(calls,1);release();assert.equal((await service.getSets('ja',{refresh:true})).sets[0].id,'NEW');assert.equal((await service.getSets('ja')).sets[0].id,'NEW');
 const restarted=createCatalogService({...locations,fetchImpl:async()=>{throw Error('offline')}});assert.equal((await restarted.getSets('ja')).sets[0].id,'NEW');
});
test('HTTP refresh option reaches catalog for explicit user retry',async t=>{
 let options;const app=createApp({catalog:{getSets:async(_lang,value)=>{options=value;return {sets:[],source:'test'}}}});const server=app.listen(0);t.after(()=>server.close());await new Promise(r=>server.once('listening',r));await fetch(`http://localhost:${server.address().port}/api/sets?lang=ja&refresh=1`);assert.equal(options.refresh,true);
});

test('partial refresh cannot replace a more complete verified seed pool',async()=>{
 const locations=await dirs();const full=normalizeTcgdexSet({...tset,cardCount:{total:2},cards:[tset.cards[0],{...tset.cards[0],id:'SV8a-002',localId:'002'}]},'ja');await writeFile(path.join(locations.seedDir,'ja-SV8a.json'),JSON.stringify(full));
 const service=createCatalogService({...locations,fetchImpl:async input=>new URL(input).hostname==='api.tcgdex.net'?jsonResponse(tset):new Response('',{status:503})});const result=await service.getSet('SV8a','ja',{refresh:true});assert.equal(result.cards.length,2);assert.equal(result.stale,true);assert.match(result.warning,/快取/);
});

test('empty Japanese catalog never returns a successful playable pool when both image sources fail',async()=>{
 const service=createCatalogService({...await dirs(),fetchImpl:async input=>new URL(input).hostname==='api.tcgdex.net'?jsonResponse({id:'M5',name:'アビスアイ',cardCount:{total:118},cards:[]}):new Response('',{status:503})});await assert.rejects(service.getSet('M5','ja'),{status:502});
});

test('partial index refresh merges verified older series, keeps fresh metadata, and retries on a short TTL',async()=>{
 const locations=await dirs();await writeFile(path.join(locations.seedDir,'sets-zh-tw.json'),JSON.stringify({sets:[{id:'NEW',name:'Old name',language:'zh-tw',cardCount:10,source:'verified'},{id:'OLD',name:'Older series',language:'zh-tw',cardCount:20,source:'verified'}],source:'verified seed'}));
 let phase='partial',requests=0;
 const fetchImpl=async input=>{requests++;const url=new URL(input);if(phase==='healthy'&&url.hostname==='api.tcgdex.net')return jsonResponse([{id:'NEW',name:'Fresh name',cardCount:{total:10}},{id:'OLD',name:'Older series',cardCount:{total:20}}]);if(url.hostname==='api.tcgdex.net'||url.searchParams.has('pageNo'))return new Response('',{status:503});return new Response(indexHtml.replaceAll('SV8a','NEW').replace('高級擴充包「太晶慶典ex」','Fresh name')+(phase==='partial'?'<a href="?pageNo=2">2</a>':''));};
 const service=createCatalogService({...locations,fetchImpl,ttlMs:1000,retryMs:20});
 const result=await service.getSets('zh-tw',{refresh:true});assert.deepEqual(result.sets.map(set=>set.id).sort(),['NEW','OLD']);assert.equal(result.sets.find(set=>set.id==='NEW').name,'Fresh name');assert.equal(result.sets.find(set=>set.id==='NEW').cardCount,10);assert.equal(result.partial,true);assert.equal(result.stale,true);assert.match(result.warning,/快取/);
 const restarted=createCatalogService({...locations,fetchImpl:async()=>{throw Error('offline')},ttlMs:1000});assert.equal((await restarted.getSets('zh-tw')).sets.length,2);
 const before=requests;phase='healthy';await new Promise(resolve=>setTimeout(resolve,30));await service.getSets('zh-tw');const recovered=await service.getSets('zh-tw',{refresh:true});assert.ok(requests>before);assert.equal(recovered.partial,false);assert.equal(recovered.sets.length,2);
});
