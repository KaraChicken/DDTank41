import assert from 'node:assert/strict'
import { inflateSync } from 'node:zlib'
import { GamePacketStreamCodec } from '../server/protocol/gsPacket.ts'
import { decodeLegacyLoginPlaintext, decodeLegacyLoginRequest, LegacyLoginPayloadError } from '../server/protocol/legacyLogin.ts'

const requestPayload = Buffer.alloc(12)
requestPayload.writeInt32BE(4100, 0)
requestPayload.writeInt32BE(0, 4)
requestPayload.writeUInt32BE(0x12345678, 8)
const request = decodeLegacyLoginRequest(1, requestPayload)
assert.equal(request.kind, 'login')
if (request.kind === 'login') {
  assert.equal(request.request.version, 4100)
  assert.equal(request.request.clientType, 0)
  assert.deepEqual(request.request.encryptedPayload, requestPayload.subarray(8))
}
assert.deepEqual(decodeLegacyLoginRequest(1, Buffer.from([0,0,0,1,0,0,0,69,1])).kind, 'ignored-client-type')
assert.throws(() => decodeLegacyLoginRequest(2, requestPayload), LegacyLoginPayloadError)
assert.throws(() => decodeLegacyLoginRequest(1, Buffer.alloc(8)), LegacyLoginPayloadError)

const prefix = Buffer.from([0x07, 0xea, 12, 31, 23, 59, 58])
const key = Buffer.from([1, 2, 3, 4, 5, 6, 7, 8])
const credentials = Buffer.from('test-account,secret-password', 'utf8')
const decoded = decodeLegacyLoginPlaintext(Buffer.concat([prefix, key, credentials]))

assert.deepEqual(decoded.clientDate, {
  year: 2026, month: 12, day: 31, hour: 23, minute: 59, second: 58,
})
assert.deepEqual(decoded.sessionKey, key)
assert.equal(decoded.account, 'test-account')
assert.equal(decoded.password, 'secret-password')

for (const invalid of [
  Buffer.alloc(15),
  Buffer.concat([prefix, key, Buffer.from(',password')]),
  Buffer.concat([prefix, key, Buffer.from('account,')]),
  Buffer.concat([prefix, key, Buffer.from('account,password,extra')]),
  Buffer.concat([Buffer.from([0x07, 0xea, 2, 31, 0, 0, 0]), key, credentials]),
  Buffer.concat([Buffer.from([0x07, 0xea, 2, 29, 0, 0, 0]), key, credentials]),
  Buffer.concat([prefix, key, Buffer.from([0xff, 0xfe])]),
]) {
  assert.throws(() => decodeLegacyLoginPlaintext(invalid), LegacyLoginPayloadError)
}

console.log('PASS: legacy SWF login plaintext layout and credentials')
console.log('PASS: malformed dates, separators, truncation and UTF-8 rejection')

console.log('PASS: legacy LOGIN envelope, version/client type and ciphertext extraction')

const clientCodec = new GamePacketStreamCodec(true)
const serverCodec = new GamePacketStreamCodec(true)
const loginFrame = clientCodec.encode({
  code: 1, clientId: 0, parameter1: 0, parameter2: 0,
  payload: Buffer.from('legacy-login-envelope'),
})
assert.equal(serverCodec.decode(loginFrame)[0]?.code, 1)

const negotiatedKey = Buffer.from([11, 22, 33, 44, 55, 66, 77, 88])
clientCodec.setKey(negotiatedKey)
serverCodec.setKey(negotiatedKey)
const postLoginFrame = clientCodec.encode({
  code: 47, clientId: 123, parameter1: 0, parameter2: 0,
  payload: Buffer.from([1, 2, 3]),
})
assert.deepEqual(serverCodec.decode(postLoginFrame)[0], {
  code: 47, clientId: 123, parameter1: 0, parameter2: 0,
  payload: Buffer.from([1, 2, 3]),
})
const responseFrame = serverCodec.encode({
  code: 1, clientId: 123, parameter1: 0, parameter2: 0,
  payload: Buffer.from([0]),
})
assert.equal(clientCodec.decode(responseFrame)[0]?.payload[0], 0)
console.log('PASS: encrypted SWF LOGIN uses default key, then negotiated 8-byte session key')


import { EventEmitter } from 'node:events'
import { generateKeyPairSync, publicEncrypt, constants } from 'node:crypto'
import { createLegacyLoginPacketHandler } from '../server/protocol/legacyLogin.ts'
import { RoadLoginSessionRegistry } from '../server/services/roadLoginSessionRegistry.ts'

