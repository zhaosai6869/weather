import cron, { type ScheduledTask } from 'node-cron';
import {
  addFetchLog,
  getSettings,
  listLocations,
  purgeExpiredFetchLogs,
  saveWeatherPayload,
} from './db';
import { fetchAirQuality, fetchWeatherAlert, fetchWeatherDaily, fetchWeatherNow } from './qweather';
import type { FetchKind, LocationRow } from './types';

const tasks: Partial<Record<FetchKind, ScheduledTask>> = {};
let running: Partial<Record<FetchKind, boolean>> = {};
let logPurgeTask: ScheduledTask | null = null;

function startLogRetention(): void {
  if (logPurgeTask) return;
  purgeExpiredFetchLogs();
  // 每天 00:20 清理超过 7 天的拉取日志
  logPurgeTask = cron.schedule('20 0 * * *', () => {
    purgeExpiredFetchLogs();
  });
}

function stopLogRetention(): void {
  logPurgeTask?.stop();
  logPurgeTask = null;
}

export function startScheduler(): void {
  startLogRetention();
  reloadScheduler();
}

function stopWeatherTasks(): void {
  for (const kind of Object.keys(tasks) as FetchKind[]) {
    tasks[kind]?.stop();
    delete tasks[kind];
  }
}

export function reloadScheduler(): void {
  stopWeatherTasks();
  const settings = getSettings();
  const bind = (kind: FetchKind, expression: string) => {
    if (!cron.validate(expression)) {
      console.warn(`[scheduler] 无效 cron (${kind}): ${expression}`);
      return;
    }
    tasks[kind] = cron.schedule(expression, () => {
      void runFetchJob(kind);
    });
    console.log(`[scheduler] ${kind} => ${expression}`);
  };
  bind('now', settings.cron_now);
  bind('daily', settings.cron_daily);
  bind('air', settings.cron_air);
  bind('warning', settings.cron_warning);
}

export function stopScheduler(): void {
  stopWeatherTasks();
  stopLogRetention();
}

export async function runFetchJob(
  kind: FetchKind,
  locationId?: number
): Promise<{ ok: number; fail: number }> {
  if (running[kind]) {
    return { ok: 0, fail: 0 };
  }
  running[kind] = true;
  let ok = 0;
  let fail = 0;
  try {
    const settings = getSettings();
    let locations = listLocations(true);
    if (locationId != null) {
      locations = locations.filter((l) => l.id === locationId);
      if (locations.length === 0) {
        const all = listLocations(false).filter((l) => l.id === locationId);
        locations = all;
      }
    }

    for (const loc of locations) {
      const started = Date.now();
      try {
        await fetchOne(kind, loc, settings.daily_days);
        ok += 1;
        addFetchLog({
          kind,
          location_id: loc.id,
          location_name: loc.name,
          success: true,
          message: '成功',
          duration_ms: Date.now() - started,
        });
      } catch (err) {
        fail += 1;
        const message = err instanceof Error ? err.message : String(err);
        addFetchLog({
          kind,
          location_id: loc.id,
          location_name: loc.name,
          success: false,
          message,
          duration_ms: Date.now() - started,
        });
      }
    }
  } finally {
    running[kind] = false;
  }
  return { ok, fail };
}

async function fetchOne(kind: FetchKind, loc: LocationRow, dailyDays: number): Promise<void> {
  let payload: unknown;
  if (kind === 'now') {
    payload = await fetchWeatherNow(loc.lat, loc.lon);
  } else if (kind === 'daily') {
    payload = await fetchWeatherDaily(loc.lat, loc.lon, dailyDays);
  } else if (kind === 'warning') {
    payload = await fetchWeatherAlert(loc.lat, loc.lon);
  } else {
    payload = await fetchAirQuality(loc.lat, loc.lon);
  }
  saveWeatherPayload(kind, loc.id, payload);
}

export function getSchedulerStatus(): Record<FetchKind, { cron: string; running: boolean }> {
  const settings = getSettings();
  return {
    now: { cron: settings.cron_now, running: !!running.now },
    daily: { cron: settings.cron_daily, running: !!running.daily },
    air: { cron: settings.cron_air, running: !!running.air },
    warning: { cron: settings.cron_warning, running: !!running.warning },
  };
}
