import { createConnection, type Socket } from 'node:net'
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import {
  GamePacketStreamCodec,
  type GamePacket,
} from '../protocol/gsPacket.ts'
import { signCenterPeerHandshake } from './centerPeerAuth.ts'

const HANDSHAKE_CODE = 243
const HANDSHAKE_ACK_CODE = 244
const PLAYER_LOGIN_CODE = 3
const PLAYER_REGISTER_CODE = 245
const PLAYER_REGISTER_ACK_CODE = 246
const PLAYER_OFFLINE_CODE = 4
const PLAYER_ONLINE_CODE = 5
const CENTER_PEER_PING_CODE = 12

export interface CenterGamePeerOptions {
  host: string
  port: number
  serverId: number
  serverName: string
  secret: string
  timeoutMs?: number
}

export interface CenterGamePlayerRegistration {
  playerId: number
  account: string
  passwordProof: string
  isFirst?: boolean
}


export interface CenterGamePeerClient {
  readonly isReady: boolean
  registerPlayer(player: CenterGamePlayerRegistration): Promise<void>
  requestLogin(playerId: number): Promise<boolean>
  notifyOnline(playerId: number, guildId: number): void
  notifyOffline(playerId: number, guildId: number): void
  close(): void
}

interface PendingResponse {
  resolve: (packet: GamePacket) => void
  reject: (error: Error) => void
  timer: ReturnType<typeof setTimeout>
}

function int32(value: number): Buffer {
  if (!Number.isSafeInteger(value) || value < -2_147_483_648 || value > 2_147_483_647) {
    throw new RangeError('Center player fields must be signed Int32 values.')
  }
  const output = Buffer.allocUnsafe(4)
  output.writeInt32BE(value, 0)
  return output
}

function legacyString(value: string): Buffer {
  const bytes = Buffer.from(value, 'utf8')
  if (bytes.length > 32766) throw new RangeError('Center player string is too long.')
  const output = Buffer.allocUnsafe(bytes.length + 3)
  output.writeInt16BE(bytes.length + 1, 0)
  bytes.copy(output, 2)
  output[output.length - 1] = 0
  return output
}

function verifyAcknowledgement(secret: string, options: CenterGamePeerOptions, nonce: string, value: unknown): boolean {
  if (!value || typeof value !== 'object') return false
  const ack = value as Record<string, unknown>
  if (
    ack.id !== options.serverId || ack.name !== options.serverName ||
    ack.handshakeNonce !== nonce || typeof ack.handshakeTimestamp !== 'number' ||
    typeof ack.signature !== 'string' ||
    Math.abs(Date.now() - ack.handshakeTimestamp) > 30_000
  ) return false

  const canonical = ['center-ack', options.serverId, options.serverName, ack.handshakeTimestamp, nonce].join('\n')
  const expected = createHmac('sha256', secret).update(canonical, 'utf8').digest()
  let supplied: Buffer
  try { supplied = Buffer.from(ack.signature, 'base64url') } catch { return false }
  return supplied.length === expected.length && timingSafeEqual(supplied, expected)
}

/**
 * Authenticated Game.Server -> Center peer channel. LOGIN and online state
 * are not accepted until the HMAC handshake has been verified.
 */
