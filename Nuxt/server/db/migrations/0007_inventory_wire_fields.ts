import type Database from 'better-sqlite3'

export interface Migration {
  version: string
  up: (db: Database.Database) => void
}

/**
 * Persist the instance/template attributes emitted by the legacy SWF inventory
 * packet serializers (GRID_GOODS and ITEM_EQUIP).
 */
export const migration: Migration = {
  version: '0007_inventory_wire_fields',
  up(db) {
    db.exec(`
      ALTER TABLE game_inventory_items
        ADD COLUMN is_judge INTEGER NOT NULL DEFAULT 0 CHECK (is_judge IN (0, 1));
      ALTER TABLE game_inventory_items
        ADD COLUMN strengthen_exp INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE game_inventory_items
        ADD COLUMN strengthen_times INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE game_inventory_items
        ADD COLUMN hole5_level INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE game_inventory_items
        ADD COLUMN hole5_exp INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE game_inventory_items
        ADD COLUMN hole6_level INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE game_inventory_items
        ADD COLUMN hole6_exp INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE game_inventory_items
        ADD COLUMN gold_template_id INTEGER REFERENCES game_item_templates(template_id);
      ALTER TABLE game_inventory_items
        ADD COLUMN gold_valid_days INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE game_inventory_items
        ADD COLUMN gold_begin_at INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE game_inventory_items
        ADD COLUMN latent_energy_current TEXT NOT NULL DEFAULT '';
      ALTER TABLE game_inventory_items
        ADD COLUMN latent_energy_new TEXT NOT NULL DEFAULT '';
      ALTER TABLE game_inventory_items
        ADD COLUMN latent_energy_end_at INTEGER NOT NULL DEFAULT 0;

      ALTER TABLE game_item_templates
        ADD COLUMN pic TEXT NOT NULL DEFAULT '';
      ALTER TABLE game_item_templates
        ADD COLUMN refinery_level INTEGER NOT NULL DEFAULT 0;
    `)
  },
}
