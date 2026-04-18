const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('webpackUI', {
  openProject: () => ipcRenderer.invoke('dialog:openProject'),
  recentProjects: () => ipcRenderer.invoke('project:recent'),
  detectConfig: (dir) => ipcRenderer.invoke('project:detect', dir),
  runBuild: (opts) => ipcRenderer.invoke('webpack:run', opts),
  startWatch: (opts) => ipcRenderer.invoke('webpack:watch:start', opts),
  stopWatch: () => ipcRenderer.invoke('webpack:watch:stop'),
  openPath: (target) => ipcRenderer.invoke('shell:openPath', target),

  onLog: (cb) => {
    const listener = (_evt, payload) => cb(payload);
    ipcRenderer.on('webpack:log', listener);
    return () => ipcRenderer.removeListener('webpack:log', listener);
  },
  onAnalysis: (cb) => {
    const listener = (_evt, payload) => cb(payload);
    ipcRenderer.on('webpack:analysis', listener);
    return () => ipcRenderer.removeListener('webpack:analysis', listener);
  },
});
