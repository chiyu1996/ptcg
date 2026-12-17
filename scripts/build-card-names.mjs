import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const sources={species:'https://cdn.jsdelivr.net/gh/PokeAPI/pokeapi@master/data/v2/csv/pokemon_species_names.csv',ja:'https://api.tcgdex.net/v2/ja/cards',tw:'https://api.tcgdex.net/v2/zh-tw/cards'};
const directory=process.argv[2];
const input=async(key,filename)=>directory?readFile(path.join(directory,filename),'utf8'):fetch(sources[key],{signal:AbortSignal.timeout(60000)}).then(r=>{if(!r.ok)throw Error(`Source ${key}: HTTP ${r.status}`);return r.text()});
const [csv,jaRaw,twRaw]=await Promise.all([input('species','search-pokemonNames.txt'),input('ja','final-jaNames.txt'),input('tw','search-twCards.txt')]);
const speciesById=new Map();
for(const row of csv.split(/\r?\n/).slice(1)){
 const [id,language,name]=row.split(',');if(!['1','4','11'].includes(language)||!name)continue;
 if(!speciesById.has(id))speciesById.set(id,{});speciesById.get(id)[language]=name.replace(/^"|"$/g,'');
}
const species={};for(const names of speciesById.values())if(names['4'])for(const language of ['1','11'])if(names[language])species[names[language]]=names['4'];
const ja=JSON.parse(jaRaw),tw=JSON.parse(twRaw),byId=new Map(tw.map(card=>[card.id,card]));
const trim=name=>name.normalize('NFKC').replace(/\s+/g,'');
const strip=name=>trim(name).replace(/(?:ex|EX|GX|VMAX|VSTAR|V|BREAK|◇|☆|δ)$/,'');
const audit=new Map();
for(const card of ja){
 const translated=byId.get(card.id);if(!translated)continue;
 const set=card.id.slice(0,card.id.lastIndexOf('-'));if(!audit.has(set))audit.set(set,{matches:0,mismatches:0});
 const expected=species[strip(card.name)];
 if(expected){if(trim(expected)===strip(translated.name))audit.get(set).matches++;else audit.get(set).mismatches++;}
}
const pairs=new Map();let acceptedPairs=0;
for(const card of ja){
 const translated=byId.get(card.id),set=card.id.slice(0,card.id.lastIndexOf('-')),check=audit.get(set);
 // IDs alone are not a safe language join: some regional sets reorder cards.
 if(!translated||!check||check.matches<5||check.mismatches)continue;
 const key=trim(card.name);if(!pairs.has(key))pairs.set(key,new Set());pairs.get(key).add(translated.name);acceptedPairs++;
}
const names=Object.fromEntries([...pairs].filter(([,values])=>values.size===1).map(([name,values])=>[name,[...values][0]]));
const value={sources,generatedAt:new Date().toISOString(),acceptedPairs,alignedSets:[...audit].filter(([,v])=>v.matches>=5&&!v.mismatches).map(([key])=>key),names,species};
await mkdir(path.join(root,'src/data'),{recursive:true});await writeFile(path.join(root,'src/data/card-names.zh-tw.json'),JSON.stringify(value));
console.log({names:Object.keys(names).length,species:Object.keys(species).length,alignedSets:value.alignedSets.length});
