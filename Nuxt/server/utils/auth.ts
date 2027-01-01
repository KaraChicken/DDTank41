import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { deleteCookie, getCookie, getRequestURL, setCookie, type H3Event } from 'h3'
import { getDatabase } from '../db/connection'

const SESSION_COOKIE = 'ddtank_session'
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7
const PASSWORD_KEY_LENGTH = 64
const PASSWORD_SCRYPT_OPTIONS = { N: 16_384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }

function derivePasswordKey(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, PASSWORD_KEY_LENGTH, PASSWORD_SCRYPT_OPTIONS, (error, derivedKey) => {
      if (error) reject(error)
      else resolve(derivedKey as Buffer)
    })
  })
}

export interface AuthenticatedAccount {
  id: number
  username: string
  email: string
}

interface AccountRow extends AuthenticatedAccount {
  password_hash: string
}

function normalize(value: string): string {
  return value.trim().toLowerCase()
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16)
  const derivedKey = await derivePasswordKey(password, salt)
  return `scrypt${salt.toString('hex')}${derivedKey.toString('hex')}`
}

export async function verifyPassword(password: string, encoded: string): Promise<boolean> {
  const parts = encoded.split('

function hashSessionToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

export function createAccountSession(event: H3Event, accountId: number): void {
  const token = randomBytes(32).toString('base64url')
  const now = Date.now()
  const expiresAt = now + SESSION_TTL_SECONDS * 1000
  const db = getDatabase()

  db.prepare('DELETE FROM account_sessions WHERE expires_at <= ?').run(now)
  db.prepare(
    'INSERT INTO account_sessions (token_hash, account_id, expires_at, created_at) VALUES (?, ?, ?, ?)',
  ).run(hashSessionToken(token), accountId, expiresAt, now)

  setCookie(event, SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production' || getRequestURL(event).protocol === 'https:',
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_TTL_SECONDS,
  })
}

export function getAuthenticatedAccount(event: H3Event): AuthenticatedAccount | null {
  const token = getCookie(event, SESSION_COOKIE)
  if (!token) return null

  const now = Date.now()
  const row = getDatabase().prepare(`
    SELECT users.id, users.username, users.email
    FROM account_sessions AS sessions
    INNER JOIN account_users AS users ON users.id = sessions.account_id
    WHERE sessions.token_hash = ? AND sessions.expires_at > ?
  `).get(hashSessionToken(token), now) as AuthenticatedAccount | undefined

  if (!row) {
    getDatabase().prepare('DELETE FROM account_sessions WHERE token_hash = ?').run(hashSessionToken(token))
    deleteCookie(event, SESSION_COOKIE, { path: '/' })
    return null
  }

  return row
}

export function destroyAccountSession(event: H3Event): void {
  const token = getCookie(event, SESSION_COOKIE)
  if (token) {
    getDatabase().prepare('DELETE FROM account_sessions WHERE token_hash = ?').run(hashSessionToken(token))
  }
  deleteCookie(event, SESSION_COOKIE, { path: '/' })
}

export function findAccountByIdentifier(identifier: string): AccountRow | undefined {
  const normalized = normalize(identifier)
  return getDatabase().prepare(`
    SELECT id, username, email, password_hash
    FROM account_users
    WHERE username_normalized = ? OR email_normalized = ?
  `).get(normalized, normalized) as AccountRow | undefined
}
)
  const saltHex = parts[1]
  const keyHex = parts[2]
  if (parts.length !== 3 || parts[0] !== 'scrypt' || !saltHex || !keyHex) return false

  try {
    const salt = Buffer.from(saltHex, 'hex')
    const expected = Buffer.from(keyHex, 'hex')
    if (salt.length !== 16 || expected.length !== PASSWORD_KEY_LENGTH) return false
    const actual = await derivePasswordKey(password, salt)
    return timingSafeEqual(actual, expected)
  } catch {
    return false
  }
}

function hashSessionToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

export function createAccountSession(event: H3Event, accountId: number): void {
  const token = randomBytes(32).toString('base64url')
  const now = Date.now()
  const expiresAt = now + SESSION_TTL_SECONDS * 1000
  const db = getDatabase()

  db.prepare('DELETE FROM account_sessions WHERE expires_at <= ?').run(now)
  db.prepare(
    'INSERT INTO account_sessions (token_hash, account_id, expires_at, created_at) VALUES (?, ?, ?, ?)',
  ).run(hashSessionToken(token), accountId, expiresAt, now)

  setCookie(event, SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production' || getRequestURL(event).protocol === 'https:',
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_TTL_SECONDS,
  })
}

export function getAuthenticatedAccount(event: H3Event): AuthenticatedAccount | null {
  const token = getCookie(event, SESSION_COOKIE)
  if (!token) return null

  const now = Date.now()
  const row = getDatabase().prepare(`
    SELECT users.id, users.username, users.email
    FROM account_sessions AS sessions
    INNER JOIN account_users AS users ON users.id = sessions.account_id
    WHERE sessions.token_hash = ? AND sessions.expires_at > ?
  `).get(hashSessionToken(token), now) as AuthenticatedAccount | undefined

  if (!row) {
    getDatabase().prepare('DELETE FROM account_sessions WHERE token_hash = ?').run(hashSessionToken(token))
    deleteCookie(event, SESSION_COOKIE, { path: '/' })
    return null
  }

  return row
}

export function destroyAccountSession(event: H3Event): void {
  const token = getCookie(event, SESSION_COOKIE)
  if (token) {
    getDatabase().prepare('DELETE FROM account_sessions WHERE token_hash = ?').run(hashSessionToken(token))
  }
  deleteCookie(event, SESSION_COOKIE, { path: '/' })
}

export function findAccountByIdentifier(identifier: string): AccountRow | undefined {
  const normalized = normalize(identifier)
  return getDatabase().prepare(`
    SELECT id, username, email, password_hash
    FROM account_users
    WHERE username_normalized = ? OR email_normalized = ?
  `).get(normalized, normalized) as AccountRow | undefined
}
