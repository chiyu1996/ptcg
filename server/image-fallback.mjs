import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const normalize=value=>String(value||'').normalize('NFKC').replace(/\s+/g,'');
const numberOf=card=>String(card.number||'').match(/^(\d+)\s*\/\s*\d+$/)?.[1]||(/^\d+$/.test(card.localId)?card.localId:undefined);
const sameNumber=(a,b)=>a!==undefined&&b!==undefined&&Number(a)===Number(b);
const officialImage=url=>/^https:\/\/(?:asia\.pokemon-card\.com\/tw\/card-img\/tw\d+\.png|www\.pokemon-card\.com\/assets\/images\/card_images\/[A-Za-z0-9_./-]+\.(?:jpg|png))$/.test(url||'');

// Resolve exact old URLs too: owned cards retain their original artwork URL in saves.
export function createArtworkFallback({seedDir=path.join(ROOT,'public/data'),cacheDir=path.join(ROOT,'.cache/catalog'),fetchImpl=globalThis.fetch,timeoutMs=12000,indexTtlMs=60000,retryMs=60000}={}){
 let index,loadedAt=0,indexLoading;const sets=new Map();
 async function loadIndex(){
  if(index&&Date.now()-loadedAt<indexTtlMs)return index;
  if(indexLoading)return indexLoading;
  indexLoading=(async()=>{
   const groups=new Map();
   for(const directory of new Set([seedDir,cacheDir])){
    let files;try{files=await readdir(directory);}catch{continue;}
    for(const file of files.filter(file=>/^(ja|zh-tw)-[A-Za-z0-9_.-]+\.json$/.test(file))){
     try{
      const record=JSON.parse(await readFile(path.join(directory,file),'utf8'));
      for(const card of (record.value||record).cards||[]){
       if(!['ja','zh-tw'].includes(card.language)||!/^[A-Za-z0-9][A-Za-z0-9_.-]{0,79}$/.test(card.setId)||!card.id||!numberOf(card))continue;
       const key=`${card.language}:${card.setId}:${Number(numberOf(card))}`;
       if(!groups.has(key))groups.set(key,new Map());
       groups.get(key).set(card.id,card);
      }
     }catch{}
    }
   }
   const next=new Map();
   for(const cards of groups.values()){
    // A shared number can represent different foil/art variants. Never guess which is pictured.
    if(cards.size!==1)continue;
    const [card]=cards.values();if(officialImage(card.image))next.set(card.image,card);
   }
   index=next;loadedAt=Date.now();return next;
  })();
  try{return await indexLoading;}finally{indexLoading=undefined;}
 }
 async function getSet(language,setId){
  const key=`${language}:${setId}`,prior=sets.get(key);
  if(prior&&Date.now()<prior.expires)return prior.pending;
  const record={expires:Infinity,pending:undefined};
  record.pending=(async()=>{
   try{
    const response=await fetchImpl(`https://api.tcgdex.net/v2/${language}/sets/${encodeURIComponent(setId)}`,{signal:AbortSignal.timeout(timeoutMs),headers:{Accept:'application/json'}});
    if(!response.ok)throw Error('Unavailable artwork catalog');
    const data=await response.json();
    if(data.id!==setId||!Array.isArray(data.cards))throw Error('Mismatched artwork catalog');
    record.expires=Date.now()+60*60*1000;return data.cards;
   }catch{record.expires=Date.now()+retryMs;return [];}
  })();sets.set(key,record);return record.pending;
 }
 return async input=>{
  if(!officialImage(input))return;
  const card=(await loadIndex()).get(input);if(!card)return;
  const cards=await getSet(card.language,card.setId);
  const matches=cards.filter(candidate=>sameNumber(candidate.localId,numberOf(card))&&normalize(candidate.name)===normalize(card.name));
  if(matches.length!==1)return;
  const match=matches[0];let asset;
  try{asset=new URL(match.image);}catch{return;}
  const parts=asset.pathname.split('/');
  if(asset.origin!=='https://assets.tcgdex.net'||asset.search||asset.hash||asset.username||asset.password||parts.length!==5||parts[1]!==card.language||parts[3]!==card.setId||!sameNumber(parts[4],numberOf(card)))return;
  return `${asset.href}/high.webp`;
 };
}
