import { createHmac, timingSafeEqual } from 'node:crypto'

export interface CenterPeerHandshake {
  serverId: number
  serverName: string
  timestamp: number
  nonce: string
  signature: string
}

export interface CenterPeerCredential {
  serverId: number
  serverName: string
  secret: string
}

export interface CenterPeerAuthenticatorOptions {
  maxClockSkewMs?: number
  maxNonceEntries?: number
}

const DEFAULT_CLOCK_SKEW_MS = 30_000
const DEFAULT_MAX_NONCE_ENTRIES = 10_000
const NONCE_PATTERN = /^[A-Za-z0-9_-]{22,128}$/
const SIGNATURE_PATTERN = /^[A-Za-z0-9_-]{43}$/

function canonicalPayload(handshake: Omit<CenterPeerHandshake, 'signature'>): string {
  return [
    handshake.serverId,
    handshake.serverName,
    handshake.timestamp,
    handshake.nonce,
  ].join('\n')
}

function assertCredential(credential: CenterPeerCredential): void {
  if (!Number.isSafeInteger(credential.serverId) || credential.serverId <= 0 || credential.serverId > 2_147_483_647) {
    throw new TypeError('Center peer serverId must be a positive signed Int32.')
  }
  if (typeof credential.serverName !== 'string' || !credential.serverName.trim() || credential.serverName.length > 128) {
    throw new TypeError('Center peer serverName must contain 1 to 128 characters.')
  }
  if (typeof credential.secret !== 'string' || Buffer.byteLength(credential.secret, 'utf8') < 32) {
    throw new TypeError('Center peer shared secrets must contain at least 32 UTF-8 bytes.')
  }
}

export function signCenterPeerHandshake(
  secret: string,
  handshake: Omit<CenterPeerHandshake, 'signature'>,
): string {
  if (Buffer.byteLength(secret, 'utf8') < 32) {
    throw new TypeError('Center peer shared secrets must contain at least 32 UTF-8 bytes.')
  }
  return createHmac('sha256', secret)
    .update(canonicalPayload(handshake), 'utf8')
    .digest('base64url')
}

export function createCenterPeerAuthenticator(
  credentials: readonly CenterPeerCredential[],
  options: CenterPeerAuthenticatorOptions = {},
): {
  verify: (handshake: CenterPeerHandshake, now?: number) => {
    serverId: number
    serverName: string
  } | null
} {
  const maxClockSkewMs = options.maxClockSkewMs ?? DEFAULT_CLOCK_SKEW_MS
  const maxNonceEntries = options.maxNonceEntries ?? DEFAULT_MAX_NONCE_ENTRIES
  if (!Number.isSafeInteger(maxClockSkewMs) || maxClockSkewMs < 1) {
    throw new TypeError('maxClockSkewMs must be a positive safe integer.')
  }
  if (!Number.isSafeInteger(maxNonceEntries) || maxNonceEntries < 1) {
    throw new TypeError('maxNonceEntries must be a positive safe integer.')
  }

  const byServerId = new Map<number, CenterPeerCredential>()
  for (const credential of credentials) {
    assertCredential(credential)
    if (byServerId.has(credential.serverId)) {
      throw new TypeError(`Duplicate Center peer serverId ${credential.serverId}.`)
    }
    byServerId.set(credential.serverId, { ...credential })
  }

  const usedNonces = new Map<string, number>()

  return {
    verify(handshake, now = Date.now()) {
      if (!handshake || typeof handshake !== 'object') return null
      if (
        !Number.isSafeInteger(handshake.serverId)
        || handshake.serverId <= 0
        || handshake.serverId > 2_147_483_647
        || typeof handshake.serverName !== 'string'
        || !handshake.serverName.trim()
        || handshake.serverName.length > 128
        || !Number.isSafeInteger(handshake.timestamp)
        || !Number.isSafeInteger(now)
        || typeof handshake.nonce !== 'string'
        || !NONCE_PATTERN.test(handshake.nonce)
        || typeof handshake.signature !== 'string'
        || !SIGNATURE_PATTERN.test(handshake.signature)
        || Math.abs(now - handshake.timestamp) > maxClockSkewMs
      ) {
        return null
      }

      const credential = byServerId.get(handshake.serverId)
      if (!credential || credential.serverName !== handshake.serverName) return null

      const nonceKey = `${handshake.serverId}:${handshake.nonce}`
      for (const [key, timestamp] of usedNonces) {
        if (now - timestamp > maxClockSkewMs) usedNonces.delete(key)
      }
      if (usedNonces.has(nonceKey) || usedNonces.size >= maxNonceEntries) return null

      const supplied = Buffer.from(handshake.signature, 'base64url')
      const expected = Buffer.from(signCenterPeerHandshake(credential.secret, {
        serverId: handshake.serverId,
        serverName: handshake.serverName,
        timestamp: handshake.timestamp,
        nonce: handshake.nonce,
      }), 'base64url')
      if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return null

      usedNonces.set(nonceKey, now)
      return { serverId: credential.serverId, serverName: credential.serverName }
    },
  }
}
