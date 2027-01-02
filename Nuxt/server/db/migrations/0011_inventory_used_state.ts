import type Database from 'better-sqlite3'

export const migration = {
  version: '0011_inventory_used_state',
  up(db: Database.Database): void {
    db.exec(`
      ALTER TABLE game_inventory_items
        ADD COLUMN is_used INTEGER NOT NULL DEFAULT 0 CHECK (is_used IN (0, 1));
    `)
  },
}
