const { app, BrowserWindow, Menu, dialog, net, protocol, session, shell, ipcMain } = require('electron');
const http = require('node:http');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { mkdir, writeFile } = require('node:fs/promises');
const { APP_URL, isAppUrl, serviceUrl, externalUrl } = require('./urls.cjs');

// A stable scheme keeps localStorage independent of the server's random port.
protocol.registerSchemesAsPrivileged([{ scheme:'pokemart', privileges:{standard:true,secure:true,supportFetchAPI:true,corsEnabled:true} }]);
app.setName('PTCG：可能是假的');
app.setPath('userData', process.env.POKEMART_USER_DATA_DIR
  ? path.resolve(process.env.POKEMART_USER_DATA_DIR)
  : path.join(app.getPath('appData'), 'PokeMart'));

let server, window;
const testing = process.env.POKEMART_TEST_HIDE_WINDOW === '1';
const singleInstance = app.requestSingleInstanceLock();
if (!singleInstance) app.quit();
else {
  app.on('second-instance', () => { if(window){if(window.isMinimized())window.restore();window.show();window.focus();} });
  app.whenReady().then(start).catch(fail);
}

async function start() {
  const { createApp } = await import(pathToFileURL(path.join(app.getAppPath(),'server/index.mjs')).href);
  server = http.createServer(createApp({rootDir:app.getAppPath(),cacheDir:path.join(app.getPath('userData'),'cache')}));
  await new Promise((resolve,reject)=>{
    server.once('error',reject);
    server.listen(0,'127.0.0.1',()=>{server.off('error',reject);resolve();});
  });
  const origin = `http://127.0.0.1:${server.address().port}`;
  await session.defaultSession.protocol.handle('pokemart', request => {
    const target = serviceUrl(request.url,origin);
    if(!target)return new Response('Not found',{status:404});
    if(!['GET','HEAD'].includes(request.method))return new Response('Method not allowed',{status:405});
    return net.fetch(target,{method:request.method,redirect:'manual'});
  });
  session.defaultSession.setPermissionRequestHandler((_contents,_permission,callback)=>callback(false));
  session.defaultSession.setPermissionCheckHandler(()=>false);

  Menu.setApplicationMenu(Menu.buildFromTemplate([
    {label:'游戏',submenu:[
      {label:'打开存档与缓存目录',click:()=>shell.openPath(app.getPath('userData'))},
      {type:'separator'},{label:'退出游戏',role:'quit'},
    ]},
    {label:'窗口',submenu:[
      {label:'全屏',role:'togglefullscreen',accelerator:'F11'},
      {label:'重新载入',role:'reload'},
      {type:'separator'},{label:'实际大小',role:'resetZoom'},
      {label:'放大',role:'zoomIn'},{label:'缩小',role:'zoomOut'},
      ...(!app.isPackaged?[{type:'separator'},{label:'开发者工具',role:'toggleDevTools'}]:[]),
    ]},
  ]));
  window = new BrowserWindow({
    title:'PTCG：可能是假的',width:1440,height:1000,minWidth:1200,minHeight:720,
    backgroundColor:'#304e46',show:false,icon:path.join(app.getAppPath(),'desktop/icon.png'),
    webPreferences:{preload:path.join(__dirname,'preload.cjs'),nodeIntegration:false,contextIsolation:true,sandbox:true,webSecurity:true},
  });
  window.once('ready-to-show',()=>{if(!testing)window.show();});
  ipcMain.on('pokemart:quit',event=>{
    if(window&&event.sender===window.webContents&&event.senderFrame===window.webContents.mainFrame&&isAppUrl(event.senderFrame.url))app.quit();
  });
  window.webContents.setWindowOpenHandler(({url})=>{
    const target=externalUrl(url);if(target)shell.openExternal(target).catch(console.error);
    return {action:'deny'};
  });
  window.webContents.on('will-navigate',(event,url)=>{
    if(isAppUrl(url))return;
    event.preventDefault();const target=externalUrl(url);if(target)shell.openExternal(target).catch(console.error);
  });
  window.on('closed',()=>{window=undefined;});
  await window.loadURL(APP_URL);
}

async function fail(error) {
  console.error(error);
  try {
    const directory=path.join(app.getPath('userData'),'logs');await mkdir(directory,{recursive:true});
    await writeFile(path.join(directory,'startup.log'),`${new Date().toISOString()}\n${error.stack||error}\n`);
  } catch {}
  if(!testing)dialog.showErrorBox('PTCG：可能是假的 启动失败','请重新打开游戏。若仍失败，可在存档目录的 logs/startup.log 查看详情。');
  app.exit(1);
}
app.on('window-all-closed',()=>app.quit());
app.on('before-quit',()=>{
  if(app.isReady())session.defaultSession.flushStorageData();
  server?.close();server?.closeAllConnections();
});
