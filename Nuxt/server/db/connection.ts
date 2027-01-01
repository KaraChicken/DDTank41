import Database from 'better-sqlite3'
import { mkdirSync } from 'node:fs'
import { dirname, isAbsolute, resolve } from 'node:path'
import { runMigrations } from './migrate.ts'

let connection: Database.Database | undefined

export function getDatabase(): Database.Database {
  if (connection) return connection

  const configuredPath = String(process.env.NUXT_DB_PATH || useRuntimeConfig().databasePath || '')
  if (!configuredPath) {
    throw new Error('NUXT_DB_PATH must be configured for the SQLite database')
  }

  connection = openDatabase(configuredPath)
  return connection
}

export function openDatabase(configuredPath: string): Database.Database {
  if (!configuredPath) throw new Error('A SQLite database path is required.')

  const isInMemory = configuredPath === ':memory:'
  if (process.env.NODE_ENV === 'production' && (isInMemory || !isAbsolute(configuredPath))) {
    throw new Error('NUXT_DB_PATH must be an absolute file path in production')
  }

  const databasePath = isInMemory ? ':memory:' : resolve(configuredPath)
  if (!isInMemory) mkdirSync(dirname(databasePath), { recursive: true })

  const db = new Database(databasePath)
  db.pragma('foreign_keys = ON')
  db.pragma('busy_timeout = 5000')
  db.pragma('journal_mode = WAL')
  db.pragma('synchronous = NORMAL')

  const foreignKeysEnabled = db.pragma('foreign_keys', { simple: true })
  if (foreignKeysEnabled !== 1) {
    db.close()
    throw new Error('SQLite foreign key enforcement could not be enabled')
  }

  try {
    runMigrations(db)
  } catch (error) {
    db.close()
    throw error
  }

  return db
}
