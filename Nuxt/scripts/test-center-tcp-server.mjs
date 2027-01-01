import assert from 'node:assert/strict'
import net from 'node:net'
import { randomBytes } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import { GamePacketStreamCodec } from '../server/protocol/gsPacket.ts'
import {
  CENTER_PEER_HANDSHAKE_ACK_CODE,
  CENTER_PEER_HANDSHAKE_CODE,
  CENTER_PEER_PING_CODE,
  createCenterTcpServer,
} from '../server/services/centerTcpServer.ts'
import { signCenterPeerHandshake } from '../server/services/centerPeerAuth.ts'

const secret = randomBytes(32).toString('base64url')
const serverDefinition = {
  id: 4,
  name: 'Road-4',
  ip: '127.0.0.1',
  port: 9500,
  lowestLevel: 1,
  mustLevel: 10,
  total: 100,
}
const errors = []
const { server, registry, players } = createCenterTcpServer({
  host: '127.0.0.1',
  port: 0,
  handshakeTimeoutMs: 100,
  servers: [serverDefinition],
  credentials: [{ serverId: 4, serverName: 'Road-4', secret }],
  onClientError: error => errors.push(error.message),
})

function waitForPacket(socket, expectedCode) {
  return new Promise((resolve, reject) => {
    const codec = new GamePacketStreamCodec()
    const timeout = setTimeout(() => reject(new Error(`Timed out waiting for packet ${expectedCode}.`)), 2000)
    const onError = error => {
      clearTimeout(timeout)
      reject(error)
    }
    socket.on('error', onError)
    socket.on('data', (chunk) => {
      try {
        for (const packet of codec.decode(chunk)) {
          if (packet.code === expectedCode) {
            clearTimeout(timeout)
            socket.off('error', onError)
            resolve(packet)
            return
          }
        }
      } catch (error) {
        clearTimeout(timeout)
        reject(error)
      }
    })
  })
}

function sendPacket(socket, packet) {
  socket.write(new GamePacketStreamCodec().encode({
    clientId: 0,
    parameter1: 0,
    parameter2: 0,
    ...packet,
  }))
}

function connect(port) {
  const socket = net.createConnection({ host: '127.0.0.1', port })
  return new Promise((resolve, reject) => {
    socket.once('connect', () => resolve(socket))
    socket.once('error', reject)
  })
}

function handshakePacket(nonce = randomBytes(16).toString('base64url'), tamper = false) {
  const unsigned = {
    serverId: 4,
    serverName: 'Road-4',
    timestamp: Date.now(),
    nonce,
  }
  const signature = signCenterPeerHandshake(secret, unsigned)
  return {
    code: CENTER_PEER_HANDSHAKE_CODE,
    clientId: 0,
    parameter1: 0,
    parameter2: 0,
    payload: Buffer.from(JSON.stringify({
      ...unsigned,
      signature: tamper ? `${signature[0] === 'A' ? 'B' : 'A'}${signature.slice(1)}` : signature,
    })),
  }
}

