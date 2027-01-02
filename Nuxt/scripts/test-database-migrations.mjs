import assert from 'node:assert/strict'
import Database from 'better-sqlite3'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { runMigrations } from '../server/db/migrate.ts'
import { openDatabase } from '../server/db/connection.ts'
import { migration as initialMigration } from '../server/db/migrations/0001_initial.ts'
import { migration as accountsMigration } from '../server/db/migrations/0002_accounts.ts'
import { migration as gameplayMigration } from '../server/db/migrations/0003_lobby_guild_inventory.ts'
import { migration as legacyAccountLinksMigration } from '../server/db/migrations/0004_legacy_account_links.ts'
import { migration as centerRuntimeConfigMigration } from '../server/db/migrations/0005_center_runtime_config.ts'
import { migration as itemTemplatesMigration } from '../server/db/migrations/0006_item_templates.ts'
import { migration as inventoryWireFieldsMigration } from '../server/db/migrations/0007_inventory_wire_fields.ts'

function createDatabase() {
  const db = new Database(':memory:')
  db.pragma('foreign_keys = ON')
  return db
}

function migrationVersions(db) {
  return db.prepare('SELECT version FROM schema_migrations ORDER BY version').all()
    .map(row => row.version)
}

// In-memory databases must remain in memory and still receive all migrations.
if (process.env.NODE_ENV !== 'production') {
  const memoryDb = openDatabase(':memory:')
  try {
    assert.deepEqual(migrationVersions(memoryDb), [
      '0001_initial',
      '0002_accounts',
      '0003_lobby_guild_inventory',
      '0004_legacy_account_links',
      '0005_center_runtime_config',
      '0006_item_templates',
      '0007_inventory_wire_fields',
      '0008_unique_equipment_slots',
      '0009_account_access_control',
      '0010_game_login_tickets',
      '0011_inventory_used_state',
    ])
    assert.equal(memoryDb.pragma('foreign_keys', { simple: true }), 1)
  } finally {
    memoryDb.close()
  }
}

const originalNodeEnv = process.env.NODE_ENV
try {
  process.env.NODE_ENV = 'production'
  assert.throws(
    () => openDatabase(':memory:'),
    /absolute file path in production/,
    'Production must not use a non-persistent in-memory database',
  )
  assert.throws(
    () => openDatabase('relative.sqlite'),
    /absolute file path in production/,
    'Production database paths must be absolute',
  )
} finally {
  if (originalNodeEnv === undefined) delete process.env.NODE_ENV
  else process.env.NODE_ENV = originalNodeEnv
}

