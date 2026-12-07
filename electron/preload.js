const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('tillbookDesktop', {
  isDesktop: true,
  getConfig: () => ipcRenderer.invoke('tillbook:get-config'),
  setServerUrl: (serverUrl) => ipcRenderer.invoke('tillbook:set-server-url', serverUrl),
});
