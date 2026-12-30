import type Database from 'better-sqlite3'

export const migration = {
  version: '0005_center_runtime_config',
  up(db: Database.Database) {
    db.exec(`
      CREATE TABLE center_runtime_config (
        config_key TEXT PRIMARY KEY CHECK (config_key IN ('aas_enabled', 'daily_award_enabled')),
        config_value INTEGER NOT NULL CHECK (config_value IN (0, 1)),
        updated_at INTEGER NOT NULL
      ) STRICT;
    `)
  },
}
