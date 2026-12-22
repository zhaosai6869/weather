import Fastify, { type FastifyInstance } from 'fastify';
import fastifyStatic from '@fastify/static';
import path from 'path';
import { getSettings } from './db';
import { registerPublicCors } from './cors';
import { registerAdminRoutes } from './routes/admin';
import { registerApiOnlyRoutes, registerWeatherQueryRoutes } from './routes/api';

export interface ListenerInfo {
  role: 'admin' | 'api' | 'combined';
  host: string;
  port: number;
  url: string;
}

export interface ListenRuntime {
  restart: () => Promise<void>;
  getStatus: () => ListenerInfo[];
  setAutostart?: (enabled: boolean) => void;
}

interface RuntimeOptions {
  adminStaticDir: string;
  setAutostart?: (enabled: boolean) => void;
}

let adminApp: FastifyInstance | null = null;
let apiApp: FastifyInstance | null = null;
let combinedApp: FastifyInstance | null = null;
let status: ListenerInfo[] = [];
let options: RuntimeOptions | null = null;

export function createListenRuntime(opts: RuntimeOptions): ListenRuntime {
  options = opts;
  const runtime: ListenRuntime = {
    restart: async () => {
      await restartListeners();
    },
    getStatus: () => status,
    setAutostart: opts.setAutostart,
  };
  return runtime;
}

export async function startListeners(runtime: ListenRuntime): Promise<ListenerInfo[]> {
  await restartListeners(runtime);
  return status;
}

export async function stopListeners(): Promise<void> {
  const apps = [combinedApp, adminApp, apiApp];
  for (const app of apps) {
    if (app) {
      try {
        await app.close();
      } catch {
        // ignore
      }
    }
  }
  combinedApp = null;
  adminApp = null;
  apiApp = null;
  status = [];
}

async function restartListeners(runtime?: ListenRuntime): Promise<void> {
  if (!options) {
    throw new Error('ListenRuntime 未初始化');
  }
  const rt =
    runtime ??
    ({
      restart: async () => restartListeners(),
      getStatus: () => status,
      setAutostart: options.setAutostart,
    } satisfies ListenRuntime);

  await stopListeners();
  const settings = getSettings();
  const same =
    settings.admin_host === settings.api_host && settings.admin_port === settings.api_port;

  if (same) {
    const app = Fastify({ logger: false });
    registerPublicCors(app, 'weather');
    await registerAdminRoutes(app, rt);
    await registerWeatherQueryRoutes(app);
    await app.register(fastifyStatic, {
      root: options.adminStaticDir,
      prefix: '/',
    });
    await app.listen({ host: settings.admin_host, port: settings.admin_port });
    combinedApp = app;
    status = [
      {
        role: 'combined',
        host: settings.admin_host,
        port: settings.admin_port,
        url: `http://${settings.admin_host}:${settings.admin_port}/`,
      },
    ];
    console.log(`[http] combined ${status[0].url}`);
    return;
  }

  const admin = Fastify({ logger: false });
  await registerAdminRoutes(admin, rt);
  await admin.register(fastifyStatic, {
    root: options.adminStaticDir,
    prefix: '/',
  });
  await admin.listen({ host: settings.admin_host, port: settings.admin_port });
  adminApp = admin;

  const api = Fastify({ logger: false });
  await registerApiOnlyRoutes(api);
  await api.listen({ host: settings.api_host, port: settings.api_port });
  apiApp = api;

  status = [
    {
      role: 'admin',
      host: settings.admin_host,
      port: settings.admin_port,
      url: `http://${settings.admin_host}:${settings.admin_port}/`,
    },
    {
      role: 'api',
      host: settings.api_host,
      port: settings.api_port,
      url: `http://${settings.api_host}:${settings.api_port}/`,
    },
  ];
  console.log(`[http] admin ${status[0].url}`);
  console.log(`[http] api   ${status[1].url}`);
}

/** 本机窗口和浏览器打开管理页时使用的地址。0.0.0.0 只能用于监听，不能作为访问地址。 */
export function getAdminUrl(): string {
  const settings = getSettings();
  const host =
    settings.admin_host === '0.0.0.0' || settings.admin_host === '::'
      ? '127.0.0.1'
      : settings.admin_host;
  return `http://${host}:${settings.admin_port}/`;
}

export function resolveAdminStaticDir(projectRoot: string): string {
  return path.join(projectRoot, 'admin');
}
