import type { AuthenticatedLegacyGamePlayer } from './legacyLogin.ts'
import type { GamePacket } from './gsPacket.ts'

function int32(value: number): Buffer {
  const bytes = Buffer.allocUnsafe(4)
  bytes.writeInt32BE(Number.isSafeInteger(value) ? value : 0, 0)
  return bytes
}

function int16(value: number): Buffer {
  const bytes = Buffer.allocUnsafe(2)
  bytes.writeUInt16BE(value & 0xffff, 0)
  return bytes
}

function byte(value: number): Buffer {
  return Buffer.from([value & 0xff])
}

function bool(value: boolean): Buffer {
  return byte(value ? 1 : 0)
}

function legacyString(value: string): Buffer {
  const bytes = Buffer.from(value, 'utf8')
  if (bytes.length > 32766) throw new RangeError('Legacy login string exceeds the protocol limit.')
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

/**
 * Port of AbstractPacketLib.SendLoginSuccess (opcode 1). Fields not yet
 * represented in the TypeScript character schema use the same zero/empty
 * defaults as a newly-created legacy PlayerInfo record.
 */
export function createLegacyLoginSuccessPacket(
  player: AuthenticatedLegacyGamePlayer,
  serverId: number,
  now = new Date(),
): GamePacket {
  const fields = [
    byte(0),
    int32(serverId),
    int32(player.attack),
    int32(player.defence),
    int32(player.agility),
    int32(player.luck),
    int32(player.gp),
    int32(0), // Repute
    int32(0), // Gold
    int32(0), // Money + MoneyLock
    int32(0), // Medal
    int32(0),
    int32(0), // Hide
    int32(0), // FightPower
    int32(0), // apprenticeshipState
    int32(0), // masterID
    legacyString(''),
    int32(0), // graduatesCount
    legacyString(''),
    legacyDate(new Date(2000, 0, 1)),
    byte(0), // typeVIP
    int32(0), // VIPLevel
    int32(0), // VIPExp
    legacyDate(new Date(2000, 0, 1)),
    legacyDate(new Date(2000, 0, 1)),
    int32(0), // VIPNextLevelDaysNeeded
    legacyDate(now),
    bool(false),
    int32(0), // OptionOnOff
    int32(0), // AchievementPoint
    legacyString(''),
    int32(0), // honorId
    int32(0), // OnlineTime
    bool(player.sex === 1),
    legacyString((player.style ?? '') + '&' + (player.colors ?? '')),
    legacyString(player.skin),
    int32(player.guildId),
    legacyString(player.guildName),
    int32(0), // badgeID
    int32(0), // DutyLevel
    legacyString(''),
    int32(0), // Right
    legacyString(''),
    int32(0), // ConsortiaHonor
    int32(0), // ConsortiaRiches
    bool(false),
    legacyString(''),
    legacyString(''),
    int32(0), // FailedPasswordAttemptCount
    legacyString(player.account),
    int32(0), // Nimbus
    legacyString(''),
    legacyString(''),
    int32(99999),
    int32(0), // BoxProgression
    int32(0), // GetBoxLevel
    int32(0), // AlreadyGetBox
    legacyDate(new Date(2000, 0, 1)),
    legacyDate(new Date(2000, 0, 1)),
    int32(0), // Riches
    int32(0), // dailyScore
    int32(0), // dailyWinCount
    int32(0), // dailyGameCount
    bool(false),
    int32(0), // DailyLeagueLastScore
    int32(0), // weeklyScore
    int32(0), // weeklyGameCount
    int32(0), // weeklyRanking
    int32(0), int32(0), int32(0), int32(0), int32(0), int32(0), int32(0),
    legacyDate(new Date(2000, 0, 1)),
    bool(false),
    int32(0), // badLuckNumber
    int32(0),
    legacyDate(now),
    int32(0),
    int32(0), // accumulativeLoginDays
    int32(0), // accumulativeAwardDays
    int32(0), // totemId
    int32(0), // necklaceExp
    int32(0),
  ]

  return {
    code: 1,
    clientId: player.characterId,
    parameter1: 0,
    parameter2: 0,
    payload: Buffer.concat(fields),
  }
}

/** Port of AbstractPacketLib.SendUpdatePublicPlayer (opcode 67). */
export function createLegacyPublicPlayerPacket(player: AuthenticatedLegacyGamePlayer): GamePacket {
  const defaultDate = new Date(2000, 0, 1)
  const fields = [
    int32(player.gp), int32(0), int32(0), int32(0),
    int32(0), int32(0), int32(0),
    int32(player.attack), int32(player.defence), int32(player.agility), int32(player.luck),
    int32(0), int32(0),
    legacyString(player.style), legacyString(player.colors), legacyString(player.skin),
    bool(false),
    int32(player.guildId), legacyString(player.guildName),
    int32(0), int32(0), int32(0), int32(0),
    legacyString(''), legacyString(''),
    int32(0), int32(0), int32(0), legacyString(''),
    int32(0), legacyString(''), int32(0), legacyString(''),
    legacyDate(defaultDate),
    int32(0), int32(0), legacyDate(defaultDate),
    int32(0), int32(0), int32(0), int32(0), int32(0),
    int32(0), int32(0), int32(0), int32(0), int32(0), int32(0),
    int32(0), int32(0),
    legacyDate(defaultDate),
    int32(0), int32(0), int32(0),
  ]
  return {
    code: 67,
    clientId: player.characterId,
    parameter1: 0,
    parameter2: 0,
    payload: Buffer.concat(fields),
  }
}

/**
 * Safe, empty-state counterparts for the first auxiliary packets emitted by
 * GamePlayer.Login when the SQLite model has no legacy VIP/rank/weakless data.
 */
export function createLegacyLoginBootstrapPackets(
  player: AuthenticatedLegacyGamePlayer,
  now = new Date(),
): GamePacket[] {
  const defaultDate = new Date(2000, 0, 1)
  return [
    {
      code: 15,
      clientId: player.characterId,
      parameter1: 0,
      parameter2: 0,
      payload: int32(0), // Empty weakless-guild progress byte array.
    },
    {
      code: 5,
      clientId: 0,
      parameter1: 0,
      parameter2: 0,
      payload: legacyDate(now),
    },
    {
      code: 13,
      clientId: 0,
      parameter1: 0,
      parameter2: 0,
      payload: Buffer.concat([bool(true), int32(0)]), // New character's daily award is available.
    },
    {
      code: 34,
      clientId: player.characterId,
      parameter1: 0,
      parameter2: 0,
      payload: int32(0), // No legacy title/rank records have been imported.
    },
    {
      code: 92,
      clientId: player.characterId,
      parameter1: 0,
      parameter2: 0,
      payload: Buffer.concat([
        byte(0), int32(0), int32(0), legacyDate(defaultDate),
        legacyDate(defaultDate), int32(0), bool(false),
      ]),
    },
    {
      code: 227,
      clientId: 0,
      parameter1: 0,
      parameter2: 0,
      payload: Buffer.concat([bool(false), int32(0), bool(false), bool(false)]),
    },
  ]
}