export async function connectCenterGamePeer(options: CenterGamePeerOptions) {
  if (!Number.isSafeInteger(options.serverId) || options.serverId <= 0) throw new TypeError('Invalid Center server ID.')
  if (Buffer.byteLength(options.secret, 'utf8') < 32) throw new TypeError('Center peer secret must contain at least 32 bytes.')
  const timeoutMs = options.timeoutMs ?? 5000
  const socket = createConnection({ host: options.host, port: options.port })
  const codec = new GamePacketStreamCodec(false)
  const pending = new Map<string, PendingResponse>()
  let ready = false
  let closed = false
  const onlinePlayers = new Set<number>()
  let resolveHandshake: (() => void) | undefined
  let rejectHandshake: ((error: Error) => void) | undefined

  const handshakePromise = new Promise<void>((resolve, reject) => {
    resolveHandshake = resolve
    rejectHandshake = reject
  })

  function rejectAll(error: Error): void {
    for (const item of pending.values()) {
      clearTimeout(item.timer)
      item.reject(error)
    }
    pending.clear()
    if (!ready) rejectHandshake?.(error)
  }

  function send(packet: GamePacket): void {
    if (closed || socket.destroyed) throw new Error('Center peer connection is closed.')
    socket.write(codec.encode(packet))
  }

  function awaitPacket(code: number, playerId: number): Promise<GamePacket> {
    const key = `${code}:${playerId}`
    if (pending.has(key)) throw new Error(`Duplicate pending Center request ${key}.`)
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pending.delete(key)
        reject(new Error(`Center request ${key} timed out.`))
      }, timeoutMs)
      pending.set(key, { resolve, reject, timer })
    })
  }

  socket.on('data', chunk => {
    try {
      codec.push(chunk)
      let packet: GamePacket | undefined
      while ((packet = codec.readPacket()) !== undefined) {
        if (packet.code === HANDSHAKE_ACK_CODE && !ready) {
          let acknowledgement: unknown
          try { acknowledgement = JSON.parse(packet.payload.toString('utf8')) } catch {
            throw new Error('Center handshake acknowledgement is invalid JSON.')
          }
          if (!verifyAcknowledgement(options.secret, options, nonce, acknowledgement)) {
            throw new Error('Center handshake acknowledgement signature is invalid.')
          }
          ready = true
          resolveHandshake?.()
          continue
        }
        if (!ready) throw new Error('Center sent a packet before peer authentication.')
        const playerId = packet.payload.length >= 4 ? packet.payload.readInt32BE(0) : -1
        const key = `${packet.code}:${playerId}`
        const item = pending.get(key)
        if (item) {
          pending.delete(key)
          clearTimeout(item.timer)
          item.resolve(packet)
        }
      }
    } catch (error) {
      rejectAll(error instanceof Error ? error : new Error(String(error)))
      socket.destroy()
    }
  })
  socket.on('error', error => rejectAll(error))
  socket.on('close', () => {
    closed = true
    rejectAll(new Error('Center peer connection closed.'))
  })

  const nonce = randomBytes(16).toString('base64url')
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Center TCP connection timed out.')), timeoutMs)
    socket.once('connect', () => { clearTimeout(timer); resolve() })
    socket.once('error', error => { clearTimeout(timer); reject(error) })
  })
  const timestamp = Date.now()
  const handshake = { serverId: options.serverId, serverName: options.serverName, timestamp, nonce }
  send({
    code: HANDSHAKE_CODE, clientId: 0, parameter1: 0, parameter2: 0,
    payload: Buffer.from(JSON.stringify({
      ...handshake,
      signature: signCenterPeerHandshake(options.secret, handshake),
    }), 'utf8'),
  })
  const handshakeTimer = setTimeout(() => rejectHandshake?.(new Error('Center HMAC handshake timed out.')), timeoutMs)
  try {
    await handshakePromise
    send({ code: CENTER_PEER_PING_CODE, clientId: 0, parameter1: 0, parameter2: 0, payload: int32(0) })
  } catch (error) {
    socket.destroy()
    throw error
  } finally {
    clearTimeout(handshakeTimer)
  }

  return {
    get isReady() { return ready && !closed },
    async registerPlayer(player: CenterGamePlayerRegistration): Promise<void> {
      if (!ready) throw new Error('Center peer is not authenticated.')
      const request = awaitPacket(PLAYER_REGISTER_ACK_CODE, player.playerId)
      send({
        code: PLAYER_REGISTER_CODE, clientId: 0, parameter1: 0, parameter2: 0,
        payload: Buffer.concat([
          int32(player.playerId),
          Buffer.from([player.isFirst ? 1 : 0]),
          legacyString(player.account),
          legacyString(player.passwordProof),
        ]),
      })
      const response = await request
      if (response.payload.length !== 5 || response.payload.readInt32BE(0) !== player.playerId || response.payload[4] !== 1) {
        throw new Error('Center rejected player registration.')
      }
    },
    async requestLogin(playerId: number): Promise<boolean> {
      if (!ready) throw new Error('Center peer is not authenticated.')
      const request = awaitPacket(PLAYER_LOGIN_CODE, playerId)
      send({ code: PLAYER_LOGIN_CODE, clientId: 0, parameter1: 0, parameter2: 0, payload: int32(playerId) })
      const response = await request
      if (response.payload.length !== 5 || response.payload.readInt32BE(0) !== playerId) {
        throw new Error('Center returned an invalid player-login response.')
      }
      return response.payload[4] === 1
    },
    notifyOnline(playerId: number, guildId: number): void {
      if (onlinePlayers.has(playerId)) return
      onlinePlayers.add(playerId)
      send({
        code: PLAYER_ONLINE_CODE, clientId: 0, parameter1: 0, parameter2: 0,
        payload: Buffer.concat([int32(1), int32(playerId), int32(guildId)]),
      })
      send({ code: CENTER_PEER_PING_CODE, clientId: 0, parameter1: 0, parameter2: 0, payload: int32(onlinePlayers.size) })
    },
    notifyOffline(playerId: number, guildId: number): void {
      const wasOnline = onlinePlayers.delete(playerId)
      if (closed || socket.destroyed || !ready) return
      // Also release Center's LOGGING_IN reservation if the client disconnects
      // before GamePlayer activation has announced it as online.
      send({
        code: PLAYER_OFFLINE_CODE, clientId: 0, parameter1: 0, parameter2: 0,
        payload: Buffer.concat([int32(1), int32(playerId), int32(guildId)]),
      })
      if (wasOnline) {
        send({ code: CENTER_PEER_PING_CODE, clientId: 0, parameter1: 0, parameter2: 0, payload: int32(onlinePlayers.size) })
      }
    },
    close(): void {
      closed = true
      socket.end()
    },
    socket: socket as Socket,
  }
}
