import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const directory = mkdtempSync(join(tmpdir(), 'ddtank-login-auth-'))
process.env.NUXT_DB_PATH = join(directory, 'login.sqlite')
process.env.NODE_ENV = 'test'

const { getDatabase } = await import('../server/db/connection.ts')
const { hashPassword, issueGameLoginTicket } = await import('../server/utils/auth.ts')
const { authenticateSqliteGameAccount } = await import('../server/protocol/legacyLogin.ts')
const db = getDatabase()
try {
  const now = Date.now()
  const password = 'Strong-Test-Password!'
  const passwordHash = await hashPassword(password)
  const accountId = Number(db.prepare(`
    INSERT INTO account_users
      (username, username_normalized, email, email_normalized, password_hash, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run('flash-login', 'flash-login', 'flash-login@example.test', 'flash-login@example.test', passwordHash, now, now).lastInsertRowid)
  const characterId = Number(db.prepare(`
    INSERT INTO game_characters (account_id, nickname, created_at, updated_at)
    VALUES (?, ?, ?, ?)
  `).run(accountId, 'FlashTester', now, now).lastInsertRowid)

  const ticket = 'ABCDEF01-2345-6789-ABCD-EF0123456789'
  issueGameLoginTicket(accountId, ticket, now + 60_000)
  const ticketLogin = await authenticateSqliteGameAccount('flash-login', ticket)
  assert.equal(ticketLogin?.characterId, characterId, 'A launch ticket authenticates the SQLite character.')
  assert.equal(ticketLogin?.nickname, 'FlashTester')
  assert.equal(await authenticateSqliteGameAccount('flash-login', ticket), null, 'The same launch ticket cannot be replayed.')

  const passwordLogin = await authenticateSqliteGameAccount('flash-login', password)
  assert.equal(passwordLogin?.characterId, characterId, 'Direct account password remains supported.')

  db.prepare('UPDATE account_users SET is_banned = 1 WHERE id = ?').run(accountId)
  const banned = await authenticateSqliteGameAccount('flash-login', password)
  assert.equal(banned?.isBanned, true, 'The legacy forbidden-account state is enforced before Center registration.')
} finally {
  db.close()
  rmSync(directory, { recursive: true, force: true })
}

console.log('PASS: Flash TCP authentication accepts one-time launch tickets and account passwords')
console.log('PASS: launch tickets are single-use and banned accounts are rejected')
