export type FetchKind = 'now' | 'daily' | 'air' | 'warning';

export interface AppSettings {
  qweather_host: string;
  qweather_key: string;
  admin_host: string;
  admin_port: number;
  api_host: string;
  api_port: number;
  cron_now: string;
  cron_daily: string;
  cron_air: string;
  cron_warning: string;
  daily_days: number;
  autostart: number;
}

export interface LocationRow {
  id: number;
  name: string;
  location_id: string;
  lat: number;
  lon: number;
  adm1: string;
  adm2: string;
  country: string;
  enabled: number;
  remark: string;
  created_at: string;
  updated_at: string;
}

export interface FetchLogRow {
  id: number;
  kind: FetchKind;
  location_id: number | null;
  location_name: string | null;
  success: number;
  message: string;
  duration_ms: number;
  created_at: string;
}

export const DEFAULT_SETTINGS: AppSettings = {
  qweather_host: '',
  qweather_key: '',
  admin_host: '127.0.0.1',
  admin_port: 17880,
  api_host: '127.0.0.1',
  api_port: 17881,
  cron_now: '0 8,12,18 * * *',
  cron_daily: '0 8,12,18 * * *',
  cron_air: '0 8,12,18 * * *',
  cron_warning: '0 8,12,18 * * *',
  daily_days: 7,
  autostart: 1,
};
