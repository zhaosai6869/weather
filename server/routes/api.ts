import type { FastifyInstance } from 'fastify';
import { registerPublicCors } from '../cors';
import {
  findLocationByLatLon,
  findLocationByWeatherCode,
  getWeatherPayload,
  listLocations,
  roundCoord,
} from '../db';
import type { FetchKind, LocationRow } from '../types';

function resolveLocation(query: {
  weatherCode?: string;
  lat?: string;
  lon?: string;
}): LocationRow | null {
  if (query.weatherCode) {
    const weatherCode = String(query.weatherCode).trim();
    if (!weatherCode) return null;
    return findLocationByWeatherCode(weatherCode) ?? null;
  }
  if (query.lat != null && query.lon != null) {
    const lat = roundCoord(Number(query.lat));
    const lon = roundCoord(Number(query.lon));
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
    return findLocationByLatLon(lat, lon) ?? null;
  }
  return null;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : null;
}

function textOf(value: unknown): string {
  return value == null ? '' : String(value);
}

function tempText(value: unknown): string {
  const n = Number(value);
  return Number.isFinite(n) ? String(Math.round(n)) : '';
}

/** 转成旧版 GetWeather 使用的实时天气字段 */
function legacyNow(payload: unknown): string {
  const data = asRecord(payload);
  const condition = asRecord(data?.condition);
  const temperature = asRecord(data?.temperature);
  return JSON.stringify({
    temp: tempText(temperature?.value),
    text: textOf(condition?.text),
    icon: textOf(condition?.code),
  });
}

/** 转成旧版逐日预报数组 */
function legacyDaily(payload: unknown): string {
  const data = asRecord(payload);
  const days = Array.isArray(data?.days) ? data.days : [];
  return JSON.stringify(
    days.map((item) => {
      const day = asRecord(item);
      const daytime = asRecord(day?.daytime);
      const condition = asRecord(daytime?.condition);
      return {
        tempMax: tempText(asRecord(day?.temperatureMax)?.value),
        tempMin: tempText(asRecord(day?.temperatureMin)?.value),
        textDay: textOf(condition?.text),
        iconDay: textOf(condition?.code),
      };
    })
  );
}

/** 转成旧版空气质量字段，优先使用国标 AQI */
function legacyAir(payload: unknown): string {
  const data = asRecord(payload);
  const indexes = Array.isArray(data?.indexes) ? data.indexes : [];
  const cn = indexes.map(asRecord).find((item) => item?.code === 'cn-mee') ?? asRecord(indexes[0]);
  return JSON.stringify({
    category: textOf(cn?.category),
  });
}

const WARNING_LEVEL: Record<string, string> = {
  white: '白色',
  gray: '灰色',
  green: '绿色',
  blue: '蓝色',
  yellow: '黄色',
  amber: '橙色',
  orange: '橙色',
  red: '红色',
  purple: '紫色',
  black: '黑色',
};

/** 转成旧版预警数组，字段对齐调用方的 typeName / level / text */
function legacyWarning(payload: unknown): string {
  const data = asRecord(payload);
  const alerts = Array.isArray(data?.alerts) ? data.alerts : [];
  const list = alerts
    .map(asRecord)
    .filter((item): item is Record<string, unknown> => !!item)
    .filter((item) => textOf(asRecord(item.messageType)?.code) !== 'cancel')
    .map((item) => {
      const eventType = asRecord(item.eventType);
      const color = asRecord(item.color);
      const colorCode = textOf(color?.code).toLowerCase();
      return {
        typeName: textOf(eventType?.name),
        level: WARNING_LEVEL[colorCode] || textOf(color?.code) || textOf(item.severity),
        text: textOf(item.description) || textOf(item.headline),
      };
    });
  return JSON.stringify(list);
}

function wrapWeather(kind: FetchKind, loc: LocationRow) {
  const row = getWeatherPayload(kind, loc.id);
  return {
    location: {
      id: loc.id,
      name: loc.name,
      weatherCode: loc.location_id,
      lat: loc.lat,
      lon: loc.lon,
      adm1: loc.adm1,
      adm2: loc.adm2,
      country: loc.country,
    },
    fetchedAt: row?.fetched_at ?? null,
    data: row?.payload ?? null,
  };
}

/** 对外查询：天气相关（可与管理端同端口共存） */
export async function registerWeatherQueryRoutes(app: FastifyInstance): Promise<void> {
  app.get<{
    Querystring: { weatherCode?: string; lat?: string; lon?: string };
  }>('/api/weather/now', async (request, reply) => {
    const loc = resolveLocation(request.query);
    if (!loc) {
      return reply.code(404).send({ ok: false, message: '未找到地区' });
    }
    return { ok: true, ...wrapWeather('now', loc) };
  });

  app.get<{
    Querystring: { weatherCode?: string; lat?: string; lon?: string };
  }>('/api/weather/daily', async (request, reply) => {
    const loc = resolveLocation(request.query);
    if (!loc) {
      return reply.code(404).send({ ok: false, message: '未找到地区' });
    }
    return { ok: true, ...wrapWeather('daily', loc) };
  });

  app.get<{
    Querystring: { weatherCode?: string; lat?: string; lon?: string };
  }>('/api/weather/air', async (request, reply) => {
    const loc = resolveLocation(request.query);
    if (!loc) {
      return reply.code(404).send({ ok: false, message: '未找到地区' });
    }
    return { ok: true, ...wrapWeather('air', loc) };
  });

  app.get<{
    Querystring: { weatherCode?: string; lat?: string; lon?: string };
  }>('/api/weather/warning', async (request, reply) => {
    const loc = resolveLocation(request.query);
    if (!loc) {
      return reply.code(404).send({ ok: false, message: '未找到地区' });
    }
    return { ok: true, ...wrapWeather('warning', loc) };
  });

  app.get<{
    Querystring: { weatherCode?: string };
  }>('/api/weather/GetWeather', async (request, reply) => {
    const weatherCode = String(request.query.weatherCode ?? '').trim();
    const loc = weatherCode ? findLocationByWeatherCode(weatherCode) ?? null : null;
    if (!loc) {
      return reply.code(404).send({ ok: false, message: '未找到地区' });
    }
    const cityName = loc.name;
    return {
      data: [
        {
          weatherCode: loc.location_id,
          CityName: cityName,
          cityName,
          province: loc.adm1,
          now: legacyNow(getWeatherPayload('now', loc.id)?.payload ?? null),
          daily: legacyDaily(getWeatherPayload('daily', loc.id)?.payload ?? null),
          AirNow: legacyAir(getWeatherPayload('air', loc.id)?.payload ?? null),
          warning: legacyWarning(getWeatherPayload('warning', loc.id)?.payload ?? null),
        },
      ],
    };
  });
}

/** 仅对外 API 端口：健康检查 + 启用地区列表 */
export async function registerApiOnlyRoutes(app: FastifyInstance): Promise<void> {
  registerPublicCors(app, 'all');
  app.get('/api/health', async () => ({
    ok: true,
    role: 'api',
  }));

  app.get('/api/locations', async () => ({
    ok: true,
    data: listLocations(true).map((l) => ({
      id: l.id,
      name: l.name,
      weatherCode: l.location_id,
      lat: l.lat,
      lon: l.lon,
      adm1: l.adm1,
      adm2: l.adm2,
      country: l.country,
      remark: l.remark,
    })),
  }));

  await registerWeatherQueryRoutes(app);
}
