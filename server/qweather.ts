import { gunzipSync } from 'zlib';
import { getSettings, roundCoord } from './db';

export interface GeoLocation {
  name: string;
  id: string;
  lat: string;
  lon: string;
  adm1: string;
  adm2: string;
  country: string;
}

function buildBaseUrl(host: string): string {
  const trimmed = host.trim().replace(/\/+$/, '');
  if (!trimmed) {
    throw new Error('请先配置和风 API Host');
  }
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return trimmed;
  }
  return `https://${trimmed}`;
}

async function qweatherFetch<T>(pathAndQuery: string): Promise<T> {
  const settings = getSettings();
  if (!settings.qweather_key.trim()) {
    throw new Error('请先配置和风 API Key');
  }
  const base = buildBaseUrl(settings.qweather_host);
  const url = `${base}${pathAndQuery}`;
  const response = await fetch(url, {
    method: 'GET',
    headers: {
      'X-QW-Api-Key': settings.qweather_key.trim(),
      Accept: 'application/json',
      'Accept-Encoding': 'gzip',
    },
  });

  const buffer = Buffer.from(await response.arrayBuffer());
  let text: string;
  // 和风可能返回 gzip，也可能已被运行时解压
  if (buffer.length >= 2 && buffer[0] === 0x1f && buffer[1] === 0x8b) {
    text = gunzipSync(buffer).toString('utf8');
  } else {
    text = buffer.toString('utf8');
  }

  if (!response.ok) {
    throw new Error(`和风请求失败 HTTP ${response.status}: ${text.slice(0, 300)}`);
  }

  let data: T;
  try {
    data = JSON.parse(text) as T;
  } catch {
    throw new Error(`和风返回非 JSON: ${text.slice(0, 200)}`);
  }
  return data;
}

export async function lookupCity(keyword: string, number = 10): Promise<GeoLocation[]> {
  const q = encodeURIComponent(keyword.trim());
  const data = await qweatherFetch<{
    code?: string;
    location?: GeoLocation[];
    error?: { status?: number; title?: string; detail?: string };
  }>(`/geo/v2/city/lookup?location=${q}&number=${number}&lang=zh`);

  // 新版部分接口可能不带 code；旧 Geo 仍带 code
  if (data.code && data.code !== '200') {
    throw new Error(`城市搜索失败: code=${data.code}`);
  }
  if (data.error) {
    throw new Error(data.error.detail || data.error.title || '城市搜索失败');
  }
  return data.location ?? [];
}

export async function fetchWeatherNow(lat: number, lon: number): Promise<unknown> {
  const la = roundCoord(lat);
  const lo = roundCoord(lon);
  return qweatherFetch(`/weather/v1/current/${la}/${lo}?lang=zh&localTime=true`);
}

export async function fetchWeatherDaily(
  lat: number,
  lon: number,
  days: number
): Promise<unknown> {
  const la = roundCoord(lat);
  const lo = roundCoord(lon);
  const d = Math.min(10, Math.max(1, days || 7));
  return qweatherFetch(`/weather/v1/daily/${la}/${lo}?days=${d}&lang=zh&localTime=true`);
}

export async function fetchAirQuality(lat: number, lon: number): Promise<unknown> {
  const la = roundCoord(lat);
  const lo = roundCoord(lon);
  return qweatherFetch(`/airquality/v1/current/${la}/${lo}?lang=zh`);
}

export async function fetchWeatherAlert(lat: number, lon: number): Promise<unknown> {
  const la = roundCoord(lat);
  const lo = roundCoord(lon);
  return qweatherFetch(`/weatheralert/v1/current/${la}/${lo}?lang=zh&localTime=true`);
}
