import { createHmac } from 'node:crypto'
import {
  createCenterPeerAuthenticator,
  type CenterPeerCredential,
  type CenterPeerHandshake,
} from './centerPeerAuth.ts'
import {
  CenterServerRegistry,
  type CenterServerDefinition,
  type CenterServerSnapshot,
} from './centerServerRegistry.ts'
import { CenterPlayerRegistry } from './centerPlayerRegistry.ts'
import { CenterWorldEventRegistry } from './centerWorldEventRegistry.ts'
import { CenterMacroDropRegistry, type CenterMacroDropDefinition } from './centerMacroDropRegistry.ts'
import { createGameTcpServer, type GameTcpSession } from '../runtime/gameTcpServer.ts'
import type { GamePacket } from '../protocol/gsPacket.ts'
import type { Server, Socket } from 'node:net'

/**
 * New Node↔Node Center protocol extension.
 *
 * 243: JSON HMAC peer handshake request.
 * 244: JSON handshake acknowledgement containing the accepted server snapshot.
 * 12: legacy-shaped heartbeat payload (one signed int32 online count), accepted
 *     only after the new HMAC handshake. Legacy RSA packet 0 is deliberately
 *     not accepted by this listener.
 */
export const CENTER_PEER_HANDSHAKE_CODE = 243
export const CENTER_PEER_HANDSHAKE_ACK_CODE = 244
export const CENTER_PEER_PING_CODE = 12

const CENTER_USER_LOGIN_CODE = 3
const CENTER_PLAYER_REGISTER_CODE = 245
const CENTER_PLAYER_REGISTER_ACK_CODE = 246
const CENTER_USER_OFFLINE_CODE = 4
const CENTER_USER_ONLINE_CODE = 5
const CENTER_QUEST_USER_STATE_CODE = 6
const CENTER_KITOFF_USER_CODE = 2
const CENTER_UPDATE_PLAYER_STATE_CODE = 13
const CENTER_MARRY_ROOM_INFO_CODE = 14
const CENTER_SCENE_CHAT_CODE = 19
const CENTER_CHAT_PERSONAL_CODE = 37
const CENTER_ITEM_STRENGTHEN_CODE = 10
const CENTER_BIG_BUGLE_CODES = new Set([72, 73])
const CENTER_MAIL_RESPONSE_CODE = 117
const CENTER_CONSORTIA_RESPONSE_CODE = 128
const CENTER_CONSORTIA_CREATE_CODE = 130
const CENTER_CONSORTIA_OFFER_CODE = 156
const CENTER_CONSORTIA_FIGHT_CODE = 158
const CENTER_FRIEND_CODE = 160
const CENTER_IP_PORT_CODE = 240
const CENTER_UPDATE_AAS_CODE = 7
const CENTER_UPDATE_CONFIG_STATE_CODE = 8
const CENTER_DUPLICATE_LOGIN_MESSAGE = 'Tài khoản của bạn đã đăng nhập ở nơi khác...'

export interface CenterTcpServerOptions {
  host: string
  port: number
  handshakeTimeoutMs?: number
  servers: readonly CenterServerDefinition[]
  credentials: readonly CenterPeerCredential[]
  aasState?: boolean
  dailyAwardState?: boolean
  macroDrops?: readonly CenterMacroDropDefinition[]
  persistConfigState?: (type: number, state: boolean) => boolean
  onClientError?: (error: Error, socket: Socket) => void
}

function createPacket(code: number, payload: Buffer = Buffer.alloc(0)): GamePacket {
  return {
    code,
    clientId: 0,
    parameter1: 0,
    parameter2: 0,
    payload,
  }
}

function readInt32(payload: Buffer, offset: number): number {
  if (offset < 0 || offset + 4 > payload.length) throw new Error('Center packet payload is truncated.')
  return payload.readInt32BE(offset)
}

