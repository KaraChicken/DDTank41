/**
 * Decode the plaintext produced by the legacy Game.Server RSA login decryptor.
 * Wire layout is sourced from GameSocketOut.sendLogin and UserLoginHandler:
 * UTC date (7 bytes), 8-byte session key, then UTF-8 "account,password".
 */
export interface LegacyLoginCredentials {
  clientDate: {
    year: number
    month: number
    day: number
    hour: number
    minute: number
    second: number
  }
  sessionKey: Buffer
  account: string
  password: string
}

export interface LegacyLoginRequest {
  version: number
  clientType: number
  encryptedPayload: Buffer
}

export type LegacyLoginRequestResult =
  | { kind: 'login'; request: LegacyLoginRequest }
  | { kind: 'ignored-client-type'; version: number; clientType: 69 }

export class LegacyLoginPayloadError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'LegacyLoginPayloadError'
  }
}

/** Decode the LOGIN (opcode 1) body: Int32 version, Int32 client type, RSA ciphertext. */
export function decodeLegacyLoginRequest(code: number, payload: Buffer): LegacyLoginRequestResult {
  if (code !== 1) throw new LegacyLoginPayloadError('Expected legacy LOGIN opcode 1.')
  if (payload.length <= 8) throw new LegacyLoginPayloadError('Legacy login request is truncated.')

  const version = payload.readInt32BE(0)
  const clientType = payload.readInt32BE(4)
  if (clientType === 69) return { kind: 'ignored-client-type', version, clientType: 69 }

  return {
    kind: 'login',
    request: { version, clientType, encryptedPayload: Buffer.from(payload.subarray(8)) },
  }
}

export function decodeLegacyLoginPlaintext(plaintext: Buffer): LegacyLoginCredentials {
  if (plaintext.length <= 15) {
    throw new LegacyLoginPayloadError('Legacy login plaintext is truncated.')
  }

  const clientDate = {
    year: plaintext.readUInt16BE(0),
    month: plaintext.readUInt8(2),
    day: plaintext.readUInt8(3),
    hour: plaintext.readUInt8(4),
    minute: plaintext.readUInt8(5),
    second: plaintext.readUInt8(6),
  }

  const daysInMonth = clientDate.month >= 1 && clientDate.month <= 12
    ? new Date(Date.UTC(clientDate.year, clientDate.month, 0)).getUTCDate()
    : 0
  if (
    clientDate.day < 1 || clientDate.day > daysInMonth ||
    clientDate.hour > 23 || clientDate.minute > 59 || clientDate.second > 59
  ) {
    throw new LegacyLoginPayloadError('Legacy login client date is invalid.')
  }

  let credentials: string
  try {
    credentials = new TextDecoder('utf-8', { fatal: true }).decode(plaintext.subarray(15))
  } catch {
    throw new LegacyLoginPayloadError('Legacy login credentials are not valid UTF-8.')
  }
  const separator = credentials.indexOf(',')
  if (separator <= 0 || separator === credentials.length - 1 || credentials.indexOf(',', separator + 1) !== -1) {
    throw new LegacyLoginPayloadError('Legacy login credentials must contain exactly one account separator.')
  }

  const account = credentials.slice(0, separator)
  const password = credentials.slice(separator + 1)
  if (account.length > 254 || password.length > 128) {
    throw new LegacyLoginPayloadError('Legacy login credentials exceed supported limits.')
  }

  return {
    clientDate,
    sessionKey: Buffer.from(plaintext.subarray(7, 15)),
    account,
    password,
  }
}


import type { KeyObject } from 'node:crypto'
import { decryptLegacyRsaPayload } from './legacyRsa.ts'
import type { GameTcpSession } from '../runtime/gameTcpServer.ts'
import { consumeGameLoginTicket, findAccountByIdentifier, verifyPassword } from '../utils/auth.ts'
import { getCharacterForAccount } from '../repositories/gameplayRepository.ts'
import { RoadLoginSessionRegistry } from '../services/roadLoginSessionRegistry.ts'
import type { CenterGamePeerClient } from '../services/centerGamePeerClient.ts'

export interface AuthenticatedLegacyGamePlayer {
  accountId: number
  characterId: number
  account: string
  nickname: string
  passwordProof: string
  guildId: number
  guildName: string
  attack: number
  defence: number
  agility: number
  luck: number
  gp: number
  grade: number
  sex: number
  style: string
  colors: string
  skin: string
  isBanned?: boolean
}

export interface LegacyLoginHandlerOptions {
  privateKey: KeyObject
  sessions?: RoadLoginSessionRegistry
  authenticate?: (account: string, password: string) => Promise<AuthenticatedLegacyGamePlayer | null>
  /**
   * Complete the legacy center-server approval / GamePlayer activation step.
   * The old Game.Server does not consider the player online until its
   * LoginServerConnector receives the allow-login acknowledgement.
   */
  centerPeer?: CenterGamePeerClient
  onAuthenticated: (context: {
    session: GameTcpSession
    player: AuthenticatedLegacyGamePlayer
    version: number
    clientType: number
  }) => void | Promise<void>
}

const DEFAULT_LOGIN_SESSIONS = new RoadLoginSessionRegistry()

