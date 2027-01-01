import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import {
  createCenterPeerAuthenticator,
  signCenterPeerHandshake,
} from '../server/services/centerPeerAuth.ts'

const now = Date.now()
const secret = randomBytes(32).toString('base64url')
const credentials = [{ serverId: 4, serverName: 'Road-4', secret }]
const authenticator = createCenterPeerAuthenticator(credentials)
const unsigned = {
  serverId: 4,
  serverName: 'Road-4',
  timestamp: now,
  nonce: randomBytes(16).toString('base64url'),
}
const handshake = {
  ...unsigned,
  signature: signCenterPeerHandshake(secret, unsigned),
}

assert.deepEqual(
  authenticator.verify(handshake, now),
  { serverId: 4, serverName: 'Road-4' },
  'Accept a valid authenticated Center peer handshake.',
)
assert.equal(authenticator.verify(handshake, now), null, 'Reject a replayed nonce.')
assert.equal(authenticator.verify(null, now), null, 'Reject a missing handshake without throwing.')

const badSignature = { ...handshake, nonce: randomBytes(16).toString('base64url') }
assert.equal(authenticator.verify(badSignature, now), null, 'Reject a signature bound to another nonce.')

const renamed = { ...handshake, nonce: randomBytes(16).toString('base64url'), serverName: 'Other' }
assert.equal(authenticator.verify(renamed, now), null, 'Reject a peer name that does not match its configured identity.')

const expiredUnsigned = { ...unsigned, nonce: randomBytes(16).toString('base64url'), timestamp: now - 60_000 }
const expired = {
  ...expiredUnsigned,
  signature: signCenterPeerHandshake(secret, expiredUnsigned),
}
assert.equal(authenticator.verify(expired, now), null, 'Reject a handshake outside the clock-skew window.')

const unknownUnsigned = { ...unsigned, serverId: 99, nonce: randomBytes(16).toString('base64url') }
const unknown = {
  ...unknownUnsigned,
  signature: signCenterPeerHandshake(secret, unknownUnsigned),
}
assert.equal(authenticator.verify(unknown, now), null, 'Reject unknown server identities.')

const bounded = createCenterPeerAuthenticator(credentials, { maxNonceEntries: 1 })
const firstUnsigned = { ...unsigned, nonce: randomBytes(16).toString('base64url') }
const first = { ...firstUnsigned, signature: signCenterPeerHandshake(secret, firstUnsigned) }
const secondUnsigned = { ...unsigned, nonce: randomBytes(16).toString('base64url') }
const second = { ...secondUnsigned, signature: signCenterPeerHandshake(secret, secondUnsigned) }
assert.ok(bounded.verify(first, now))
assert.equal(bounded.verify(second, now), null, 'Bound the in-memory replay cache.')

assert.throws(
  () => createCenterPeerAuthenticator([{ serverId: 4, serverName: 'Road-4', secret: 'short' }]),
  /at least 32/,
  'Reject weak configured peer secrets.',
)
assert.throws(
  () => createCenterPeerAuthenticator([{ serverId: 2_147_483_648, serverName: 'Road-4', secret }]),
  /positive signed Int32/,
  'Reject Center peer IDs that cannot fit the legacy packet protocol.',
)

console.log('PASS: Center peer HMAC identity and timestamp validation')
console.log('PASS: Center peer nonce replay rejection and bounded replay cache')
console.log('PASS: Center peer unknown identity, altered payload and weak-secret rejection')