// Fresh database: all migrations apply and register exactly once.
const db = createDatabase()
try {
  runMigrations(db)
  const firstRun = migrationVersions(db)
  assert.deepEqual(firstRun, [
    '0001_initial',
    '0002_accounts',
    '0003_lobby_guild_inventory',
    '0004_legacy_account_links',
    '0005_center_runtime_config',
    '0006_item_templates',
    '0007_inventory_wire_fields',
    '0008_unique_equipment_slots',
    '0009_account_access_control',
      '0010_game_login_tickets',
      '0011_inventory_used_state',
  ])

  runMigrations(db)
  assert.deepEqual(migrationVersions(db), firstRun, 'Re-running migrations must be idempotent')

  const tables = new Set((db.prepare(
    "SELECT name FROM sqlite_master WHERE type = 'table'",
  ).all()).map(row => row.name))
  for (const table of [
    'game_servers',
    'account_users',
    'account_sessions',
    'game_characters',
    'game_guilds',
    'game_guild_members',
    'game_guild_applications',
    'game_inventory_items',
    'legacy_account_links',
    'center_runtime_config',
    'game_item_templates',
    'game_login_tickets',
  ]) {
    assert.ok(tables.has(table), `Expected migrated table: ${table}`)
  }

  const now = Date.now()
  const account = db.prepare(`
    INSERT INTO account_users
      (username, username_normalized, email, email_normalized, password_hash, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run('migration_test', 'migration_test', 'migration@example.test', 'migration@example.test', 'test-hash', now, now)

  assert.equal(
    db.prepare('SELECT is_banned FROM account_users WHERE id = ?').get(account.lastInsertRowid).is_banned,
    0,
    'New and migrated accounts default to the unbanned state',
  )
  db.prepare('UPDATE account_users SET is_banned = 1 WHERE id = ?').run(account.lastInsertRowid)
  assert.equal(
    db.prepare('SELECT is_banned FROM account_users WHERE id = ?').get(account.lastInsertRowid).is_banned,
    1,
    'The game login can enforce the legacy forbidden-account state',
  )

  const ticketHash = 'a'.repeat(64)
  db.prepare(`
    INSERT INTO game_login_tickets (token_hash, account_id, expires_at, created_at)
    VALUES (?, ?, ?, ?)
  `).run(ticketHash, account.lastInsertRowid, now + 60_000, now)
  assert.equal(
    db.prepare(`
      UPDATE game_login_tickets SET consumed_at = ?
      WHERE token_hash = ? AND account_id = ? AND expires_at > ? AND consumed_at IS NULL
    `).run(now, ticketHash, account.lastInsertRowid, now).changes,
    1,
    'A valid game login ticket can be consumed once',
  )
  assert.equal(
    db.prepare(`
      UPDATE game_login_tickets SET consumed_at = ?
      WHERE token_hash = ? AND account_id = ? AND expires_at > ? AND consumed_at IS NULL
    `).run(now + 1, ticketHash, account.lastInsertRowid, now + 1).changes,
    0,
    'A consumed game login ticket cannot be replayed',
  )

  assert.throws(
    () => db.prepare(`
      INSERT INTO account_sessions (token_hash, account_id, expires_at, created_at)
      VALUES (?, ?, ?, ?)
    `).run('orphan-session', -999, now + 1000, now),
    error => error.code === 'SQLITE_CONSTRAINT_FOREIGNKEY',
    'Account sessions must reject missing account owners',
  )

  assert.throws(
    () => db.prepare(`
      INSERT INTO game_inventory_items (character_id, template_id, item_name, begin_at, count)
      VALUES (?, ?, ?, ?, ?)
    `).run(-999, 1, 'orphan-item', now, 1),
    error => error.code === 'SQLITE_CONSTRAINT_FOREIGNKEY',
    'Inventory items must reject missing character owners',
  )

  db.prepare(`
    INSERT INTO game_characters (account_id, nickname, created_at, updated_at)
    VALUES (?, ?, ?, ?)
  `).run(account.lastInsertRowid, 'migration_character', now, now)

  const insertEquippedItem = db.prepare(`
    INSERT INTO game_inventory_items
      (character_id, template_id, item_name, begin_at, count, bag_type, place, is_equipped)
    VALUES (1, ?, ?, ?, 1, 0, 7, 1)
  `)
  insertEquippedItem.run(101, 'equipped-slot-a', now)
  assert.throws(
    () => insertEquippedItem.run(102, 'equipped-slot-b', now),
    error => error.code === 'SQLITE_CONSTRAINT_UNIQUE',
    'A character cannot equip two items in the same equipment slot',
  )

  assert.throws(
    () => db.prepare(`
      INSERT INTO game_inventory_items (character_id, template_id, item_name, begin_at, count)
      VALUES (1, 1, 'invalid-count', ?, -1)
    `).run(now),
    error => error.code === 'SQLITE_CONSTRAINT_CHECK',
    'Inventory item count must not be negative',
  )

  const secondAccount = db.prepare(`
    INSERT INTO account_users
      (username, username_normalized, email, email_normalized, password_hash, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run('migration_test_2', 'migration_test_2', 'migration2@example.test', 'migration2@example.test', 'test-hash', now, now)

  const insertLegacyLink = db.prepare(`
    INSERT INTO legacy_account_links
      (account_id, source_namespace, legacy_subject_id, verification_method, verified_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `)
  insertLegacyLink.run(account.lastInsertRowid, 'Db_Membership', 'legacy-user-42', 'legacy_password', now, now)

  assert.throws(
    () => insertLegacyLink.run(secondAccount.lastInsertRowid, 'Db_Membership', 'legacy-user-42', 'admin_review', now, now),
    error => error.code === 'SQLITE_CONSTRAINT_UNIQUE',
    'One legacy identity must not be linked to multiple new accounts',
  )
  assert.throws(
    () => insertLegacyLink.run(account.lastInsertRowid, 'Db_Membership', 'legacy-user-43', 'admin_review', now, now),
    error => error.code === 'SQLITE_CONSTRAINT_UNIQUE',
    'One account must not receive multiple identities from the same namespace',
  )
  assert.throws(
    () => insertLegacyLink.run(account.lastInsertRowid, 'Db_Membership', 'legacy-user-44', 'unverified', now, now),
    error => error.code === 'SQLITE_CONSTRAINT_CHECK',
    'Legacy links must use an explicitly supported verification method',
  )
  assert.throws(
    () => insertLegacyLink.run(-999, 'Db_Membership', 'legacy-user-45', 'admin_review', now, now),
    error => error.code === 'SQLITE_CONSTRAINT_FOREIGNKEY',
    'Legacy links must reference an existing account',
  )

  assert.deepEqual(db.pragma('foreign_key_check'), [], 'Migrated schema must have no foreign-key violations')
} finally {
  db.close()
}

// Refuse to start an older application against a database with unknown future migrations.
const unknownMigrationDb = createDatabase()
try {
  unknownMigrationDb.exec(`
    CREATE TABLE schema_migrations (
      version TEXT PRIMARY KEY,
      applied_at INTEGER NOT NULL
    ) STRICT;
  `)
  unknownMigrationDb.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run('9999_future', Date.now())
  assert.throws(
    () => runMigrations(unknownMigrationDb),
    /unsupported by this application/,
    'Unknown future migrations must stop application startup',
  )
  assert.equal(
    unknownMigrationDb.prepare("SELECT COUNT(*) AS count FROM sqlite_master WHERE type = 'table' AND name = 'account_users'").get().count,
    0,
    'Unknown migration detection must happen before schema changes',
  )
} finally {
  unknownMigrationDb.close()
}

// Refuse migration histories with gaps instead of applying older migrations after newer ones.
const gapMigrationDb = createDatabase()
try {
  gapMigrationDb.exec(`
    CREATE TABLE schema_migrations (
      version TEXT PRIMARY KEY,
      applied_at INTEGER NOT NULL
    ) STRICT;
  `)
  const record = gapMigrationDb.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)')
  record.run('0001_initial', Date.now())
  record.run('0003_lobby_guild_inventory', Date.now())
  assert.throws(
    () => runMigrations(gapMigrationDb),
    /not a contiguous prefix/,
    'Migration gaps must stop startup before applying schema changes',
  )
  assert.equal(
    gapMigrationDb.prepare("SELECT COUNT(*) AS count FROM sqlite_master WHERE type = 'table' AND name = 'account_users'").get().count,
    0,
    'Migration gap detection must happen before schema changes',
  )
} finally {
  gapMigrationDb.close()
}

// Refuse to create the equipment-slot index when an existing database contains duplicate equipped items.
const duplicateEquipmentDb = createDatabase()
try {
  duplicateEquipmentDb.exec(`
    CREATE TABLE schema_migrations (
      version TEXT PRIMARY KEY,
      applied_at INTEGER NOT NULL
    ) STRICT;
  `)
  for (const item of [
    initialMigration,
    accountsMigration,
    gameplayMigration,
    legacyAccountLinksMigration,
    centerRuntimeConfigMigration,
    itemTemplatesMigration,
    inventoryWireFieldsMigration,
  ]) {
    item.up(duplicateEquipmentDb)
    duplicateEquipmentDb.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(item.version, Date.now())
  }
  const now = Date.now()
  const account = duplicateEquipmentDb.prepare(`
    INSERT INTO account_users
      (username, username_normalized, email, email_normalized, password_hash, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run('duplicate_slot_user', 'duplicate_slot_user', 'duplicate_slot@example.test', 'duplicate_slot@example.test', 'test-hash', now, now)
  const character = duplicateEquipmentDb.prepare(`
    INSERT INTO game_characters (account_id, nickname, created_at, updated_at)
    VALUES (?, ?, ?, ?)
  `).run(account.lastInsertRowid, 'duplicate_slot_character', now, now)
  const insertDuplicate = duplicateEquipmentDb.prepare(`
    INSERT INTO game_inventory_items
      (character_id, template_id, item_name, begin_at, count, bag_type, place, is_equipped)
    VALUES (?, ?, ?, ?, 1, 0, 7, 1)
  `)
  insertDuplicate.run(character.lastInsertRowid, 801, 'duplicate-slot-a', now)
  insertDuplicate.run(character.lastInsertRowid, 802, 'duplicate-slot-b', now)

  assert.throws(
    () => runMigrations(duplicateEquipmentDb),
    /duplicate equipped items are resolved/,
    'Migration must report existing duplicate equipment slots instead of discarding items',
  )
  assert.equal(migrationVersions(duplicateEquipmentDb).includes('0008_unique_equipment_slots'), false)
  assert.equal(
    duplicateEquipmentDb.prepare('SELECT COUNT(*) AS count FROM game_inventory_items WHERE character_id = ?').get(character.lastInsertRowid).count,
    2,
    'Failed equipment migration must preserve all existing inventory items',
  )
} finally {
  duplicateEquipmentDb.close()
}

// Upgrade an existing v3 database without losing account or character rows.
const upgradeDb = createDatabase()
try {
  upgradeDb.exec(`
    CREATE TABLE schema_migrations (
      version TEXT PRIMARY KEY,
      applied_at INTEGER NOT NULL
    ) STRICT;
  `)
  for (const item of [initialMigration, accountsMigration, gameplayMigration]) {
    item.up(upgradeDb)
    upgradeDb.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(item.version, Date.now())
  }

  const now = Date.now()
  const existingAccount = upgradeDb.prepare(`
    INSERT INTO account_users
      (username, username_normalized, email, email_normalized, password_hash, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run('upgrade_user', 'upgrade_user', 'upgrade@example.test', 'upgrade@example.test', 'existing-hash', now, now)
  upgradeDb.prepare(`
    INSERT INTO game_characters (account_id, nickname, created_at, updated_at)
    VALUES (?, ?, ?, ?)
  `).run(existingAccount.lastInsertRowid, 'upgrade_character', now, now)

  runMigrations(upgradeDb)
  assert.deepEqual(migrationVersions(upgradeDb), [
    '0001_initial',
    '0002_accounts',
    '0003_lobby_guild_inventory',
    '0004_legacy_account_links',
    '0005_center_runtime_config',
    '0006_item_templates',
    '0007_inventory_wire_fields',
    '0008_unique_equipment_slots',
    '0009_account_access_control',
      '0010_game_login_tickets',
      '0011_inventory_used_state',
  ])
  assert.equal(
    upgradeDb.prepare('SELECT username FROM account_users WHERE id = ?').get(existingAccount.lastInsertRowid).username,
    'upgrade_user',
    'Upgrading v3 to the current schema must preserve existing account rows',
  )
  assert.equal(
    upgradeDb.prepare('SELECT nickname FROM game_characters WHERE account_id = ?').get(existingAccount.lastInsertRowid).nickname,
    'upgrade_character',
    'Upgrading v3 to the current schema must preserve existing character rows',
  )
  assert.deepEqual(upgradeDb.pragma('foreign_key_check'), [])
} finally {
  upgradeDb.close()
}

// Upgrade an existing v5 database and preserve inventory rows while adding item-use state.
const upgradeV5Db = createDatabase()
try {
  upgradeV5Db.exec(`
    CREATE TABLE schema_migrations (
      version TEXT PRIMARY KEY,
      applied_at INTEGER NOT NULL
    ) STRICT;
  `)
  for (const item of [
    initialMigration,
    accountsMigration,
    gameplayMigration,
    legacyAccountLinksMigration,
    centerRuntimeConfigMigration,
  ]) {
    item.up(upgradeV5Db)
    upgradeV5Db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(item.version, Date.now())
  }

  const now = Date.now()
  const account = upgradeV5Db.prepare(`
    INSERT INTO account_users
      (username, username_normalized, email, email_normalized, password_hash, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run('v5_user', 'v5_user', 'v5@example.test', 'v5@example.test', 'existing-hash', now, now)
  const character = upgradeV5Db.prepare(`
    INSERT INTO game_characters (account_id, nickname, created_at, updated_at)
    VALUES (?, ?, ?, ?)
  `).run(account.lastInsertRowid, 'v5_character', now, now)
  const item = upgradeV5Db.prepare(`
    INSERT INTO game_inventory_items (character_id, template_id, item_name, category_id, bag_type, place, begin_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(character.lastInsertRowid, 701, 'existing-item', 1, 0, 31, now)

  runMigrations(upgradeV5Db)
  const migratedItem = upgradeV5Db.prepare(`SELECT item_name, is_used, is_judge, strengthen_exp,
    strengthen_times, hole5_level, hole5_exp, hole6_level, hole6_exp,
    gold_valid_days, gold_begin_at, latent_energy_current, latent_energy_new,
    latent_energy_end_at FROM game_inventory_items WHERE id = ?`).get(item.lastInsertRowid)
  assert.equal(migratedItem.item_name, 'existing-item', 'v5 upgrade must preserve existing inventory rows')
  assert.equal(migratedItem.is_used, 0, 'Existing items start with unused validity state')
  assert.equal(migratedItem.is_judge, 0)
  assert.equal(migratedItem.strengthen_exp, 0)
  assert.equal(migratedItem.strengthen_times, 0)
  assert.equal(migratedItem.hole5_level, 0)
  assert.equal(migratedItem.hole5_exp, 0)
  assert.equal(migratedItem.hole6_level, 0)
  assert.equal(migratedItem.hole6_exp, 0)
  assert.equal(migratedItem.gold_valid_days, 0)
  assert.equal(migratedItem.gold_begin_at, 0)
  assert.equal(migratedItem.latent_energy_current, '')
  assert.equal(migratedItem.latent_energy_new, '')
  assert.equal(migratedItem.latent_energy_end_at, 0)
  assert.ok(upgradeV5Db.prepare('SELECT 1 FROM sqlite_master WHERE type = ? AND name = ?').get('table', 'game_item_templates'))
  const templateColumns = new Set(upgradeV5Db.pragma('table_info(game_item_templates)').map(column => column.name))
  assert.ok(templateColumns.has('pic'), 'Item template must store the SWF display picture')
  assert.ok(templateColumns.has('refinery_level'), 'Item template must store refinery level')
  assert.deepEqual(upgradeV5Db.pragma('foreign_key_check'), [])
} finally {
  upgradeV5Db.close()
}

// Exercise a file-backed SQLite backup and restore round-trip.
const backupDirectory = mkdtempSync(join(tmpdir(), 'ddtank-sqlite-backup-'))
let backupSource
let restoredDb
try {
  const sourcePath = join(backupDirectory, 'source.sqlite')
  const backupPath = join(backupDirectory, 'backup.sqlite')
  backupSource = new Database(sourcePath)
  backupSource.pragma('foreign_keys = ON')
  runMigrations(backupSource)
  const now = Date.now()
  const backupAccount = backupSource.prepare(`
    INSERT INTO account_users
      (username, username_normalized, email, email_normalized, password_hash, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run('backup_user', 'backup_user', 'backup@example.test', 'backup@example.test', 'backup-hash', now, now)
  await backupSource.backup(backupPath)
  backupSource.close()
  backupSource = undefined

  restoredDb = new Database(backupPath)
  restoredDb.pragma('foreign_keys = ON')
  assert.equal(
    restoredDb.prepare('SELECT username FROM account_users WHERE id = ?').get(backupAccount.lastInsertRowid).username,
    'backup_user',
    'Restored SQLite backup must preserve account data',
  )
  assert.deepEqual(restoredDb.pragma('foreign_key_check'), [])
  assert.equal(restoredDb.pragma('integrity_check')[0].integrity_check, 'ok')
} finally {
  restoredDb?.close()
  backupSource?.close()
  rmSync(backupDirectory, { recursive: true, force: true })
}

// A failing migration must roll back its DDL and must not be marked as applied.
const rollbackDb = createDatabase()
try {
  rollbackDb.exec(`
    CREATE TABLE migration_sentinel (id INTEGER);
    CREATE INDEX idx_account_sessions_expiry ON migration_sentinel(id);
  `)
  assert.throws(() => runMigrations(rollbackDb), /already exists/)

  assert.deepEqual(migrationVersions(rollbackDb), ['0001_initial'])
  for (const table of ['account_users', 'account_sessions']) {
    const created = rollbackDb.prepare(
      'SELECT 1 FROM sqlite_master WHERE type = \'table\' AND name = ?',
    ).get(table)
    assert.equal(created, undefined, `DDL for ${table} from a failed migration must roll back`)
  }

  rollbackDb.exec('DROP INDEX idx_account_sessions_expiry; DROP TABLE migration_sentinel;')
  runMigrations(rollbackDb)
  assert.deepEqual(migrationVersions(rollbackDb), [
    '0001_initial',
    '0002_accounts',
    '0003_lobby_guild_inventory',
    '0004_legacy_account_links',
    '0005_center_runtime_config',
    '0006_item_templates',
    '0007_inventory_wire_fields',
    '0008_unique_equipment_slots',
    '0009_account_access_control',
      '0010_game_login_tickets',
      '0011_inventory_used_state',
  ])
  assert.deepEqual(rollbackDb.pragma('foreign_key_check'), [])
} finally {
  rollbackDb.close()
}

console.log('PASS: fresh SQLite migration sequence')
console.log('PASS: migration rerun idempotency')
console.log('PASS: v3-to-current upgrade preserves existing accounts and characters')
console.log('PASS: v5-to-current upgrade preserves inventory and adds all SWF inventory wire fields')
console.log('PASS: foreign-key and CHECK constraints')
console.log('PASS: verified legacy account identity uniqueness and ownership constraints')
console.log('PASS: failed migration DDL and version rollback')
console.log('PASS: successful migration retry after rollback')
console.log('PASS: SQLite file backup and restore integrity round-trip')
