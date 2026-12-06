const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('arcadia', {
  loadLibrary: () => ipcRenderer.invoke('library:load'),
  saveLibrary: (lib) => ipcRenderer.invoke('library:save', lib),
  info: () => ipcRenderer.invoke('info'),
  pickFile: (opts) => ipcRenderer.invoke('dialog:pickFile', opts),
  importCover: (srcPath) => ipcRenderer.invoke('cover:import', srcPath),
  deleteCover: (name) => ipcRenderer.invoke('cover:delete', name),
  launchGame: (id) => ipcRenderer.invoke('game:launch', id),
  launchEmulator: (id) => ipcRenderer.invoke('emu:launch', id),
  checkUpdate: () => ipcRenderer.invoke('update:check'),
  openUpdate: (url) => ipcRenderer.invoke('update:open', url),
  reveal: (p) => ipcRenderer.invoke('path:reveal', p),
  // caminho real de um arquivo arrastado para a janela
  pathForFile: (file) => webUtils.getPathForFile(file)
});
