import type Database from 'better-sqlite3'

export interface Migration {
  version: string
  up: (db: Database.Database) => void
}

export const migration: Migration = {
  version: '0006_item_templates',
  up(db) {
    db.exec(`
      ALTER TABLE game_inventory_items
        ADD COLUMN is_used INTEGER NOT NULL DEFAULT 0 CHECK (is_used IN (0, 1));

      CREATE TABLE game_item_templates (
        template_id INTEGER PRIMARY KEY,
        item_name TEXT NOT NULL,
        category_id INTEGER NOT NULL,
        can_equip INTEGER NOT NULL DEFAULT 0 CHECK (can_equip IN (0, 1)),
        need_level INTEGER NOT NULL DEFAULT 0 CHECK (need_level >= 0),
        bag_type INTEGER NOT NULL DEFAULT 0 CHECK (bag_type >= 0),
        max_count INTEGER NOT NULL DEFAULT 1 CHECK (max_count >= 1),
        is_ring INTEGER NOT NULL DEFAULT 0 CHECK (is_ring IN (0, 1)),
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      ) STRICT;

      CREATE INDEX idx_game_item_templates_category
        ON game_item_templates(category_id, can_equip, need_level);
    `)
  },
}
