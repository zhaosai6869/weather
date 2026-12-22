import initSqlJs, { type Database as SqlJsDatabase, type SqlJsStatic } from 'sql.js';
import fs from 'fs';
import path from 'path';
import { DEFAULT_SETTINGS, type AppSettings, type FetchKind, type FetchLogRow, type LocationRow } from './types';

let SQL: SqlJsStatic | null = null;
let db: SqlJsDatabase | null = null;
let dbPath = '';
let dataDir = '';
let saveTimer: NodeJS.Timeout | null = null;

export function getDataDir(): string {
  return dataDir;
}

export async function initDb(userDataPath: string): Promise<SqlJsDatabase> {
  dataDir = path.join(userDataPath, 'data');
  fs.mkdirSync(dataDir, { recursive: true });
  dbPath = path.join(dataDir, 'weather.db');

  SQL = await initSqlJs({
    locateFile: (file) => {
      const candidates = [
        path.join(__dirname, '..', 'node_modules', 'sql.js', 'dist', file),
        path.join(__dirname, '..', '..', 'node_modules', 'sql.js', 'dist', file),
        path.join(process.cwd(), 'node_modules', 'sql.js', 'dist', file),
        // Electron asarUnpack
        path.join(
          process.resourcesPath || '',
          'app.asar.unpacked',
          'node_modules',
          'sql.js',
          'dist',
          file
        ),
      ];
      for (const c of candidates) {
        if (c && fs.existsSync(c)) return c;
      }
      return candidates[1];
    },
  });

  if (fs.existsSync(dbPath)) {
    const fileBuffer = fs.readFileSync(dbPath);
    db = new SQL.Database(fileBuffer);
  } else {
    db = new SQL.Database();
  }
  db.run('PRAGMA foreign_keys = ON');

  migrate(db);
  seedSettings(db);
  migrateLegacyCronDefaults(db);
  purgeExpiredFetchLogs();
  persist(true);
  return db;
}

/** 拉取日志只保留最近 7 天 */
export const FETCH_LOG_KEEP_DAYS = 7;

export function purgeExpiredFetchLogs(): void {
  run(
    `DELETE FROM fetch_logs
     WHERE created_at < datetime('now', 'localtime', ?)`,
    [`-${FETCH_LOG_KEEP_DAYS} days`]
  );
}

export function getDb(): SqlJsDatabase {
  if (!db) {
    throw new Error('数据库未初始化');
  }
  return db;
}

