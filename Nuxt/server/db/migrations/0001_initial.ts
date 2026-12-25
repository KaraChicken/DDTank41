import type Database from 'better-sqlite3'

export interface Migration {
  version: string
  up: (db: Database.Database) => void
}

export const migration: Migration = {
  version: '0001_initial',
  up(db) {
    db.exec(`
      CREATE TABLE game_servers (
        id INTEGER PRIMARY KEY,
        server_code TEXT NOT NULL UNIQUE,
        display_name TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'disabled'
          CHECK (status IN ('enabled', 'disabled', 'maintenance')),
        legacy_server_id TEXT,
        launch_config_json TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      ) STRICT;

      CREATE INDEX idx_game_servers_status_code
        ON game_servers(status, server_code);
    `)
  },
}
