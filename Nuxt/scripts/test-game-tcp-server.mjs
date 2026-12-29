import assert from 'node:assert/strict'
import net from 'node:net'
import { setTimeout as delay } from 'node:timers/promises'
import {
  GamePacketStreamCodec,
  type GamePacket,
} from '../server/protocol/gsPacket.ts'
import { createGameTcpServer } from '../server/runtime/gameTcpServer.ts'

const errors: string[] = []
const received: number[] = []
const server = createGameTcpServer({
  host: '127.0.0.1',
  port: 0,
  onPacket: async (session, packet) => {
    received.push(packet.code)
    if (packet.code === 7) await delay(25)
    session.send({
      ...packet,
      code: packet.code + 100,
      payload: Buffer.from(packet.payload),
    })
  },
  onClientError: error => errors.push(error.message),
})

let client: net.Socket | undefined
try {
  await new Promise<void>((resolve, reject) => {
    server.once('listening', resolve)
    server.once('error', reject)
  })
  const address = server.address()
  assert.ok(address && typeof address !== 'string')

  client = net.createConnection({ host: '127.0.0.1', port: address.port })
  await new Promise<void>((resolve, reject) => {
    client!.once('connect', resolve)
    client!.once('error', reject)
  })

  const codec = new GamePacketStreamCodec()
  const responses: GamePacket[] = []
  let resolveResponses: (() => void) | undefined
  const twoResponses = new Promise<void>((resolve) => { resolveResponses = resolve })
  client.on('data', (chunk) => {
    for (const packet of codec.decode(chunk)) {
      responses.push(packet)
      if (responses.length === 2) resolveResponses?.()
    }
  })

  const first: GamePacket = {
    code: 7,
    clientId: 101,
    parameter1: 0,
    parameter2: 0,
    payload: Buffer.from('center-login'),
  }
  const second: GamePacket = {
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

  const malformed = net.createConnection({ host: '127.0.0.1', port: address.port })
  await new Promise<void>((resolve, reject) => {
    malformed.once('connect', resolve)
    malformed.once('error', reject)
  })
  const invalid = Buffer.from([0, 1, 0, 20, ...new Array(16).fill(0)])
  malformed.write(invalid)
  await Promise.race([
    new Promise<void>((resolve) => {
      const poll = async () => {
        for (let attempt = 0; attempt < 30; attempt += 1) {
          if (errors.length > 0) return resolve()
          await delay(25)
        }
        throw new Error('TCP runtime did not report the malformed frame.')
      }
      void poll()
    }),
    delay(1500).then(() => { throw new Error('Timed out waiting for malformed-frame rejection.') }),
  ])
  assert.match(errors[0] || '', /Invalid packet magic/)
  malformed.destroy()

  console.log('PASS: Node TCP runtime fragmented/coalesced packet dispatch')
  console.log('PASS: ordered async packet handlers and response framing')
  console.log('PASS: malformed frame rejection and socket error reporting')
} finally {
  client?.destroy()
  await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()))
}
