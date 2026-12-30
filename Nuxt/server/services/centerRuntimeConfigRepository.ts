import type Database from 'better-sqlite3'

export interface CenterRuntimeConfig {
  aasState: boolean
  dailyAwardState: boolean
}

type CenterConfigKey = 'aas_enabled' | 'daily_award_enabled'

function readConfigValue(db: Database.Database, key: CenterConfigKey, fallback: boolean): boolean {
  const row = db.prepare(
    'SELECT config_value FROM center_runtime_config WHERE config_key = ?',
  ).get(key) as { config_value: number } | undefined
  return row ? row.config_value === 1 : fallback
}

function saveConfigValue(db: Database.Database, key: CenterConfigKey, value: boolean): void {
  db.prepare(`
    INSERT INTO center_runtime_config (config_key, config_value, updated_at)
    VALUES (?, ?, ?)
    ON CONFLICT(config_key) DO UPDATE SET
      config_value = excluded.config_value,
      updated_at = excluded.updated_at
  `).run(key, value ? 1 : 0, Date.now())
}

export function loadCenterRuntimeConfig(
  db: Database.Database,
  fallback: CenterRuntimeConfig,
): CenterRuntimeConfig {
  return {
    aasState: readConfigValue(db, 'aas_enabled', fallback.aasState),
    dailyAwardState: readConfigValue(db, 'daily_award_enabled', fallback.dailyAwardState),
  }
}

export function saveCenterRuntimeConfig(
  db: Database.Database,
  type: number,
  state: boolean,
): boolean {
  if (type === 1) saveConfigValue(db, 'aas_enabled', state)
  else if (type === 2) saveConfigValue(db, 'daily_award_enabled', state)
  else return false
  return true
}
