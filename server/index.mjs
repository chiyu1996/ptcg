import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';
import { createCatalogService } from './catalog.mjs';
import { createImageCache } from './image-cache.mjs';
import { createArtworkFallback } from './image-fallback.mjs';
import { createBundledArt } from './bundled-art.mjs';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
export function createApp({rootDir=ROOT,cacheDir=path.join(rootDir,'.cache'),catalog,images,installedArt}={}) {
 const seedDir=path.join(rootDir,'public/data'),catalogCache=path.join(cacheDir,'catalog');
 catalog??=createCatalogService({seedDir,cacheDir:catalogCache});
 const sourceArt=path.join(rootDir,'public/card-art');
 const bundled=createBundledArt(existsSync(sourceArt)?sourceArt:path.join(rootDir,'dist/card-art'));
 images??=createImageCache({cacheDir:path.join(cacheDir,'images'),bundled:async url=>await bundled(url)||await installedArt?.(url),resolveFallback:createArtworkFallback({seedDir,cacheDir:catalogCache})});
 const app=express();app.disable('x-powered-by');
 app.get('/api/health',(_req,res)=>res.json({ok:true,service:'ptcg-catalog'}));
 app.get('/api/image',async(req,res,next)=>{try{const image=await images.get(req.query.url,{resolution:req.query.resolution==='high'?'high':undefined});res.set({'Content-Type':image.contentType,'Content-Length':String(image.buffer.length),'Cache-Control':image.degraded||image.cacheStatus==='extension'?'no-store':'public, max-age=2592000','X-Content-Type-Options':'nosniff','X-Image-Cache':image.cacheStatus||'download'}).send(image.buffer);}catch(error){res.set('Cache-Control','no-store');next(error);}});
 const refreshOptions=req=>({refresh:req.query.refresh==='1'||req.query.refresh==='true'});
 app.use('/api/sets',(req,res,next)=>{if(req.query.lang!==undefined&&req.query.lang!=='ja')return res.status(400).json({error:'当前仅提供日文卡池。'});next();});
 app.get('/api/sets',async(req,res,next)=>{try{res.json(await catalog.getSets('ja',refreshOptions(req)));}catch(error){next(error);}});
 app.get('/api/sets/:id',async(req,res,next)=>{try{res.json(await catalog.getSet(req.params.id,'ja',refreshOptions(req)));}catch(error){next(error);}});
 app.use('/api',(_req,res)=>res.status(404).json({error:'找不到 API 路径。'}));
 app.use('/data',express.static(path.join(rootDir,'public/data')));
 app.use('/data',(_req,res)=>res.status(404).json({error:'此系列没有可用的本地备份。'}));
 const dist=path.join(rootDir,'dist');
 if(existsSync(path.join(dist,'index.html'))){
   const assets=path.join(dist,'assets');
   const cache={maxAge:'1y',immutable:true};
   app.use('/assets',(req,res,next)=>{
     if (!['GET','HEAD'].includes(req.method)||!/^\/[\w.-]+\.(js|css)$/.test(req.path)) return next();
     res.vary('Accept-Encoding');
     if (process.versions.electron||req.acceptsEncodings('br','identity')!=='br') return next();
     const compressed=path.join(assets,req.path+'.br');
     if (!existsSync(compressed)) return next();
     res.type(req.path.endsWith('.css')?'css':'js').set('Content-Encoding','br').sendFile(compressed,cache);
   },express.static(assets,cache));
   app.use(express.static(dist));
   // The game uses in-memory navigation. Unknown paths must not duplicate the home page.
   app.use((_req,res)=>res.status(404).type('html').send('<!doctype html><html lang="zh-Hans"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>页面未找到</title><h1>页面未找到</h1><a href="/">返回游戏首页</a></html>'));
 }
 app.use((error,_req,res,_next)=>res.status(error.status||500).json({error:error.status?error.message:'卡牌服务暂时无法使用。'}));
 return app;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const port=Number(process.env.PORT)||3001;createApp().listen(port,'0.0.0.0',()=>console.log(`PTCG catalog listening on http://localhost:${port}`));
}