const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 1024 })
const loginSessions = new RoadLoginSessionRegistry()
const authenticated = []
function makeLoginSession() {
  const socket = new EventEmitter()
  socket.ended = false
  socket.destroyed = false
  socket.end = () => { socket.ended = true }
  socket.destroy = () => { socket.destroyed = true }
  const sent = []
  const keys = []
  return {
    socket,
    sent,
    keys,
    session: {
      socket,
      send: packet => { sent.push(packet); return true },
      setKey: key => keys.push(Buffer.from(key)),
    },
  }
}
function makeLoginPacket(account = 'test-account', password = 'secret-password') {
  const plain = Buffer.concat([prefix, key, Buffer.from(account + ',' + password)])
  const encrypted = publicEncrypt({ key: publicKey, padding: constants.RSA_PKCS1_PADDING }, plain)
  const payload = Buffer.alloc(8 + encrypted.length)
  payload.writeInt32BE(4100, 0)
  payload.writeInt32BE(0, 4)
  encrypted.copy(payload, 8)
  return { code: 1, clientId: 0, parameter1: 0, parameter2: 0, payload }
}
const loginHandler = createLegacyLoginPacketHandler({
  privateKey,
  sessions: loginSessions,
  authenticate: async (account, password) => account === 'test-account' && password === 'secret-password'
    ? { accountId: 7, characterId: 123, account, nickname: 'Tester' }
    : null,
  onAuthenticated: context => authenticated.push(context),
})
const firstClient = makeLoginSession()
await loginHandler(firstClient.session, makeLoginPacket())
assert.deepEqual(firstClient.keys, [key], 'Switch to the SWF-negotiated key immediately after RSA decryption.')
assert.equal(authenticated.length, 1)
assert.equal(authenticated[0].version, 4100)
assert.equal(authenticated[0].player.characterId, 123)
assert.equal(loginSessions.containsAccount('test-account'), true)

const duplicateClient = makeLoginSession()
await loginHandler(duplicateClient.session, makeLoginPacket())
assert.equal(duplicateClient.sent[0]?.code, 2, 'Duplicate account login receives the legacy KIT_USER response.')
assert.equal(duplicateClient.socket.ended, true)
assert.equal(authenticated.length, 1, 'Duplicate login must not activate a second player.')

firstClient.socket.emit('close')
assert.equal(loginSessions.containsAccount('test-account'), false, 'Disconnect releases the account session.')
console.log('PASS: TypeScript LOGIN handler RSA decrypt, SQLite-auth adapter contract, key switch and duplicate-session rejection')


import { createConnection } from 'node:net'
import { createLegacyGameTcpServer } from '../server/protocol/legacyGameServer.ts'
import { handleLegacyEquipmentListRequest } from '../server/protocol/legacyEquipment.ts'

