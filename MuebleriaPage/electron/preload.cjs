const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('novaDesktop', {
  isElectron: true,
  print: () => ipcRenderer.invoke('nova:print'),
  getAppInfo: () => ipcRenderer.invoke('nova:app-info'),
  getDeviceCode: () => ipcRenderer.invoke('nova:device-code'),
  checkUpdates: () => ipcRenderer.invoke('nova:check-updates'),
  downloadUpdate: () => ipcRenderer.invoke('nova:download-update'),
  installUpdate: () => ipcRenderer.invoke('nova:install-update'),
  onUpdateEvent: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on('nova:update-event', listener);
    return () => ipcRenderer.removeListener('nova:update-event', listener);
  },
});
