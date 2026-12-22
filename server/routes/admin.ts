import type { FastifyInstance } from 'fastify';
import {
  clearBusinessData,
  createLocation,
  deleteLocation,
  getSettings,
  listFetchLogs,
  listLocationsWithFetchTimes,
  roundCoord,
  updateLocation,
  updateSettings,
} from '../db';
import { validateCron } from '../cron-desc';
import { lookupCity } from '../qweather';
import { getSchedulerStatus, reloadScheduler, runFetchJob } from '../scheduler';
import { getServiceMeta } from '../service-meta';
import type { AppSettings, FetchKind } from '../types';
import type { ListenRuntime } from '../runtime';

function parsePort(value: unknown, label: string): number {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1 || n > 65535) {
    throw new Error(`${label} 端口无效`);
  }
  return n;
}

export async function registerAdminRoutes(
  app: FastifyInstance,
  runtime: ListenRuntime
): Promise<void> {
  app.get('/api/health', async () => ({
    ok: true,
    role: 'admin',
    service: getServiceMeta(),
    listeners: runtime.getStatus(),
    scheduler: getSchedulerStatus(),
  }));

  app.post('/api/service/restart', async () => {
    // 先返回，再异步重启调度与监听
    setTimeout(() => {
      try {
        reloadScheduler();
      } catch (err) {
        console.error('[service] 重启调度失败', err);
      }
      void runtime.restart().catch((err) => {
        console.error('[service] 重启监听失败', err);
      });
    }, 300);
    return {
      ok: true,
      message: '正在重启服务监听与定时任务',
      service: getServiceMeta(),
    };
  });

  app.get('/api/settings', async () => ({
    ok: true,
    data: getSettings(),
    listeners: runtime.getStatus(),
  }));

  app.get<{ Querystring: { expr?: string } }>('/api/cron/validate', async (request) => {
    const result = validateCron(request.query.expr || '');
    return { ok: true, ...result };
  });

  app.put<{ Body: Partial<AppSettings> }>('/api/settings', async (request, reply) => {
    try {
      const body = request.body ?? {};
      const patch: Partial<AppSettings> = {};

      if (body.qweather_host !== undefined) patch.qweather_host = String(body.qweather_host).trim();
      if (body.qweather_key !== undefined) patch.qweather_key = String(body.qweather_key).trim();
      if (body.admin_host !== undefined) patch.admin_host = String(body.admin_host).trim() || '127.0.0.1';
      if (body.api_host !== undefined) patch.api_host = String(body.api_host).trim() || '127.0.0.1';
      if (body.admin_port !== undefined) patch.admin_port = parsePort(body.admin_port, '管理');
      if (body.api_port !== undefined) patch.api_port = parsePort(body.api_port, 'API');
      if (body.cron_now !== undefined) {
        const v = validateCron(String(body.cron_now));
        if (!v.valid) throw new Error(`实时天气：${v.message}`);
        patch.cron_now = String(body.cron_now).trim();
      }
      if (body.cron_daily !== undefined) {
        const v = validateCron(String(body.cron_daily));
        if (!v.valid) throw new Error(`每日预报：${v.message}`);
        patch.cron_daily = String(body.cron_daily).trim();
      }
      if (body.cron_air !== undefined) {
        const v = validateCron(String(body.cron_air));
        if (!v.valid) throw new Error(`空气质量：${v.message}`);
        patch.cron_air = String(body.cron_air).trim();
      }
      if (body.cron_warning !== undefined) {
        const v = validateCron(String(body.cron_warning));
        if (!v.valid) throw new Error(`天气预警：${v.message}`);
        patch.cron_warning = String(body.cron_warning).trim();
      }
      if (body.daily_days !== undefined) {
        const days = Number(body.daily_days);
        if (!Number.isInteger(days) || days < 1 || days > 10) {
          throw new Error('预报天数需为 1-10');
        }
        patch.daily_days = days;
      }
      if (body.autostart !== undefined) {
        patch.autostart = Number(body.autostart) ? 1 : 0;
      }

      const before = getSettings();
      const settings = updateSettings(patch);

      const listenChanged =
        before.admin_host !== settings.admin_host ||
        before.admin_port !== settings.admin_port ||
        before.api_host !== settings.api_host ||
        before.api_port !== settings.api_port;

      const cronChanged =
        before.cron_now !== settings.cron_now ||
        before.cron_daily !== settings.cron_daily ||
        before.cron_air !== settings.cron_air ||
        before.cron_warning !== settings.cron_warning;

      if (cronChanged) {
        reloadScheduler();
      }

      if (body.autostart !== undefined && runtime.setAutostart) {
        runtime.setAutostart(!!settings.autostart);
      }

      // 先返回响应，再异步重启监听，避免当前连接被中断
      if (listenChanged) {
        setTimeout(() => {
          void runtime.restart().catch((err) => {
            console.error('[http] 重启监听失败', err);
          });
        }, 300);
      }

      return {
        ok: true,
        data: settings,
        listeners: runtime.getStatus(),
        listenRestarted: listenChanged,
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return reply.code(400).send({ ok: false, message });
    }
  });

  app.get('/api/locations', async () => ({
    ok: true,
    data: listLocationsWithFetchTimes(false),
  }));

  app.post<{
    Body: {
      name: string;
      location_id?: string;
      lat: number;
      lon: number;
      adm1?: string;
      adm2?: string;
      country?: string;
      remark?: string;
    };
  }>('/api/locations', async (request, reply) => {
    try {
      const body = request.body;
      if (!body?.name || body.lat == null || body.lon == null) {
        throw new Error('缺少 name / lat / lon');
      }
      const row = createLocation({
        name: String(body.name),
        location_id: body.location_id,
        lat: roundCoord(Number(body.lat)),
        lon: roundCoord(Number(body.lon)),
        adm1: body.adm1,
        adm2: body.adm2,
        country: body.country,
        remark: body.remark,
      });
      return { ok: true, data: row };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const conflict = message.includes('UNIQUE');
      return reply.code(conflict ? 409 : 400).send({
        ok: false,
        message: conflict ? '已存在该地区' : message,
      });
    }
  });

  app.patch<{
    Params: { id: string };
    Body: { name?: string; enabled?: number; remark?: string };
  }>('/api/locations/:id', async (request, reply) => {
    const id = Number(request.params.id);
    const row = updateLocation(id, request.body ?? {});
    if (!row) {
      return reply.code(404).send({ ok: false, message: '地区不存在' });
    }
    return { ok: true, data: row };
  });

  app.delete<{ Params: { id: string } }>('/api/locations/:id', async (request, reply) => {
    const id = Number(request.params.id);
    const ok = deleteLocation(id);
    if (!ok) {
      return reply.code(404).send({ ok: false, message: '地区不存在' });
    }
    return { ok: true };
  });

  app.get<{ Querystring: { q?: string } }>('/api/geo/lookup', async (request, reply) => {
    try {
      const q = (request.query.q || '').trim();
      if (!q) {
        throw new Error('请输入城市关键词');
      }
      const data = await lookupCity(q);
      return { ok: true, data };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return reply.code(400).send({ ok: false, message });
    }
  });

  app.post<{
    Body: { kind?: FetchKind | 'all'; locationId?: number };
  }>('/api/fetch/run', async (request, reply) => {
    try {
      const kind = request.body?.kind ?? 'all';
      const locationId = request.body?.locationId;
      const allowed: FetchKind[] = ['now', 'daily', 'air', 'warning'];
      if (kind !== 'all' && !allowed.includes(kind as FetchKind)) {
        throw new Error('无效的拉取类型');
      }
      const kinds: FetchKind[] = kind === 'all' ? allowed : [kind as FetchKind];
      const results: Record<string, { ok: number; fail: number }> = {};
      for (const k of kinds) {
        results[k] = await runFetchJob(k, locationId);
      }
      return { ok: true, data: results };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return reply.code(400).send({ ok: false, message });
    }
  });

  app.post('/api/data/clear', async () => {
    clearBusinessData();
    return { ok: true, message: '已清空地区、天气数据和拉取日志' };
  });

  app.get('/api/logs', async (request) => {
    const limit = Number((request.query as { limit?: string }).limit ?? 100);
    return { ok: true, data: listFetchLogs(Math.min(5000, Math.max(1, limit || 2000))) };
  });
}
