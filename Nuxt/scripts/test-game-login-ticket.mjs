import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const directory = mkdtempSync(join(tmpdir(), 'ddtank-game-login-ticket-'))
process.env.NUXT_DB_PATH = join(directory, 'tickets.sqlite')
process.env.NODE_ENV = 'test'

const { getDatabase } = await import('../server/db/connection.ts')
const { issueGameLoginTicket, consumeGameLoginTicket } = await import('../server/utils/auth.ts')
const db = getDatabase()
try {
  const now = Date.now()
  const accountId = Number(db.prepare(`
    INSERT INTO account_users
      (username, username_normalized, email, email_normalized, password_hash, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run('ticket-user', 'ticket-user', 'ticket@example.test', 'ticket@example.test', 'test-hash', now, now).lastInsertRowid)

  const ticket = '7A1B-2C3D-4E5F-6789'
  issueGameLoginTicket(accountId, ticket, now + 60_000)
  const stored = db.prepare('SELECT token_hash, consumed_at FROM game_login_tickets WHERE account_id = ?').get(accountId)
  assert.notEqual(stored.token_hash, ticket, 'Only the SHA-256 digest is persisted.')
  assert.equal(stored.consumed_at, null)
  assert.equal(consumeGameLoginTicket(accountId, ticket), true, 'A valid ticket is accepted.')
  assert.equal(consumeGameLoginTicket(accountId, ticket), false, 'A ticket cannot be replayed.')
  assert.equal(consumeGameLoginTicket(accountId + 1, 'another'), false, 'Tickets are bound to an account.')
  assert.throws(() => issueGameLoginTicket(accountId, 'expired-ticket', now - 1), /Invalid game login ticket/)
} finally {
  db.close()
  rmSync(directory, { recursive: true, force: true })
}

console.log('PASS: direct Flash login tickets are hashed, account-bound and single-use')