export async function authenticateSqliteGameAccount(
  accountName: string,
  password: string,
): Promise<AuthenticatedLegacyGamePlayer | null> {
  const account = findAccountByIdentifier(accountName)
  if (!account) return null
  const passwordMatches = await verifyPassword(password, account.password_hash)
  const ticketMatches = passwordMatches ? false : consumeGameLoginTicket(account.id, password)
  if (!passwordMatches && !ticketMatches) return null
  if (account.is_banned === 1) {
    return {
      accountId: account.id,
      characterId: -2,
      account: account.username,
      nickname: '',
      passwordProof: account.password_hash,
      guildId: 0,
      guildName: '',
      attack: 0,
      defence: 0,
      agility: 0,
      luck: 0,
      gp: 0,
      grade: 1,
      sex: 0,
      style: '',
      colors: '',
      skin: '',
      isBanned: true,
    }
  }

  const character = getCharacterForAccount(account.id)
  if (!character) return null

  return {
    accountId: account.id,
    characterId: character.id,
    account: account.username,
    nickname: character.nickname,
    passwordProof: account.password_hash,
    guildId: character.guild_id ?? 0,
    guildName: character.guild_name ?? '',
    attack: character.attack,
    defence: character.defence,
    agility: character.agility,
    luck: character.luck,
    gp: character.gp,
    grade: character.grade,
    sex: character.sex,
    style: character.style,
    colors: character.colors,
    skin: character.skin,
  }
}

function createKitoffPacket(message: string) {
  const encoded = Buffer.from(message, 'utf8')
  const payload = Buffer.allocUnsafe(2 + encoded.length + 1)
  payload.writeUInt16BE(encoded.length + 1, 0)
  encoded.copy(payload, 2)
  payload[payload.length - 1] = 0
  return {
    code: 2,
    clientId: 0,
    parameter1: 0,
    parameter2: 0,
    payload,
  }
}

/**
 * TypeScript port of Game.Server.Packets.Client.UserLoginHandler.
 *
 * The TCP stream must be created with encrypted=true: the SWF sends LOGIN
 * using ByteSocket's default key, then switches to the random 8-byte key
 * immediately after sending the RSA ciphertext.
 */
export function createLegacyLoginPacketHandler(options: LegacyLoginHandlerOptions) {
  const sessions = options.sessions ?? DEFAULT_LOGIN_SESSIONS
  const authenticate = options.authenticate ?? authenticateSqliteGameAccount

  return async (session: GameTcpSession, packet: import('./gsPacket.ts').GamePacket): Promise<void> => {
    const envelope = decodeLegacyLoginRequest(packet.code, packet.payload)
    if (envelope.kind === 'ignored-client-type') return

    let credentials: LegacyLoginCredentials
    try {
      const plaintext = decryptLegacyRsaPayload(envelope.request.encryptedPayload, options.privateKey)
      credentials = decodeLegacyLoginPlaintext(plaintext)
    } catch {
      session.send(createKitoffPacket('登入資料無效。'))
      session.socket.end()
      return
    }

    // Match C#: setKey occurs immediately after RSA decryption, before
    // duplicate-account and account-verification checks.
    session.setKey(credentials.sessionKey)

    const player = await authenticate(credentials.account, credentials.password)
    if (player?.isBanned) {
      session.send(createKitoffPacket('帳號已被封鎖。'))
      session.socket.end()
      return
    }
    if (
      player && (!Number.isSafeInteger(player.characterId) || player.characterId <= 0 || player.characterId > 2_147_483_647)
    ) {
      session.send(createKitoffPacket('角色資料無效。'))
      session.socket.end()
      return
    }
    if (!player || sessions.containsAccount(player.account)) {
      session.send(createKitoffPacket('帳號或密碼錯誤，或帳號已在線上。'))
      session.socket.end()
      return
    }

    const client = {
      isConnected: true,
      player: { account: player.account },
    }
    let centerReserved = false
    session.socket.once('close', () => {
      client.isConnected = false
      sessions.clearLoginPlayerIfSame(player.characterId, client)
      if (centerReserved) options.centerPeer?.notifyOffline(player.characterId, player.guildId)
    })

    // The C# flow registers the authenticated player in Center before asking
    // Center to reserve the account on this Game Server.
    if (options.centerPeer) {
      try {
        await options.centerPeer.registerPlayer({
          playerId: player.characterId,
          account: player.account,
          passwordProof: player.passwordProof,
          isFirst: false,
        })
        const allowed = await options.centerPeer.requestLogin(player.characterId)
        if (!allowed) {
          session.send(createKitoffPacket('帳號已在其他伺服器登入。'))
          session.socket.end()
          return
        }
        centerReserved = true
        if (session.socket.destroyed) {
          options.centerPeer.notifyOffline(player.characterId, player.guildId)
          return
        }
      } catch {
        session.send(createKitoffPacket('登入伺服器暫時無法連線。'))
        session.socket.end()
        return
      }
    }

    sessions.add(player.characterId, client)
    try {
      await options.onAuthenticated({
        session,
        player,
        version: envelope.request.version,
        clientType: envelope.request.clientType,
      })
      if (session.socket.destroyed) {
        if (centerReserved) options.centerPeer?.notifyOffline(player.characterId, player.guildId)
        sessions.clearLoginPlayerIfSame(player.characterId, client)
        return
      }
      options.centerPeer?.notifyOnline(player.characterId, player.guildId)
    } catch (error) {
      sessions.clearLoginPlayerIfSame(player.characterId, client)
      if (centerReserved) options.centerPeer?.notifyOffline(player.characterId, player.guildId)
      session.socket.destroy()
      throw error
    }
  }
}
