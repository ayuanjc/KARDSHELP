'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('kh', {
  load: () => ipcRenderer.invoke('kh:load'),
  parse: (text) => ipcRenderer.invoke('kh:parse', text),
  importCollection: (rows) => ipcRenderer.invoke('kh:importCollection', rows),
  resetCollection: () => ipcRenderer.invoke('kh:resetCollection'),
  readOwned: (opts) => ipcRenderer.invoke('kh:readOwned', opts),
  openExternal: (url) => ipcRenderer.invoke('kh:openExternal', url)
});
