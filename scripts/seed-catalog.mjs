import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCatalogService } from '../server/catalog.mjs';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const folder=path.join(root,'public/data');
await mkdir(folder,{recursive:true});
const catalog=createCatalogService();
const languages=['ja'];
for(const language of languages){
 const index=await catalog.getSets(language,{refresh:true});
 index.generatedAt=new Date().toISOString();
 await writeFile(path.join(folder,`sets-${language}.json`),JSON.stringify(index,null,2));
 console.log(`${language}: ${index.sets.length} real catalog sets`);
 for(const id of language==='ja'?['SV8a','SV8','M6','M5','M4','M3','M2a']:['SV8a','SV8']){
  let response;
  try{response=await catalog.getSet(id,language,{refresh:true});}
  catch(error){if(['SV8a','SV8'].includes(id))throw error;console.warn(`${language} ${id}: no optional seed written; ${error.message}`);continue;}
  if(!response.cards.length)throw Error(`${language} ${id}: no verified card images`);
  response.generatedAt=new Date().toISOString();
  // Seed samples are fetched from upstream; retain exact source identity and coverage warning.
  await writeFile(path.join(folder,`${language}-${id}.json`),JSON.stringify(response,null,2));
  console.log(`${language} ${id}: ${response.cards.length} image-backed cards; partial=${response.partial}; ${response.source}`);
 }
}
