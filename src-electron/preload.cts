import { contextBridge, ipcRenderer } from 'electron';
import { installNimiElectronRuntimeBridge } from '@nimiplatform/kit/shell/electron/preload-cjs';

installNimiElectronRuntimeBridge({ contextBridge, ipcRenderer });

contextBridge.exposeInMainWorld('wgerNimiHost', {
  getConnection: () => ipcRenderer.invoke('wger:get-connection'),
  getReconnectHint: () => ipcRenderer.invoke('wger:get-reconnect-hint'),
  testConnection: (input: { serverUrl: string; apiToken: string }) =>
    ipcRenderer.invoke('wger:test-connection', input),
  saveConnection: (input: { serverUrl: string; apiToken: string; label?: string }) =>
    ipcRenderer.invoke('wger:save-connection', input),
  disconnect: () => ipcRenderer.invoke('wger:disconnect'),
});
