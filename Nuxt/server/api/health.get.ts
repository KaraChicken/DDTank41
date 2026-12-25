import { getDatabase } from '../db/connection'

export default defineEventHandler(() => {
  const db = getDatabase()
  const result = db.prepare('SELECT 1 AS ok').get() as { ok: number }

  return {
    status: result.ok === 1 ? 'ok' : 'error',
    database: 'sqlite',
    timestamp: new Date().toISOString(),
  }
})
