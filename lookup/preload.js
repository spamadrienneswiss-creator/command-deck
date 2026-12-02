const { contextBridge, ipcRenderer } = require('electron');
const on = (ch) => (fn) => ipcRenderer.on(ch, (e, d) => fn(d));
contextBridge.exposeInMainWorld('lu', {
  settings: () => ipcRenderer.invoke('lu:settings'),
  pair: (d) => ipcRenderer.invoke('lu:pair', d),
  paired: (r) => ipcRenderer.send('lu:paired', r),
  status: (s) => ipcRenderer.send('lu:status', s),
  unpaired: () => ipcRenderer.send('lu:unpaired'),
  alert: (a) => ipcRenderer.send('lu:alert', a),
  shown: (ids) => ipcRenderer.send('lu:shown', ids),
  reply: (r) => ipcRenderer.send('lu:reply', r),
  onPair: on('pair'), onReply: on('reply'), onUnpair: on('unpair'), onQuiet: on('quiet'), onWake: on('wake'),
  onAlert: on('alert'), onLeave: on('leave')
});
