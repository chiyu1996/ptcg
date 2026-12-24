const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('pokemartDesktop',Object.freeze({
  quit:()=>ipcRenderer.send('pokemart:quit'),
  getDisplay:()=>ipcRenderer.invoke('pokemart:get-display'),
  setDisplay:value=>ipcRenderer.invoke('pokemart:set-display',value),
  getCardArtExtensions:()=>ipcRenderer.invoke('pokemart:get-card-art-extensions'),
  installCardArtExtension:id=>ipcRenderer.invoke('pokemart:install-card-art-extension',id),
  removeCardArtExtension:id=>ipcRenderer.invoke('pokemart:remove-card-art-extension',id),
  getCardArtExtensionEvents:()=>ipcRenderer.invoke('pokemart:get-card-art-extension-events'),
  ackCardArtExtensionEvents:sequence=>ipcRenderer.invoke('pokemart:ack-card-art-extension-events',sequence),
  onCardArtExtensionProgress:callback=>{
    const listener=(_event,progress)=>callback(progress);
    ipcRenderer.on('pokemart:card-art-extension-progress',listener);
    return ()=>ipcRenderer.removeListener('pokemart:card-art-extension-progress',listener);
  },
  onCardArtExtensionFinished:callback=>{
    const listener=(_event,result)=>callback(result);
    ipcRenderer.on('pokemart:card-art-extension-finished',listener);
    return ()=>ipcRenderer.removeListener('pokemart:card-art-extension-finished',listener);
  },
  onDisplayChange:refresh=>{
    const listener=()=>refresh();
    ipcRenderer.on('pokemart:display-changed',listener);
    return ()=>ipcRenderer.removeListener('pokemart:display-changed',listener);
  },
}));
