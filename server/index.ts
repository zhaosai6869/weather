import path from 'path';
import { initDb, getSettings } from './db';
import { startScheduler, stopScheduler } from './scheduler';
import {
  createListenRuntime,
  getAdminUrl,
  resolveAdminStaticDir,
  startListeners,
  stopListeners,
  type ListenRuntime,
} from './runtime';

export interface BootOptions {
  userDataPath: string;
  projectRoot: string;
  setAutostart?: (enabled: boolean) => void;
}

export interface BootResult {
  runtime: ListenRuntime;
  adminUrl: string;
  settings: ReturnType<typeof getSettings>;
}

export async function bootServer(opts: BootOptions): Promise<BootResult> {
  await initDb(opts.userDataPath);
  const adminStaticDir = resolveAdminStaticDir(opts.projectRoot);
  const runtime = createListenRuntime({
    adminStaticDir,
    setAutostart: opts.setAutostart,
  });
  await startListeners(runtime);
  startScheduler();
  return {
    runtime,
    adminUrl: getAdminUrl(),
    settings: getSettings(),
  };
}

export async function shutdownServer(): Promise<void> {
  stopScheduler();
  await stopListeners();
}

export function resolveProjectRoot(fromDir: string): string {
  // dist/server -> 项目根；或 server 源码直跑
  const normalized = path.resolve(fromDir);
  if (path.basename(path.dirname(normalized)) === 'dist') {
    return path.resolve(normalized, '..', '..');
  }
  if (path.basename(normalized) === 'server') {
    return path.resolve(normalized, '..');
  }
  if (path.basename(normalized) === 'dist') {
    return path.resolve(normalized, '..');
  }
  return normalized;
}
