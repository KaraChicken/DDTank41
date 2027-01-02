import type Database from 'better-sqlite3'

export interface Migration {
  version: string
  up: (db: Database.Database) => void
}

export const migration: Migration = {
  version: '0010_game_login_tickets',
  up(db) {
    db.exec(`
      CREATE TABLE game_login_tickets (
        token_hash TEXT PRIMARY KEY,
        account_id INTEGER NOT NULL REFERENCES account_users(id) ON DELETE CASCADE,
        expires_at INTEGER NOT NULL,
        consumed_at INTEGER,
        created_at INTEGER NOT NULL
      ) STRICT;

      CREATE INDEX idx_game_login_tickets_expiry
        ON game_login_tickets(expires_at);
    `)
  },
}
