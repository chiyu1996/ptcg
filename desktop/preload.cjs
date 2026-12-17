const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('pokemartDesktop',Object.freeze({quit:()=>ipcRenderer.send('pokemart:quit')}));
