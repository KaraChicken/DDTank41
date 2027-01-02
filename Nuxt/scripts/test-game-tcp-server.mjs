import assert from 'node:assert/strict'
import net from 'node:net'
import { setTimeout as delay } from 'node:timers/promises'
import { GamePacketStreamCodec } from '../server/protocol/gsPacket.ts'
import { createGameTcpServer } from '../server/runtime/gameTcpServer.ts'

const errors = []
let resolveClientError
const received = []
const server = createGameTcpServer({
  host: '127.0.0.1',
  port: 0,
  encrypted: false,
  onPacket: async (session, packet) => {
    received.push(packet.code)
    if (packet.code === 7) await delay(25)
    session.send({
      ...packet,
      code: packet.code + 100,
      payload: Buffer.from(packet.payload),
    })
  },
  onClientError: error => {
    errors.push(error.message)
    resolveClientError?.()
    throw new Error('diagnostic callback failure')
  },
})

let client
let malformed
try {
  await new Promise((resolve, reject) => {
    server.once('listening', resolve)
    server.once('error', reject)
  })
  const address = server.address()
  assert.ok(address && typeof address !== 'string')

  client = net.createConnection({ host: '127.0.0.1', port: address.port })
  await new Promise((resolve, reject) => {
    client.once('connect', resolve)
    client.once('error', reject)
  })

  const codec = new GamePacketStreamCodec()
  const responses = []
  let resolveResponses
  const twoResponses = new Promise((resolve) => { resolveResponses = resolve })
  client.on('data', (chunk) => {
    for (const packet of codec.decode(chunk)) {
      responses.push(packet)
      if (responses.length === 2) resolveResponses?.()
    }
  })

  const first = {
    code: 7,
    clientId: 101,
    parameter1: 0,
    parameter2: 0,
    payload: Buffer.from('center-login'),
  }
  const second = {
    code: 12,
    clientId: 101,
    parameter1: 1,
    parameter2: 2,
    payload: Buffer.from('heartbeat'),
  }
  const firstFrame = new GamePacketStreamCodec().encode(first)
  const secondFrame = new GamePacketStreamCodec().encode(second)
  const combined = Buffer.concat([firstFrame, secondFrame])
  client.write(combined.subarray(0, 5))
  client.write(combined.subarray(5, 23))
  client.write(combined.subarray(23))

  await Promise.race([
    twoResponses,
    delay(3000).then(() => { throw new Error('Timed out waiting for TCP runtime responses.') }),
  ])

  assert.deepEqual(received, [7, 12], 'Dispatch coalesced requests in TCP stream order.')
  assert.deepEqual(responses, [
    { ...first, code: 107 },
    { ...second, code: 112 },
  ], 'Return complete responses through the TCP session.')
  assert.deepEqual(errors, [], 'Valid traffic must not trigger client errors.')

  malformed = net.createConnection({ host: '127.0.0.1', port: address.port })
  await new Promise((resolve, reject) => {
    malformed.once('connect', resolve)
    malformed.once('error', reject)
  })
  const invalid = Buffer.from([0, 1, 0, 20, ...new Array(16).fill(0)])
  const malformedError = new Promise((resolve) => { resolveClientError = resolve })
  malformed.write(invalid)
  await Promise.race([
    malformedError,
    delay(1500).then(() => { throw new Error('Timed out waiting for malformed-frame rejection.') }),
  ])
  assert.match(errors[0] || '', /Invalid packet magic/)
  malformed.destroy()

  console.log('PASS: Node TCP runtime fragmented/coalesced packet dispatch')
  console.log('PASS: ordered async packet handlers and response framing')
  console.log('PASS: malformed frame rejection and socket error reporting')
} finally {
  client?.destroy()
  malformed?.destroy()
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()))
}


// The production game listener defaults to the encrypted mode used by ByteSocket.
const encryptedServer = createGameTcpServer({
  host: '127.0.0.1',
  port: 0,
  onPacket: (session, packet) => session.send({ ...packet, code: packet.code + 1 }),
})
let encryptedClient
try {
  await new Promise((resolve, reject) => {
    encryptedServer.once('listening', resolve)
    encryptedServer.once('error', reject)
  })
  const address = encryptedServer.address()
  assert.ok(address && typeof address !== 'string')
  encryptedClient = net.createConnection({ host: '127.0.0.1', port: address.port })
  await new Promise((resolve, reject) => {
    encryptedClient.once('connect', resolve)
    encryptedClient.once('error', reject)
  })
  const encryptedCodec = new GamePacketStreamCodec(true)
  const encryptedResponse = new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Timed out waiting for default encrypted TCP response.')), 1500)
    encryptedClient.on('data', chunk => {
      const packets = encryptedCodec.decode(chunk)
      if (packets.length) {
        clearTimeout(timeout)
        resolve(packets[0])
      }
    })
  })
  encryptedClient.write(new GamePacketStreamCodec(true).encode({
    code: 1, clientId: 0, parameter1: 0, parameter2: 0, payload: Buffer.from('encrypted-login'),
  }))
  const response = await encryptedResponse
  assert.equal(response.code, 2, 'Default game TCP runtime must decode and encode encrypted SWF traffic.')
  console.log('PASS: game TCP runtime defaults to legacy ByteSocket encryption')
} finally {
  encryptedClient?.destroy()
  await new Promise((resolve, reject) => encryptedServer.close(error => error ? reject(error) : resolve()))
}