function readLegacyString(payload: Buffer, offset: number): { value: string; nextOffset: number } {
  if (offset + 2 > payload.length) throw new Error('Center string payload is truncated.')
  const length = payload.readInt16BE(offset)
  if (length < 0 || offset + 2 + length > payload.length) throw new Error('Center string payload has invalid length.')
  const bytes = payload.subarray(offset + 2, offset + 2 + length)
  return {
    value: bytes.toString('utf8').replace(/\0/g, ''),
    nextOffset: offset + 2 + length,
  }
}

function encodeInt32(value: number): Buffer {
  const payload = Buffer.allocUnsafe(4)
  payload.writeInt32BE(value, 0)
  return payload
}

function encodeInt64(value: number): Buffer {
  const payload = Buffer.allocUnsafe(8)
  payload.writeBigInt64BE(BigInt(value), 0)
  return payload
}

function encodeBoolean(value: boolean): Buffer {
  return Buffer.from([value ? 1 : 0])
}

function encodeLegacyString(value: string): Buffer {
  const text = Buffer.from(value, 'utf8')
  if (text.length > 32766) throw new RangeError('Center string packet value is too long.')
  const payload = Buffer.allocUnsafe(text.length + 3)
  payload.writeInt16BE(text.length + 1, 0)
  text.copy(payload, 2)
  payload[payload.length - 1] = 0
  return payload
}

function createPacketWithClientId(code: number, clientId: number, payload: Buffer): GamePacket {
  return { code, clientId, parameter1: 0, parameter2: 0, payload }
}

function signCenterPeerAcknowledgement(
  secret: string,
  serverId: number,
  serverName: string,
  timestamp: number,
  nonce: string,
): string {
  return createHmac('sha256', secret)
    .update(['center-ack', serverId, serverName, timestamp, nonce].join('\n'), 'utf8')
    .digest('base64url')
}

function parseHandshake(payload: Buffer): unknown {
  if (payload.length === 0) throw new Error('Center handshake payload is empty.')
  let value: unknown
  try {
    value = JSON.parse(payload.toString('utf8'))
  } catch {
    throw new Error('Center handshake payload is not valid JSON.')
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Center handshake payload must be a JSON object.')
  }
  return value
}

function assertCredentialCatalog(
  servers: readonly CenterServerDefinition[],
  credentials: readonly CenterPeerCredential[],
): void {
  const byId = new Map(servers.map(server => [server.id, server]))
  if (credentials.length !== servers.length) {
    throw new TypeError('Every configured Center server must have exactly one peer credential.')
  }
  for (const credential of credentials) {
    const server = byId.get(credential.serverId)
    if (!server || server.name !== credential.serverName) {
      throw new TypeError(`Center peer credential ${credential.serverId} does not match the server catalog.`)
    }
  }
}

