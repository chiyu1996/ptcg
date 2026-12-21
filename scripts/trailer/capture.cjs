// Run against the development server in a disposable Chromium context.
const {chromium}=require('playwright')
const fs=require('node:fs'),path=require('node:path')
const wait=ms=>new Promise(done=>setTimeout(done,ms))
const root=path.resolve('.cache/trailer/evidence')
fs.mkdirSync(root,{recursive:true})
async function capture(part,url){
  if(!['counter','montage','opening','report'].includes(part)) throw Error('Choose opening, counter, montage or report')
  const scale=part==='counter'?2:1.5
  const browser=await chromium.launch({args:['--force-device-scale-factor='+scale,'--disable-background-timer-throttling','--disable-renderer-backgrounding']})
  const page=await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:scale,locale:'zh-CN', reducedMotion:'no-preference'})
  page.setDefaultTimeout(12000)
  page.on('pageerror',e=>console.error(e.message))
  await page.route('https://fonts.**/*',r=>r.abort())
  const client=await page.context().newCDPSession(page)
  let frames=null
  client.on('Page.screencastFrame',({sessionId,data,metadata})=>{
    client.send('Page.screencastFrameAck',{sessionId}).catch(()=>{})
    if(frames)frames.push([metadata.timestamp*1000,data])
  })
  async function shot(name,seconds,action=async()=>{}){
    const dir=path.join(root,name)
    fs.mkdirSync(dir,{recursive:true})
    frames=[]
    await client.send('Page.startScreencast',{format:'jpeg',quality:97,maxWidth:2560,maxHeight:1440,everyNthFrame:1})
    await wait(120)
    const start=Date.now()
    await Promise.all([action(),wait(seconds*1000+80)])
    await client.send('Page.stopScreencast')
    const list=frames
    frames=null
    if(!list.length)throw Error('No frames for '+name)
    const times=list.map(([time,data],i)=>{
      fs.writeFileSync(path.join(dir,i+'.jpg'),Buffer.from(data,'base64'))
      return Math.round(time-start)
    })
    fs.writeFileSync(path.join(dir,'times.json'),JSON.stringify({times,seconds}))
    console.log(name,times.length,'frames',times[0],times.at(-1),'ms')
  }
  try{
    await page.goto(url,{waitUntil:'domcontentloaded',timeout:180000})
    await page.getByRole('button',{name:'新建游戏'}).waitFor()
    await require('./'+part+'.cjs').run({page,shot,wait,root})
  }catch(e){
    await page.screenshot({path:path.join(root,part+'-error.png')}).catch(()=>{})
    throw e
  }finally{await browser.close()}
}
async function main(){
  const {createServer}=await import('vite')
  const {createApp}=await import('../../server/index.mjs')
  const api=createApp().listen(0,'127.0.0.1')
  await require('node:events').once(api,'listening')
  let web
  try {
    web=await createServer({optimizeDeps:{entries:['index.html']},server:{host:'127.0.0.1',port:5197,strictPort:false,hmr:false,watch:null,
      proxy:{'/api':'http://127.0.0.1:'+api.address().port}}})
    await web.listen()
    const parts=process.argv.slice(2)
    for(const part of parts.length?parts:['opening','counter','montage','report']){
      await capture(part,web.resolvedUrls.local[0])
    }
  }finally{
    await web?.close()
    api.close()
  }
}
main().catch(e=>{console.error(e);process.exitCode=1})