function persist(immediate = false): void {
  if (!db || !dbPath) return;
  const flush = () => {
    const data = db!.export();
    fs.writeFileSync(dbPath, Buffer.from(data));
  };
  if (immediate) {
    if (saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
    flush();
    return;
  }
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(flush, 200);
}

function migrate(database: SqlJsDatabase): void {
  database.run(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS locations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      location_id TEXT NOT NULL DEFAULT '',
      lat REAL NOT NULL,
      lon REAL NOT NULL,
      adm1 TEXT NOT NULL DEFAULT '',
      adm2 TEXT NOT NULL DEFAULT '',
      country TEXT NOT NULL DEFAULT '',
      enabled INTEGER NOT NULL DEFAULT 1,
      remark TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      UNIQUE(lat, lon)
    );

    CREATE TABLE IF NOT EXISTS weather_now (
      location_pk INTEGER PRIMARY KEY,
      payload TEXT NOT NULL,
      fetched_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (location_pk) REFERENCES locations(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS weather_daily (
      location_pk INTEGER PRIMARY KEY,
      payload TEXT NOT NULL,
      fetched_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (location_pk) REFERENCES locations(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS air_quality (
      location_pk INTEGER PRIMARY KEY,
      payload TEXT NOT NULL,
      fetched_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (location_pk) REFERENCES locations(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS weather_warning (
      location_pk INTEGER PRIMARY KEY,
      payload TEXT NOT NULL,
      fetched_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (location_pk) REFERENCES locations(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS fetch_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      kind TEXT NOT NULL,
      location_id INTEGER,
      location_name TEXT,
      success INTEGER NOT NULL,
      message TEXT NOT NULL DEFAULT '',
      duration_ms INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE INDEX IF NOT EXISTS idx_fetch_logs_created ON fetch_logs(created_at DESC);
  `);
}

function seedSettings(database: SqlJsDatabase): void {
  const stmt = database.prepare(
    'INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)'
  );
  for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
    stmt.run([key, String(value)]);
  }
  stmt.free();
}

/** 将旧版默认 cron 迁移为每天 8/12/18；已自定义的不覆盖 */
function migrateLegacyCronDefaults(database: SqlJsDatabase): void {
  const legacy: Record<string, string[]> = {
    cron_now: ['*/30 * * * *'],
    cron_daily: ['0 6 * * *'],
    cron_air: ['0 * * * *'],
  };
  const next = '0 8,12,18 * * *';
  for (const [key, olds] of Object.entries(legacy)) {
    const row = database.exec(`SELECT value FROM settings WHERE key = '${key}'`);
    const current = row[0]?.values?.[0]?.[0];
    if (typeof current === 'string' && olds.includes(current)) {
      database.run('UPDATE settings SET value = ? WHERE key = ?', [next, key]);
    }
  }
}

function queryAll<T>(sql: string, params: unknown[] = []): T[] {
  const stmt = getDb().prepare(sql);
  stmt.bind(params as never[]);
  const rows: T[] = [];
  while (stmt.step()) {
    rows.push(stmt.getAsObject() as T);
  }
  stmt.free();
  return rows;
}

function queryOne<T>(sql: string, params: unknown[] = []): T | undefined {
  return queryAll<T>(sql, params)[0];
}

function run(sql: string, params: unknown[] = []): void {
  getDb().run(sql, params as never[]);
  persist();
}

export function getSettings(): AppSettings {
  const rows = queryAll<{ key: string; value: string }>('SELECT key, value FROM settings');
  const map = new Map(rows.map((r) => [r.key, r.value]));
  const num = (key: keyof AppSettings, fallback: number) => {
    const raw = map.get(key);
    const n = raw === undefined ? fallback : Number(raw);
    return Number.isFinite(n) ? n : fallback;
  };
  const str = (key: keyof AppSettings, fallback: string) => map.get(key) ?? fallback;

  return {
    qweather_host: str('qweather_host', DEFAULT_SETTINGS.qweather_host),
    qweather_key: str('qweather_key', DEFAULT_SETTINGS.qweather_key),
    admin_host: str('admin_host', DEFAULT_SETTINGS.admin_host),
    admin_port: num('admin_port', DEFAULT_SETTINGS.admin_port),
    api_host: str('api_host', DEFAULT_SETTINGS.api_host),
    api_port: num('api_port', DEFAULT_SETTINGS.api_port),
    cron_now: str('cron_now', DEFAULT_SETTINGS.cron_now),
    cron_daily: str('cron_daily', DEFAULT_SETTINGS.cron_daily),
    cron_air: str('cron_air', DEFAULT_SETTINGS.cron_air),
    cron_warning: str('cron_warning', DEFAULT_SETTINGS.cron_warning),
    daily_days: num('daily_days', DEFAULT_SETTINGS.daily_days),
    autostart: num('autostart', DEFAULT_SETTINGS.autostart),
  };
}

export function updateSettings(partial: Partial<AppSettings>): AppSettings {
  for (const [key, value] of Object.entries(partial)) {
    if (value === undefined) continue;
    run(
      `INSERT INTO settings (key, value) VALUES (?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
      [key, String(value)]
    );
  }
  persist(true);
  return getSettings();
}

export function listLocations(onlyEnabled = false): LocationRow[] {
  const sql = onlyEnabled
    ? 'SELECT * FROM locations WHERE enabled = 1 ORDER BY id ASC'
    : 'SELECT * FROM locations ORDER BY id ASC';
  return queryAll<LocationRow>(sql);
}

export interface LocationWithFetchTimes extends LocationRow {
  fetched_now: string | null;
  fetched_daily: string | null;
  fetched_air: string | null;
  fetched_warning: string | null;
}

export function listLocationsWithFetchTimes(onlyEnabled = false): LocationWithFetchTimes[] {
  return listLocations(onlyEnabled).map((loc) => {
    const now = getWeatherPayload('now', loc.id);
    const daily = getWeatherPayload('daily', loc.id);
    const air = getWeatherPayload('air', loc.id);
    const warning = getWeatherPayload('warning', loc.id);
    return {
      ...loc,
      fetched_now: now?.fetched_at ?? null,
      fetched_daily: daily?.fetched_at ?? null,
      fetched_air: air?.fetched_at ?? null,
      fetched_warning: warning?.fetched_at ?? null,
    };
  });
}

export function getLocationById(id: number): LocationRow | undefined {
  return queryOne<LocationRow>('SELECT * FROM locations WHERE id = ?', [id]);
}

export function findLocationByLatLon(lat: number, lon: number): LocationRow | undefined {
  return queryOne<LocationRow>('SELECT * FROM locations WHERE lat = ? AND lon = ?', [lat, lon]);
}

export function findLocationByWeatherCode(weatherCode: string): LocationRow | undefined {
  return queryOne<LocationRow>('SELECT * FROM locations WHERE location_id = ?', [weatherCode]);
}

export function createLocation(input: {
  name: string;
  location_id?: string;
  lat: number;
  lon: number;
  adm1?: string;
  adm2?: string;
  country?: string;
  remark?: string;
  enabled?: number;
}): LocationRow {
  const lat = roundCoord(input.lat);
  const lon = roundCoord(input.lon);
  run(
    `INSERT INTO locations (name, location_id, lat, lon, adm1, adm2, country, remark, enabled)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      input.name,
      input.location_id ?? '',
      lat,
      lon,
      input.adm1 ?? '',
      input.adm2 ?? '',
      input.country ?? '',
      input.remark ?? '',
      input.enabled ?? 1,
    ]
  );
  const row = queryOne<LocationRow>('SELECT * FROM locations WHERE lat = ? AND lon = ?', [lat, lon]);
  if (!row) throw new Error('创建地区失败');
  persist(true);
  return row;
}

export function updateLocation(
  id: number,
  patch: Partial<Pick<LocationRow, 'name' | 'enabled' | 'remark'>>
): LocationRow | undefined {
  const current = getLocationById(id);
  if (!current) return undefined;
  run(
    `UPDATE locations
     SET name = ?,
         enabled = ?,
         remark = ?,
         updated_at = datetime('now', 'localtime')
     WHERE id = ?`,
    [
      patch.name ?? current.name,
      patch.enabled ?? current.enabled,
      patch.remark ?? current.remark,
      id,
    ]
  );
  persist(true);
  return getLocationById(id);
}

export function deleteLocation(id: number): boolean {
  const before = getLocationById(id);
  if (!before) return false;
  // 先清关联天气数据，避免外键约束导致删除失败
  run('DELETE FROM weather_now WHERE location_pk = ?', [id]);
  run('DELETE FROM weather_daily WHERE location_pk = ?', [id]);
  run('DELETE FROM air_quality WHERE location_pk = ?', [id]);
  run('DELETE FROM weather_warning WHERE location_pk = ?', [id]);
  run('DELETE FROM locations WHERE id = ?', [id]);
  persist(true);
  return true;
}

export function saveWeatherPayload(
  kind: FetchKind,
  locationPk: number,
  payload: unknown
): void {
  const table = weatherTable(kind);
  run(
    `INSERT INTO ${table} (location_pk, payload, fetched_at)
     VALUES (?, ?, datetime('now', 'localtime'))
     ON CONFLICT(location_pk) DO UPDATE SET
       payload = excluded.payload,
       fetched_at = excluded.fetched_at`,
    [locationPk, JSON.stringify(payload)]
  );
  persist(true);
}

export function getWeatherPayload(
  kind: FetchKind,
  locationPk: number
): { payload: unknown; fetched_at: string } | null {
  const table = weatherTable(kind);
  const row = queryOne<{ payload: string; fetched_at: string }>(
    `SELECT payload, fetched_at FROM ${table} WHERE location_pk = ?`,
    [locationPk]
  );
  if (!row) return null;
  return { payload: JSON.parse(row.payload), fetched_at: row.fetched_at };
}

export function addFetchLog(input: {
  kind: FetchKind;
  location_id?: number | null;
  location_name?: string | null;
  success: boolean;
  message?: string;
  duration_ms?: number;
}): void {
  run(
    `INSERT INTO fetch_logs (kind, location_id, location_name, success, message, duration_ms)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      input.kind,
      input.location_id ?? null,
      input.location_name ?? null,
      input.success ? 1 : 0,
      input.message ?? '',
      input.duration_ms ?? 0,
    ]
  );
  purgeExpiredFetchLogs();
}

export function listFetchLogs(limit = 2000): FetchLogRow[] {
  purgeExpiredFetchLogs();
  return queryAll<FetchLogRow>(
    'SELECT * FROM fetch_logs ORDER BY id DESC LIMIT ?',
    [limit]
  );
}

export function roundCoord(value: number): number {
  return Math.round(value * 100) / 100;
}

function weatherTable(kind: FetchKind): string {
  if (kind === 'now') return 'weather_now';
  if (kind === 'daily') return 'weather_daily';
  if (kind === 'warning') return 'weather_warning';
  return 'air_quality';
}

export function clearBusinessData(): void {
  run('DELETE FROM weather_now');
  run('DELETE FROM weather_daily');
  run('DELETE FROM air_quality');
  run('DELETE FROM weather_warning');
  run('DELETE FROM fetch_logs');
  run('DELETE FROM locations');
  persist(true);
}

export function flushDb(): void {
  persist(true);
}
