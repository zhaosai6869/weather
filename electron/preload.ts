// 预留：当前管理页走本地 HTTP，无需暴露 Node API
import { contextBridge } from 'electron';

contextBridge.exposeInMainWorld('weatherDesktop', {
  platform: process.platform,
  isDesktop: true,
});