export function createCenterTcpServer(options: CenterTcpServerOptions): {
  server: Server
  registry: CenterServerRegistry
  players: CenterPlayerRegistry
  worldEvents: CenterWorldEventRegistry
  kickPlayer: (serverId: number, playerId: number) => void
  getConfigState: (type: number) => number
  updateConfigState: (type: number, state: boolean) => boolean
  updateAasState: (state: boolean) => void
  activePlayer: (isActive: boolean) => boolean
  chargeMoney: (playerId: number, chargeId: string) => boolean
  mailNotice: (playerId: number) => boolean
  kitoffUser: (playerId: number, message: string) => boolean
  experienceRateUpdate: (serverId: number) => number
  noticeServerUpdate: (serverId: number, type: number) => number
  systemNotice: (message: string) => boolean
  reload: (type: string) => boolean
  reloadServerList: () => boolean
} {
  assertCredentialCatalog(options.servers, options.credentials)
  const handshakeTimeoutMs = options.handshakeTimeoutMs ?? 10_000
  if (!Number.isSafeInteger(handshakeTimeoutMs) || handshakeTimeoutMs < 1) {
    throw new RangeError('Center peer handshake timeout must be a positive safe integer.')
  }
  const authenticator = createCenterPeerAuthenticator(options.credentials)
  const credentialsById = new Map(options.credentials.map(credential => [credential.serverId, credential]))
  const registry = new CenterServerRegistry(options.servers)
  const players = new CenterPlayerRegistry()
  const worldEvents = new CenterWorldEventRegistry()
  const macroDrops = new CenterMacroDropRegistry(options.macroDrops ?? [])
  let aasState = options.aasState ?? false
  let dailyAwardState = options.dailyAwardState ?? true
  let registrationCount = 0
  const authenticatedPeers = new Map<Socket, number>()
  const handshakeTimers = new Map<Socket, ReturnType<typeof setTimeout>>()
  const sessionsByServerId = new Map<number, GameTcpSession>()
  const macroDropSyncPending = new Set<number>()

  function sendToServer(serverId: number, packet: GamePacket): boolean {
    const session = sessionsByServerId.get(serverId)
    if (!session) return false
    session.send(packet)
    return true
  }

  function broadcast(packet: GamePacket, exceptServerId?: number): void {
    for (const [serverId, session] of sessionsByServerId) {
      if (serverId !== exceptServerId) session.send(packet)
    }
  }

  function sendMacroDropSnapshotIfReady(): void {
    if (sessionsByServerId.size === 0 || macroDropSyncPending.size !== sessionsByServerId.size) return
    const drops = macroDrops.snapshot()
    const payload = Buffer.allocUnsafe(4 + drops.length * 12)
    payload.writeInt32BE(drops.length, 0)
    drops.forEach((drop, index) => {
      const offset = 4 + index * 12
      payload.writeInt32BE(drop.id, offset)
      payload.writeInt32BE(drop.count, offset + 4)
      payload.writeInt32BE(macroDrops.getMaxCount(drop.id)!, offset + 8)
    })
    broadcast(createPacket(178, payload))
    macroDropSyncPending.clear()
  }

  function handleMacroDropPacket(serverId: number, packet: GamePacket): boolean {
    if (packet.code !== 178) return false
    const count = readInt32(packet.payload, 0)
    if (count < 0 || count > 4096 || packet.payload.length !== 4 + count * 8) {
      throw new Error('Center MacroDrop packet has an invalid item count or length.')
    }
    const notices = new Map<number, number>()
    for (let index = 0; index < count; index += 1) {
      const offset = 4 + index * 8
      const id = readInt32(packet.payload, offset)
      const amount = readInt32(packet.payload, offset + 4)
      if (amount < 0 || notices.has(id)) throw new Error('Center MacroDrop packet has an invalid item entry.')
      notices.set(id, amount)
    }
    macroDrops.consume(notices)
    macroDropSyncPending.add(serverId)
    sendMacroDropSnapshotIfReady()
    return true
  }

  function sendKitoffUser(serverId: number, playerId: number): void {
    sendToServer(serverId, createPacket(
      CENTER_KITOFF_USER_CODE,
      Buffer.concat([encodeInt32(playerId), encodeLegacyString(CENTER_DUPLICATE_LOGIN_MESSAGE)]),
    ))
  }

  function sendConfigState(): void {
    broadcast(createPacket(CENTER_UPDATE_CONFIG_STATE_CODE, Buffer.from([
      aasState ? 1 : 0,
      dailyAwardState ? 1 : 0,
    ])))
  }

  function getConfigState(type: number): number {
    if (type === 1) return aasState ? 1 : 0
    if (type === 2) return dailyAwardState ? 1 : 0
    return 2
  }

  function updateConfigState(type: number, state: boolean): boolean {
    if (type !== 1 && type !== 2) return false
    if (options.persistConfigState && !options.persistConfigState(type, state)) return false
    if (type === 1) aasState = state
    else dailyAwardState = state
    sendConfigState()
    return true
  }

  function updateAasState(state: boolean): boolean {
    if (options.persistConfigState && !options.persistConfigState(1, state)) return false
    aasState = state
    broadcast(createPacket(CENTER_UPDATE_AAS_CODE, encodeBoolean(state)))
    return true
  }

  function activePlayer(isActive: boolean): boolean {
    if (!isActive) return false
    registrationCount++
    return true
  }

  function chargeMoney(playerId: number, chargeId: string): boolean {
    const player = players.getPlayer(playerId)
    if (!player || player.currentServerId === null) return false
    return sendToServer(player.currentServerId, createPacketWithClientId(
      9,
      playerId,
      encodeLegacyString(chargeId),
    ))
  }

  function mailNotice(playerId: number): boolean {
    const player = players.getPlayer(playerId)
    if (!player || player.currentServerId === null) return false
    return sendToServer(player.currentServerId, createPacket(
      117,
      Buffer.concat([encodeInt32(playerId), encodeInt32(1)]),
    ))
  }

  function kitoffUser(playerId: number, message: string): boolean {
    const player = players.getPlayer(playerId)
    if (!player || player.currentServerId === null) return false
    const sent = sendToServer(player.currentServerId, createPacket(
      CENTER_KITOFF_USER_CODE,
      Buffer.concat([
        encodeInt32(playerId),
        encodeLegacyString(message || CENTER_DUPLICATE_LOGIN_MESSAGE),
      ]),
    ))
    players.removePlayer(playerId)
    return sent
  }

  function experienceRateUpdate(serverId: number): number {
    return sendToServer(serverId, createPacket(177, encodeInt32(serverId))) ? 0 : 1
  }

  function noticeServerUpdate(serverId: number, type: number): number {
    return sendToServer(serverId, createPacket(11, encodeInt32(type))) ? 0 : 1
  }

  function systemNotice(message: string): boolean {
    broadcast(createPacket(10, Buffer.concat([encodeInt32(0), encodeLegacyString(message)])))
    return true
  }

  const reloadTypes = new Map<string, number>([
    ['ball', 1], ['map', 2], ['fallitem', 3], ['questitem', 4], ['mapserver', 5],
    ['fallprop', 6], ['prop', 7], ['item', 8], ['quest', 9], ['fusion', 10],
    ['server', 11], ['rate', 12], ['consortia', 13], ['shop', 14], ['gp', 15],
    ['fight', 16], ['dailyaward', 17], ['language', 18], ['fightspirittemplate', 20],
    ['active', 22], ['accumulactivelogin', 30], ['fairbattlereward', 46],
    ['newtitle', 60], ['petmoeproperty', 61], ['totemhonor', 68], ['totem', 69],
  ])

  function reload(type: string): boolean {
    const code = reloadTypes.get(type.toLowerCase())
    if (code === undefined || type.toLowerCase() === 'server') return false
    broadcast(createPacket(11, encodeInt32(code)))
    return true
  }

  function reloadServerList(): boolean {
    // The legacy operation reloads authoritative SQL Server metadata. This
    // process has no verified replacement repository or import contract yet.
    return false
  }

  function sendWorldBossBlood(): void {
    const state = worldEvents.getSnapshot()
    broadcast(createPacket(79, Buffer.concat([
      encodeInt64(state.maxBlood),
      encodeInt64(state.currentBlood),
    ])))
  }

  function sendWorldBossRanks(): void {
    const ranks = worldEvents.getTopRanks()
    if (ranks.length === 0) return
    const parts: Buffer[] = [encodeBoolean(false), encodeInt32(ranks.length)]
    for (const rank of ranks) {
      parts.push(encodeInt32(rank.id), encodeLegacyString(rank.name), encodeInt32(rank.damage))
    }
    broadcast(createPacket(81, Buffer.concat(parts)))
  }

  function handleWorldBossPacket(packet: GamePacket): boolean {
    if (packet.code === 81) {
      const damage = readInt32(packet.payload, 0)
      const honor = readInt32(packet.payload, 4)
      const { value: name } = readLegacyString(packet.payload, 8)
      worldEvents.updateRank(damage, honor, name)
      sendWorldBossRanks()
      return true
    }
    if (packet.code === 82) {
      worldEvents.fightFinished()
      broadcast(createPacket(82))
      return true
    }
    if (packet.code === 83) {
      worldEvents.closeRoom()
      broadcast(createPacket(83, Buffer.from([0])))
      return true
    }
    if (packet.code === 84) {
      const damage = readInt32(packet.payload, 0)
      if (damage > 0) worldEvents.reduceBlood(damage)
      sendWorldBossBlood()
      return true
    }
    if (packet.code === 85) {
      const { value: name } = readLegacyString(packet.payload, 0)
      const rank = worldEvents.getRank(name)
      if (rank) {
        broadcast(createPacket(85, Buffer.concat([
          encodeLegacyString(rank.name),
          encodeInt32(rank.damage),
          encodeInt32(rank.honor),
        ])))
      }
      return true
    }
    if (packet.code === 86) {
      sendWorldBossRanks()
      return true
    }
    return false
  }

  function handlePeerForwardingPacket(serverId: number, packet: GamePacket): boolean {
    if (packet.code === CENTER_UPDATE_PLAYER_STATE_CODE || packet.code === CENTER_MARRY_ROOM_INFO_CODE) {
      const playerId = readInt32(packet.payload, 0)
      const player = players.getPlayer(playerId)
      if (player?.currentServerId !== null && player) sendToServer(player.currentServerId, packet)
      return true
    }
    if (packet.code === CENTER_MAIL_RESPONSE_CODE) {
      const playerId = readInt32(packet.payload, 0)
      const player = players.getPlayer(playerId)
      if (player?.currentServerId !== null && player) sendToServer(player.currentServerId, packet)
      return true
    }
    if (packet.code === CENTER_SCENE_CHAT_CODE) {
      if (packet.payload.length === 0) throw new Error('Center scene-chat payload is empty.')
      if (packet.payload[0] === 3) broadcast(packet, serverId)
      return true
    }
    if (packet.code === CENTER_CHAT_PERSONAL_CODE || packet.code === CENTER_CONSORTIA_FIGHT_CODE) {
      broadcast(packet)
      return true
    }
    if (packet.code === CENTER_ITEM_STRENGTHEN_CODE || CENTER_BIG_BUGLE_CODES.has(packet.code)) {
      broadcast(packet, serverId)
      return true
    }
    if (packet.code === CENTER_CONSORTIA_RESPONSE_CODE) {
      if (packet.payload.length < 1) throw new Error('Center consortia-response payload is truncated.')
      broadcast(packet)
      return true
    }
    if (packet.code === CENTER_CONSORTIA_CREATE_CODE) {
      if (packet.payload.length < 8) throw new Error('Center consortia-create payload is truncated.')
      broadcast(packet)
      return true
    }
    if (packet.code === CENTER_FRIEND_CODE) {
      broadcast(packet, serverId)
      return true
    }
    if (packet.code === CENTER_CONSORTIA_OFFER_CODE) {
      if (packet.payload.length < 12) throw new Error('Center consortia-offer payload is truncated.')
      return true
    }
    if (packet.code === CENTER_IP_PORT_CODE) return true
    if ([2, 7, 8, 9, 11, 15, 16, 17, 18, 157, 159, 177, 179, 185].includes(packet.code)) return true
    return false
  }

  function handlePlayerRegistrationPacket(
    session: GameTcpSession,
    serverId: number,
    packet: GamePacket,
  ): boolean {
    if (packet.code !== CENTER_PLAYER_REGISTER_CODE) return false
    if (packet.payload.length < 11) throw new Error('Center player-registration payload is truncated.')
    const playerId = readInt32(packet.payload, 0)
    const isFirstByte = packet.payload[4]
    if (isFirstByte !== 0 && isFirstByte !== 1) throw new Error('Center player-registration flag is invalid.')
    const account = readLegacyString(packet.payload, 5)
    const passwordProof = readLegacyString(packet.payload, account.nextOffset)
    if (
      passwordProof.nextOffset !== packet.payload.length ||
      !account.value.trim() || account.value.length > 254 ||
      !passwordProof.value || passwordProof.value.length > 512
    ) {
      throw new Error('Center player-registration fields are invalid.')
    }

    // Only an HMAC-authenticated Game Server peer can register or refresh a
    // player. Password material is a one-way proof/hash, never plaintext.
    const previousServerId = players.createPlayer({
      id: playerId,
      name: account.value,
      password: passwordProof.value,
      isFirst: isFirstByte === 1,
    })
    if (previousServerId !== null && previousServerId !== serverId) {
      sendKitoffUser(previousServerId, playerId)
    }
    session.send(createPacket(CENTER_PLAYER_REGISTER_ACK_CODE, Buffer.concat([
      encodeInt32(playerId),
      encodeBoolean(true),
    ])))
    return true
  }

  function handlePlayerPresencePacket(
    session: GameTcpSession,
    serverId: number,
    packet: GamePacket,
  ): boolean {
    if (packet.code === CENTER_USER_LOGIN_CODE) {
      const playerId = readInt32(packet.payload, 0)
      if (packet.payload.length !== 4) throw new Error('Center player-login payload must contain one player ID.')
      const result = players.tryLoginPlayer(playerId, serverId)
      if (result.kickServerId !== null) sendKitoffUser(result.kickServerId, playerId)
      session.send(createPacket(CENTER_USER_LOGIN_CODE, Buffer.concat([
        encodeInt32(playerId),
        encodeBoolean(result.allowed),
      ])))
      return true
    }

    if (packet.code === CENTER_USER_OFFLINE_CODE || packet.code === CENTER_USER_ONLINE_CODE) {
      const count = readInt32(packet.payload, 0)
      if (count < 0 || count > 1021 || packet.payload.length !== 4 + count * 8) {
        throw new Error('Center player-state batch has invalid length.')
      }
      for (let index = 0; index < count; index++) {
        const playerId = readInt32(packet.payload, 4 + index * 8)
        if (packet.code === CENTER_USER_ONLINE_CODE) players.playerLogined(playerId, serverId)
        else players.playerLoginOut(playerId, serverId)
      }
      broadcast(packet, packet.code === CENTER_USER_ONLINE_CODE ? serverId : undefined)
      return true
    }

    if (packet.code === CENTER_QUEST_USER_STATE_CODE) {
      if (packet.payload.length !== 4) throw new Error('Center player-state query must contain one player ID.')
      const playerId = readInt32(packet.payload, 0)
      const player = players.getPlayer(playerId)
      session.send(createPacketWithClientId(
        CENTER_QUEST_USER_STATE_CODE,
        playerId,
        encodeBoolean(player !== null && player.currentServerId !== null),
      ))
      return true
    }

    return false
  }

  const server = createGameTcpServer({
    host: options.host,
    port: options.port,
    encrypted: false,
    onClientError: options.onClientError,
    onPacket: (session: GameTcpSession, packet: GamePacket) => {
      const socket = session.socket
      const authenticatedServerId = authenticatedPeers.get(socket)

      if (packet.code === CENTER_PEER_HANDSHAKE_CODE) {
        if (authenticatedServerId !== undefined) {
          socket.destroy()
          return
        }

        const handshake = parseHandshake(packet.payload) as CenterPeerHandshake
        const identity = authenticator.verify(handshake)
        if (!identity) {
          socket.destroy()
          return
        }

        let snapshot: CenterServerSnapshot
        try {
          snapshot = registry.registerPeer(identity.serverId)
        } catch {
          socket.destroy()
          return
        }

        authenticatedPeers.set(socket, identity.serverId)
        const handshakeTimer = handshakeTimers.get(socket)
        if (handshakeTimer) clearTimeout(handshakeTimer)
        handshakeTimers.delete(socket)
        sessionsByServerId.set(identity.serverId, session)
        const credential = credentialsById.get(identity.serverId)!
        const acknowledgement = {
          ...snapshot,
          handshakeNonce: handshake.nonce,
          handshakeTimestamp: handshake.timestamp,
          signature: signCenterPeerAcknowledgement(
            credential.secret,
            identity.serverId,
            identity.serverName,
            handshake.timestamp,
            handshake.nonce,
          ),
        }
        socket.once('close', () => {
          authenticatedPeers.delete(socket)
          sessionsByServerId.delete(identity.serverId)
          macroDropSyncPending.delete(identity.serverId)
          sendMacroDropSnapshotIfReady()
          const disconnectedPlayers = players.removeServerPlayers(identity.serverId)
          for (let offset = 0; offset < disconnectedPlayers.length; offset += 100) {
            const batch = disconnectedPlayers.slice(offset, offset + 100)
            const payload = Buffer.allocUnsafe(4 + batch.length * 8)
            payload.writeInt32BE(batch.length, 0)
            batch.forEach((player, index) => {
              payload.writeInt32BE(player.id, 4 + index * 8)
              payload.writeInt32BE(0, 8 + index * 8)
            })
            broadcast(createPacket(CENTER_USER_OFFLINE_CODE, payload))
          }
          registry.disconnectPeer(identity.serverId)
        })
        session.send(createPacket(
          CENTER_PEER_HANDSHAKE_ACK_CODE,
          Buffer.from(JSON.stringify(acknowledgement), 'utf8'),
        ))
        session.send(createPacket(CENTER_UPDATE_CONFIG_STATE_CODE, Buffer.from([
          aasState ? 1 : 0,
          dailyAwardState ? 1 : 0,
        ])))
        return
      }

      if (authenticatedServerId === undefined) {
        socket.destroy()
        return
      }

      if (packet.code === CENTER_PEER_PING_CODE) {
        if (packet.payload.length !== 4) {
          socket.destroy()
          return
        }
        try {
          registry.updateOnlineCount(authenticatedServerId, packet.payload.readInt32BE(0))
        } catch {
          socket.destroy()
        }
        return
      }

      if (handlePlayerRegistrationPacket(session, authenticatedServerId, packet)) return
      if (handlePlayerPresencePacket(session, authenticatedServerId, packet)) return
      if (handleWorldBossPacket(packet)) return
      if (handleMacroDropPacket(authenticatedServerId, packet)) return
      if (handlePeerForwardingPacket(authenticatedServerId, packet)) return

      // No legacy business packet is enabled until its handler and data
      // ownership have been migrated and verified independently.
      socket.destroy()
    },
  })

  // A peer must authenticate promptly; otherwise idle sockets could consume
  // resources indefinitely before sending the HMAC handshake.
  server.on('connection', (socket) => {
    const timer = setTimeout(() => {
      if (authenticatedPeers.has(socket)) return
      handshakeTimers.delete(socket)
      try {
        options.onClientError?.(new Error('Center peer handshake timed out.'), socket)
      } catch {
        // A diagnostic callback must not prevent the unauthenticated socket from closing.
      }
      socket.destroy()
    }, handshakeTimeoutMs)
    timer.unref()
    handshakeTimers.set(socket, timer)
    socket.once('close', () => {
      clearTimeout(timer)
      handshakeTimers.delete(socket)
    })
  })

  return {
    server,
    registry,
    players,
    worldEvents,
    macroDrops,
    syncMacroDrops: sendMacroDropSnapshotIfReady,
    kickPlayer: (serverId, playerId) => sendKitoffUser(serverId, playerId),
    getConfigState,
    updateConfigState,
    updateAasState,
    activePlayer,
    chargeMoney,
    mailNotice,
    kitoffUser,
    experienceRateUpdate,
    noticeServerUpdate,
    systemNotice,
    reload,
    reloadServerList,
  }
}
