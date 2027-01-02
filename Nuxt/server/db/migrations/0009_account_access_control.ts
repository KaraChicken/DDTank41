import type Database from 'better-sqlite3'

export interface Migration {
  version: string
  up: (db: Database.Database) => void
}

export const migration: Migration = {
  version: '0009_account_access_control',
  up(db) {
    db.exec(`
      ALTER TABLE account_users
      ADD COLUMN is_banned INTEGER NOT NULL DEFAULT 0
      CHECK (is_banned IN (0, 1));
    `)
  },
}