let peer
let duplicate
let invalid
let unauthenticated
let idleUnauthenticated
try {
  await new Promise((resolve, reject) => {
    server.once('listening', resolve)
    server.once('error', reject)
  })
  const address = server.address()
  assert.ok(address && typeof address !== 'string')

  idleUnauthenticated = await connect(address.port)
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Idle unauthenticated Center peer was not closed.')), 1000)
    idleUnauthenticated.once('close', () => {
      clearTimeout(timeout)
      resolve()
    })
  })

  peer = await connect(address.port)
  const ackPromise = waitForPacket(peer, CENTER_PEER_HANDSHAKE_ACK_CODE)
  const encodedHandshake = new GamePacketStreamCodec().encode(handshakePacket())
  peer.write(encodedHandshake.subarray(0, 7))
  peer.write(encodedHandshake.subarray(7))
  const ack = await ackPromise
  const snapshot = JSON.parse(ack.payload.toString('utf8'))
  assert.equal(snapshot.id, 4)
  assert.equal(snapshot.state, 2)
  assert.equal(registry.get(4)?.state, 2)

  players.createPlayer({ id: 101, name: 'player-101', password: 'test-password', isFirst: false })
  const loginResponsePromise = waitForPacket(peer, 3)
  const loginPayload = Buffer.alloc(4)
  loginPayload.writeInt32BE(101, 0)
  sendPacket(peer, { code: 3, payload: loginPayload })
  const loginResponse = await loginResponsePromise
  assert.equal(loginResponse.payload.readInt32BE(0), 101)
  assert.equal(loginResponse.payload.readUInt8(4), 1, 'A known player should be allowed to begin login.')
  assert.equal(players.getPlayer(101)?.currentServerId, 4)

  const pingPayload = Buffer.alloc(4)
  pingPayload.writeInt32BE(51)
  peer.write(new GamePacketStreamCodec().encode({
    code: CENTER_PEER_PING_CODE,
    clientId: 0,
    parameter1: 0,
    parameter2: 0,
    payload: pingPayload,
  }))
  await delay(30)
  assert.equal(registry.get(4)?.online, 51)
  assert.equal(registry.get(4)?.state, 4)

  const onlinePayload = Buffer.alloc(12)
  onlinePayload.writeInt32BE(1, 0)
  onlinePayload.writeInt32BE(101, 4)
  onlinePayload.writeInt32BE(0, 8)
  sendPacket(peer, { code: 5, payload: onlinePayload })
  const onlineQueryPromise = waitForPacket(peer, 6)
  const playerQueryPayload = Buffer.alloc(4)
  playerQueryPayload.writeInt32BE(101, 0)
  sendPacket(peer, { code: 6, payload: playerQueryPayload })
  const onlineQuery = await onlineQueryPromise
  assert.equal(onlineQuery.clientId, 101)
  assert.equal(onlineQuery.payload.readUInt8(0), 1, 'Online presence must be queryable after packet 5.')
  assert.equal(players.getPlayer(101)?.state, 2)

  const offlinePayload = Buffer.from(onlinePayload)
  sendPacket(peer, { code: 4, payload: offlinePayload })
  const offlineQueryPromise = waitForPacket(peer, 6)
  sendPacket(peer, { code: 6, payload: playerQueryPayload })
  const offlineQuery = await offlineQueryPromise
  assert.equal(offlineQuery.clientId, 101)
  assert.equal(offlineQuery.payload.readUInt8(0), 0, 'Offline presence must be queryable after packet 4.')
  assert.equal(players.getPlayer(101)?.currentServerId, null)

  duplicate = await connect(address.port)
  duplicate.write(new GamePacketStreamCodec().encode(handshakePacket()))
  await new Promise(resolve => duplicate.once('close', () => resolve()))
  assert.equal(registry.get(4)?.state, 4, 'A duplicate peer must not replace an active connection.')

  invalid = await connect(address.port)
  invalid.write(new GamePacketStreamCodec().encode(handshakePacket(randomBytes(16).toString('base64url'), true)))
  await new Promise(resolve => invalid.once('close', () => resolve()))
  assert.equal(registry.get(4)?.state, 4, 'An invalid signature must not mutate registry state.')

  unauthenticated = await connect(address.port)
  unauthenticated.write(new GamePacketStreamCodec().encode({
    code: CENTER_PEER_PING_CODE,
    clientId: 0,
    parameter1: 0,
    parameter2: 0,
    payload: pingPayload,
  }))
  await new Promise(resolve => unauthenticated.once('close', () => resolve()))

  peer.destroy()
  await new Promise(resolve => {
    if (peer.destroyed) resolve()
    else peer.once('close', resolve)
  })
  await delay(20)
  assert.equal(registry.get(4)?.online, 0)
  assert.equal(registry.get(4)?.state, 1, 'Disconnect must reset Center peer state.')

  console.log('PASS: Center TCP HMAC handshake over fragmented frames')
  console.log('PASS: authenticated heartbeat updates Center load state')
  console.log('PASS: Center player login approval and online/offline presence queries')
  console.log('PASS: duplicate, tampered and unauthenticated peers are rejected')
  console.log('PASS: idle unauthenticated peers are closed at the handshake deadline')
  console.log('PASS: disconnect resets registry state')
} finally {
  peer?.destroy()
  duplicate?.destroy()
  invalid?.destroy()
  unauthenticated?.destroy()
  idleUnauthenticated?.destroy()
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()))
}
