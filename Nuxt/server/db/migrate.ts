import type Database from 'better-sqlite3'
import { migration as initialMigration } from './migrations/0001_initial.ts'
import { migration as accountsMigration } from './migrations/0002_accounts.ts'
import { migration as gameplayMigration } from './migrations/0003_lobby_guild_inventory.ts'
import { migration as legacyAccountLinksMigration } from './migrations/0004_legacy_account_links.ts'
import { migration as centerRuntimeConfigMigration } from './migrations/0005_center_runtime_config.ts'
import { migration as itemTemplatesMigration } from './migrations/0006_item_templates.ts'
import { migration as inventoryWireFieldsMigration } from './migrations/0007_inventory_wire_fields.ts'
import { migration as uniqueEquipmentSlotsMigration } from './migrations/0008_unique_equipment_slots.ts'
import { migration as accountAccessControlMigration } from './migrations/0009_account_access_control.ts'
import { migration as gameLoginTicketsMigration } from './migrations/0010_game_login_tickets.ts'
import { migration as inventoryUsedStateMigration } from './migrations/0011_inventory_used_state.ts'

const migrations = [initialMigration, accountsMigration, gameplayMigration, legacyAccountLinksMigration, centerRuntimeConfigMigration, itemTemplatesMigration, inventoryWireFieldsMigration, uniqueEquipmentSlotsMigration, accountAccessControlMigration, gameLoginTicketsMigration, inventoryUsedStateMigration]

export function runMigrations(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version TEXT PRIMARY KEY,
      applied_at INTEGER NOT NULL
    ) STRICT;
  `)

  const appliedVersions = new Set(
    (db.prepare('SELECT version FROM schema_migrations').all() as Array<{ version: string }>)
      .map(row => row.version),
  )
  const knownVersions = new Set(migrations.map(item => item.version))
  const unknownVersions = [...appliedVersions].filter(version => !knownVersions.has(version))
  if (unknownVersions.length > 0) {
    throw new Error(`Database contains migration versions unsupported by this application: ${unknownVersions.join(', ')}.`)
  }

  let foundPendingMigration = false
  for (const item of migrations) {
    if (!appliedVersions.has(item.version)) {
      foundPendingMigration = true
    } else if (foundPendingMigration) {
      throw new Error('Database migration history is not a contiguous prefix; refusing to apply migrations out of order.')
    }
  }

  const hasMigration = db.prepare(
    'SELECT 1 FROM schema_migrations WHERE version = ?',
  )

  const recordMigration = db.prepare(
    'INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)',
  )

  for (const item of migrations) {
    const apply = db.transaction(() => {
      if (hasMigration.get(item.version)) return
      item.up(db)
      recordMigration.run(item.version, Date.now())
    })

    apply.immediate()
  }
}