let authenticatedOverTcp = false
let dispatchedOverTcp = false
let dispatchResolve
const dispatched = new Promise(resolve => { dispatchResolve = resolve })
const tcpServer = createLegacyGameTcpServer({
  host: '127.0.0.1',
  port: 0,
  privateKey,
  authenticate: async (account, password) => account === 'test-account' && password === 'secret-password'
    ? {
      accountId: 7, characterId: 456, account, nickname: 'TcpTester',
      passwordProof: 'scrypt$test-proof', guildId: 0, guildName: '',
      attack: 10, defence: 10, agility: 10, luck: 10, gp: 0, grade: 1,
      sex: 0, style: '', colors: '', skin: '',
    }
    : null,
  onAuthenticated: async () => { authenticatedOverTcp = true },
  handlers: new Map([[74, (session, packet, player) => handleLegacyEquipmentListRequest(session, packet, player, () => [])], [47, async (_session, packet) => {
    assert.equal(packet.code, 47)
    dispatchedOverTcp = true
    dispatchResolve()
  }]]),
})
await new Promise(resolve => tcpServer.server.once('listening', resolve))
const address = tcpServer.server.address()
assert.ok(address && typeof address === 'object')
const tcpClient = createConnection(address.port, '127.0.0.1')
await new Promise((resolve, reject) => {
  tcpClient.once('connect', resolve)
  tcpClient.once('error', reject)
})
const tcpCodec = new GamePacketStreamCodec(true)
const initialPackets = new Map()
let resolveInitialPackets
let resolveEquipmentResponse
const equipmentResponseReady = new Promise(resolve => { resolveEquipmentResponse = resolve })
const initialPacketsReady = new Promise(resolve => { resolveInitialPackets = resolve })
tcpClient.on('data', chunk => {
  for (const packet of tcpCodec.decode(chunk)) {
    initialPackets.set(packet.code, packet)
    if (packet.code === 74) resolveEquipmentResponse(packet)
    if ([1, 67, 15, 5, 13, 34, 92, 227].every(code => initialPackets.has(code))) resolveInitialPackets()
  }
})
tcpClient.write(tcpCodec.encode(makeLoginPacket()))
tcpCodec.setKey(key)
await new Promise((resolve, reject) => {
  const deadline = setTimeout(() => reject(new Error('Timed out waiting for TCP login activation.')), 3000)
  const poll = () => {
    if (authenticatedOverTcp) {
      clearTimeout(deadline)
      resolve()
    } else setTimeout(poll, 10)
  }
  poll()
})
await Promise.race([
  initialPacketsReady,
  new Promise((_, reject) => setTimeout(() => reject(new Error('Timed out waiting for Flash login-success packets.')), 3000)),
])
assert.equal(initialPackets.get(1)?.payload[0], 0, 'Flash receives the legacy LOGIN success response.')
assert.equal(initialPackets.get(67)?.clientId, 456, 'Flash receives its initial public character state.')
for (const code of [15, 5, 13, 34, 92, 227]) {
  assert.ok(initialPackets.has(code), `Flash receives the initial GamePlayer.Login packet ${code}.`)
}
tcpClient.write(tcpCodec.encode({
  code: 47, clientId: 0, parameter1: 0, parameter2: 0, payload: Buffer.alloc(4),
}))
await Promise.race([
  dispatched,
  new Promise((_, reject) => setTimeout(() => reject(new Error('Timed out waiting for registered opcode dispatch.')), 3000)),
])
assert.equal(dispatchedOverTcp, true)
const equipmentRequestPayload = Buffer.alloc(5)
equipmentRequestPayload[0] = 1
equipmentRequestPayload.writeInt32BE(456, 1)
tcpClient.write(tcpCodec.encode({
  code: 74, clientId: 0, parameter1: 0, parameter2: 0, payload: equipmentRequestPayload,
}))
const equipmentResponse = await Promise.race([
  equipmentResponseReady,
  new Promise((_, reject) => setTimeout(() => reject(new Error('Timed out waiting for Opcode 74 equipment response.')), 3000)),
])
assert.equal(equipmentResponse.clientId, 456)
assert.equal(inflateSync(equipmentResponse.payload).readInt32BE(0), 456, 'Opcode 74 payload uses the legacy zlib compression wrapper.')
tcpClient.destroy()
await new Promise(resolve => tcpServer.server.close(resolve))
console.log('PASS: production TCP composition dispatches encrypted Flash LOGIN then authenticated opcode handlers')


import { randomBytes } from 'node:crypto'
import { createCenterTcpServer } from '../server/services/centerTcpServer.ts'
import { connectCenterGamePeer } from '../server/services/centerGamePeerClient.ts'

const centerSecret = randomBytes(32).toString('base64url')
const center = createCenterTcpServer({
  host: '127.0.0.1',
  port: 0,
  servers: [{ id: 9, name: 'TS-Game', ip: '127.0.0.1', port: 9200, lowestLevel: 1, mustLevel: 1, total: 100 }],
  credentials: [{ serverId: 9, serverName: 'TS-Game', secret: centerSecret }],
})
await new Promise(resolve => center.server.once('listening', resolve))
const centerAddress = center.server.address()
assert.ok(centerAddress && typeof centerAddress === 'object')
const centerPeer = await connectCenterGamePeer({
  host: '127.0.0.1',
  port: centerAddress.port,
  serverId: 9,
  serverName: 'TS-Game',
  secret: centerSecret,
})
await centerPeer.registerPlayer({
  playerId: 901,
  account: 'center-test',
  passwordProof: 'scrypt$test-hash-proof',
  isFirst: false,
})
assert.equal(center.players.getPlayer(901)?.name, 'center-test')
assert.equal(await centerPeer.requestLogin(901), true)
centerPeer.notifyOffline(901, 0)
await new Promise(resolve => setTimeout(resolve, 30))
assert.equal(center.players.getPlayer(901)?.currentServerId, null, 'A disconnect during LOGGING_IN releases the Center reservation.')
assert.equal(await centerPeer.requestLogin(901), true)
centerPeer.notifyOnline(901, 0)
await new Promise(resolve => setTimeout(resolve, 30))
assert.equal(center.players.getPlayer(901)?.state, 2)
centerPeer.notifyOffline(901, 0)
await new Promise(resolve => setTimeout(resolve, 30))
assert.equal(center.players.getPlayer(901)?.currentServerId, null)
centerPeer.close()
await new Promise(resolve => center.server.close(resolve))
console.log('PASS: HMAC Center peer registration, login approval and online/offline lifecycle')
