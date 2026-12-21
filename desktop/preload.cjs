const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('pokemartDesktop',Object.freeze({
  quit:()=>ipcRenderer.send('pokemart:quit'),
  getDisplay:()=>ipcRenderer.invoke('pokemart:get-display'),
  setDisplay:value=>ipcRenderer.invoke('pokemart:set-display',value),
  onDisplayChange:refresh=>{
    const listener=()=>refresh();
    ipcRenderer.on('pokemart:display-changed',listener);
    return ()=>ipcRenderer.removeListener('pokemart:display-changed',listener);
  },
}));
