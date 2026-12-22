import {
  app,
  BrowserWindow,
  Menu,
  Tray,
  nativeImage,
  shell,
  dialog,
  type NativeImage,
} from 'electron';
import path from 'path';
import { bootServer, getAdminUrlFromModule, shutdownServer } from './boot';

let tray: Tray | null = null;
let mainWindow: BrowserWindow | null = null;
let isQuitting = false;
let serverReady = false;

const LOADING_URL =
  'data:text/html;charset=utf-8,' +
  encodeURIComponent(`<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <title>天气桌面服务</title>
  <style>
    html, body { margin: 0; height: 100%; }
    body {
      display: flex;
      align-items: center;
      justify-content: center;
      background: #f2f5f9;
      color: #1f2a37;
      font-family: "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
      font-size: 16px;
    }
  </style>
</head>
<body>正在启动天气桌面服务…</body>
</html>`);

function projectRoot(): string {
  if (app.isPackaged) {
    return app.getAppPath();
  }
  return path.resolve(__dirname, '..', '..');
}

function resolveIconPath(...parts: string[]): string {
  return path.join(projectRoot(), ...parts);
}

function createAppIcon(): NativeImage {
  const ico = resolveIconPath('build', 'icon.ico');
  const png = resolveIconPath('admin', 'img', 'app-icon.png');
  const icon = nativeImage.createFromPath(ico);
  if (!icon.isEmpty()) return icon;
  return nativeImage.createFromPath(png);
}

function createTrayIcon(): NativeImage {
  // Windows 托盘常见为 16/32，优先用已裁好的小图
  for (const rel of [
    ['admin', 'img', 'tray-16.png'],
    ['admin', 'img', 'tray-32.png'],
    ['admin', 'img', 'app-icon.png'],
  ]) {
    const icon = nativeImage.createFromPath(resolveIconPath(...rel));
    if (!icon.isEmpty()) return icon;
  }
  return createAppIcon();
}

function setAutostart(enabled: boolean): void {
  app.setLoginItemSettings({
    openAtLogin: enabled,
    openAsHidden: true,
  });
}

function openAdminPage(): void {
  if (!serverReady) return;
  void shell.openExternal(getAdminUrlFromModule());
}

function loadMainWindowContent(): void {
  if (!mainWindow) return;
  if (serverReady) {
    void mainWindow.loadURL(getAdminUrlFromModule());
    return;
  }
  void mainWindow.loadURL(LOADING_URL);
}

function createMainWindow(): void {
  if (mainWindow) {
    mainWindow.show();
    mainWindow.focus();
    return;
  }
  mainWindow = new BrowserWindow({
    width: 1100,
    height: 760,
    show: true,
    title: '天气桌面服务',
    icon: createAppIcon(),
    backgroundColor: '#f2f5f9',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  mainWindow.setMenuBarVisibility(false);
  mainWindow.removeMenu();
  mainWindow.on('close', (e) => {
    if (!isQuitting) {
      e.preventDefault();
      mainWindow?.hide();
    }
  });
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
  // 说明中的外链用系统浏览器打开，避免管理窗口被带走
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });
  mainWindow.webContents.on('will-navigate', (e, url) => {
    if (url.startsWith('data:text/html')) return;
    if (!serverReady) {
      e.preventDefault();
      return;
    }
    const adminUrl = getAdminUrlFromModule();
    if (!url.startsWith(adminUrl)) {
      e.preventDefault();
      if (/^https?:\/\//i.test(url)) {
        void shell.openExternal(url);
      }
    }
  });
  loadMainWindowContent();
}

function buildTray(): void {
  tray = new Tray(createTrayIcon());
  tray.setToolTip('天气桌面服务');
  const contextMenu = Menu.buildFromTemplate([
    { label: '打开管理页（浏览器）', click: () => openAdminPage() },
    { label: '打开管理窗口', click: () => createMainWindow() },
    { type: 'separator' },
    {
      label: '退出',
      click: async () => {
        isQuitting = true;
        await shutdownServer();
        app.quit();
      },
    },
  ]);
  tray.setContextMenu(contextMenu);
  tray.on('double-click', () => createMainWindow());
}

async function start(): Promise<void> {
  const userDataPath = app.getPath('userData');
  const root = projectRoot();
  // 先出窗口和托盘，避免等数据库与端口就绪后才显示
  buildTray();
  createMainWindow();
  const boot = await bootServer({
    userDataPath,
    projectRoot: root,
    setAutostart,
  });
  setAutostart(!!boot.settings.autostart);
  serverReady = true;
  loadMainWindowContent();
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    createMainWindow();
  });

  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    start().catch(async (err) => {
      console.error(err);
      dialog.showErrorBox('启动失败', err instanceof Error ? err.message : String(err));
      await shutdownServer();
      app.quit();
    });
  });

  app.on('before-quit', () => {
    isQuitting = true;
  });

  app.on('window-all-closed', () => {
    // 托盘常驻，不退出
  });
}
