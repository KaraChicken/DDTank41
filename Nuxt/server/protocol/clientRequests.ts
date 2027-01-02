import { TextDecoder } from 'node:util'

export const SWF_CLIENT_OPCODE = {
  unchainEquipment: 47,
  moveGoods: 49,
  equipmentList: 74,
  guildCommand: 129,
} as const

export interface MoveGoodsRequest {
  fromBagType: number
  fromPlace: number
  toBagType: number
  toPlace: number
  count: number
  allMove: boolean
}

export type EquipmentListRequest =
  | { byPlayerId: true; playerId: number }
  | { byPlayerId: false; nickname: string }

export type GuildCommandRequest =
  | { subCommand: 0; guildId: number }
  | { subCommand: 4 | 5; applicantPlayerId: number }
  | { subCommand: number; payload: Buffer }

export class ClientRequestProtocolError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ClientRequestProtocolError'
  }
}

class PayloadReader {
  private offset = 0
  private readonly payload: Buffer

  constructor(payload: Buffer) {
    this.payload = payload
  }

  get remaining(): number {
    return this.payload.length - this.offset
  }

  readByte(name: string): number {
    this.ensure(1, name)
    return this.payload.readUInt8(this.offset++)
  }

  readBoolean(name: string): boolean {
    // Match Flash ByteArray.readBoolean: every non-zero byte is true.
    return this.readByte(name) !== 0
  }

  readInt(name: string): number {
    this.ensure(4, name)
    const value = this.payload.readInt32BE(this.offset)
    this.offset += 4
    return value
  }

  readUTF(name: string): string {
    const length = this.readUnsignedShort(name + ' length')
    this.ensure(length, name)
    const bytes = this.payload.subarray(this.offset, this.offset + length)
    this.offset += length
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    } catch {
      throw new ClientRequestProtocolError(`${name} contains invalid UTF-8.`)
    }
  }

  readRemaining(): Buffer {
    const bytes = this.payload.subarray(this.offset)
    this.offset = this.payload.length
    return Buffer.from(bytes)
  }

  finish(): void {
    if (this.remaining !== 0) {
      throw new ClientRequestProtocolError(`Unexpected ${this.remaining} trailing payload byte(s).`)
    }
  }

  private readUnsignedShort(name: string): number {
    this.ensure(2, name)
    const value = this.payload.readUInt16BE(this.offset)
    this.offset += 2
    return value
  }

  private ensure(length: number, name: string): void {
    if (this.remaining < length) {
      throw new ClientRequestProtocolError(`Truncated payload while reading ${name}.`)
    }
  }
}

/** Decode SWF opcode 49: CHANGE_PLACE_GOODS. */
export function decodeMoveGoodsRequest(payload: Buffer): MoveGoodsRequest {
  const reader = new PayloadReader(payload)
  const request = {
    fromBagType: reader.readByte('source bag type'),
    fromPlace: reader.readInt('source place'),
    toBagType: reader.readByte('destination bag type'),
    toPlace: reader.readInt('destination place'),
    count: reader.readInt('item count'),
    allMove: reader.readBoolean('all-move flag'),
  }
  reader.finish()
  // Preserve the signed count for the legacy handler's own disconnect policy.
  return request
}

/** Decode SWF opcode 47: UNCHAIN_EQUIP. */
export function decodeUnchainEquipmentRequest(payload: Buffer): { fromSlot: number } {
  const reader = new PayloadReader(payload)
  const request = { fromSlot: reader.readInt('equipment source slot') }
  reader.finish()
  return request
}

/** Decode SWF opcode 74: ITEM_EQUIP (view another player's equipment). */
export function decodeEquipmentListRequest(payload: Buffer): EquipmentListRequest {
  const reader = new PayloadReader(payload)
  const byPlayerId = reader.readBoolean('player selector')
  const request = byPlayerId
    ? { byPlayerId: true as const, playerId: reader.readInt('player ID') }
    : { byPlayerId: false as const, nickname: reader.readUTF('player nickname') }
  reader.finish()
  return request
}

/** Decode SWF opcode 129: CONSORTIA_CMD application commands 0, 4 and 5. */
export function decodeGuildCommandRequest(payload: Buffer): GuildCommandRequest {
  const reader = new PayloadReader(payload)
  const subCommand = reader.readInt('guild subcommand')
  if (subCommand === 0) {
    const request = { subCommand: 0 as const, guildId: reader.readInt('guild ID') }
    reader.finish()
    return request
  }
  if (subCommand === 4 || subCommand === 5) {
    const request = {
      subCommand: subCommand as 4 | 5,
      applicantPlayerId: reader.readInt('applicant player ID'),
    }
    reader.finish()
    return request
  }
  // The legacy server has handlers for many more subcommands. Preserve their
  // opaque payloads so dispatch can be added without rejecting valid packets.
  return { subCommand, payload: reader.readRemaining() }
}
