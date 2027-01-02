import type { GamePacket } from './gsPacket.ts'
import type { GameTcpSession } from '../runtime/gameTcpServer.ts'
import type { AuthenticatedLegacyGamePlayer } from './legacyLogin.ts'

function int32(value: number): Buffer {
  const output = Buffer.allocUnsafe(4)
  output.writeInt32BE(Number.isSafeInteger(value) ? value : 0, 0)
  return output
}

function int16(value: number): Buffer {
  const output = Buffer.allocUnsafe(2)
  output.writeUInt16BE(value & 0xffff, 0)
  return output
}

function byte(value: number): Buffer {
  return Buffer.from([value & 0xff])
}

function bool(value: boolean): Buffer {
  return byte(value ? 1 : 0)
}

function legacyString(value: string): Buffer {
  const bytes = Buffer.from(value, 'utf8')
  if (bytes.length > 32766) throw new RangeError('Legacy equipment string exceeds the protocol limit.')
  return Buffer.concat([int16(bytes.length + 1), bytes, byte(0)])
}

function legacyDate(value: Date): Buffer {
  return Buffer.concat([
    int16(value.getFullYear()),
    byte(value.getMonth() + 1),
    byte(value.getDate()),
    byte(value.getHours()),
    byte(value.getMinutes()),
    byte(value.getSeconds()),
  ])
}

function readRequestedPlayer(payload: Buffer): { byId: boolean; id?: number; nickname?: string } {
  if (payload.length < 1 || (payload[0] !== 0 && payload[0] !== 1)) {
    throw new Error('Legacy equipment request has an invalid lookup flag.')
  }
  const byId = payload[0] === 1
  if (byId) {
    if (payload.length !== 5) throw new Error('Legacy equipment request player ID is malformed.')
    return { byId, id: payload.readInt32BE(1) }
  }

  if (payload.length < 3) throw new Error('Legacy equipment request nickname is truncated.')
  const length = payload.readInt16BE(1)
  if (length < 1 || payload.length !== 3 + length) throw new Error('Legacy equipment request nickname length is invalid.')
  const bytes = payload.subarray(3, 3 + length)
  const nickname = bytes[bytes.length - 1] === 0 ? bytes.subarray(0, -1).toString('utf8') : bytes.toString('utf8')
  if (!nickname) throw new Error('Legacy equipment request nickname is empty.')
  return { byId, nickname }
}

/** Port of UserEquipListHandler + the empty-inventory SendUserEquip response. */
export async function handleLegacyEquipmentListRequest(
  session: GameTcpSession,
  packet: GamePacket,
  player: AuthenticatedLegacyGamePlayer,
): Promise<void> {
  if (packet.code !== 74) throw new Error('Expected legacy equipment-list opcode 74.')
  const requested = readRequestedPlayer(packet.payload)
  const isSelf = requested.byId
    ? requested.id === player.characterId
    : requested.nickname === player.nickname
  if (!isSelf) {
    session.socket.destroy()
    return
  }

  const payload = Buffer.concat([
    int32(player.characterId),
    legacyString(player.nickname),
    int32(player.agility),
    int32(player.attack),
    legacyString(player.colors),
    legacyString(player.skin),
    int32(player.defence),
    int32(player.gp),
    int32(player.grade), // Grade
    int32(player.luck),
    int32(0), // HP
    int32(0), // Hide
    int32(0), // Repute
    bool(player.sex === 1),
    legacyString(player.style),
    int32(0), // Offer
    byte(0), // typeVIP
    int32(0), // VIPLevel
    int32(0), // Win
    int32(0), // Total
    int32(0), // Escape
    int32(player.guildId),
    legacyString(player.guildName),
    int32(0), // badgeID
    int32(0), // RichesOffer
    int32(0), // RichesRob
    bool(false), // IsMarried
    int32(0), // SpouseID
    legacyString(''), // SpouseName
    legacyString(''), // DutyName
    int32(0), // Nimbus
    int32(0), // FightPower
    int32(0), // apprenticeshipState
    int32(0), // masterID
    legacyString(''), // masterOrApprentices
    int32(0), // graduatesCount
    legacyString(''), // honourOfMaster
    int32(0), // AchievementPoint
    legacyString(''), // Honor
    legacyDate(new Date(Date.now() - 2 * 24 * 60 * 60 * 1000)),
    int32(0), int32(0), int32(0), int32(0), int32(0), // Texp
    bool(false),
    int32(0),
    int32(0), // totemId
    int32(0), // necklaceExp
    int32(0), // no equipment items yet
    int32(0), // no gemstone records yet
  ])

  session.send({
    code: 74,
    clientId: player.characterId,
    parameter1: 0,
    parameter2: 0,
    payload,
  })
}
