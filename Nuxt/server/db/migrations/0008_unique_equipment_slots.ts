import type Database from 'better-sqlite3'

interface DuplicateEquipmentSlot {
  character_id: number
  place: number
  item_count: number
}

export const migration = {
  version: '0008_unique_equipment_slots',
  up(db: Database.Database): void {
    const duplicates = db.prepare(`
      SELECT character_id, place, COUNT(*) AS item_count
      FROM game_inventory_items
      WHERE bag_type = 0 AND is_equipped = 1
      GROUP BY character_id, place
      HAVING COUNT(*) > 1
      ORDER BY character_id, place
    `).all() as DuplicateEquipmentSlot[]

    if (duplicates.length > 0) {
      const details = duplicates
        .map(item => `character ${item.character_id} slot ${item.place} (${item.item_count} items)`)
        .join('; ')
      throw new Error(`Cannot enforce unique equipment slots until duplicate equipped items are resolved: ${details}.`)
    }

    db.exec(`
      CREATE UNIQUE INDEX idx_game_inventory_equipment_slot
      ON game_inventory_items (character_id, place)
      WHERE bag_type = 0 AND is_equipped = 1;
    `)
  },
}
