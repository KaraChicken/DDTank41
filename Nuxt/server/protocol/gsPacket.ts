/** DDTank Game.Base.Packets.GSPacketIn wire header. */
export const GS_PACKET_HEADER_SIZE = 20
export const GS_PACKET_MAGIC = 29099
export const GS_PACKET_MAX_SIZE = 8192
export const DEFAULT_GAME_PACKET_KEY = Buffer.from([174, 191, 86, 120, 171, 205, 239, 241])

export interface GamePacket {
  code: number
  clientId: number
  parameter1: number
  parameter2: number
  payload: Buffer
}

export class GamePacketProtocolError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'GamePacketProtocolError'
  }
}

function parseFrame(frame: Buffer): GamePacket {
  return {
    code: frame.readInt16BE(6),
    clientId: frame.readInt32BE(8),
    parameter1: frame.readInt32BE(12),
    parameter2: frame.readInt32BE(16),
    payload: Buffer.from(frame.subarray(GS_PACKET_HEADER_SIZE)),
  }
}

/**
 * Decode complete, unencrypted legacy packets from a TCP chunk.
 * Returns the unconsumed suffix for the next data event. The legacy encrypted
 * stream mode is stateful and intentionally handled by a separate codec.
 */
export function decodeGamePackets(chunk: Buffer, pending = Buffer.alloc(0)): {
  packets: GamePacket[]
  pending: Buffer
} {
  const input = pending.length ? Buffer.concat([pending, chunk]) : chunk
  const packets: GamePacket[] = []
  let offset = 0

  while (input.length - offset >= GS_PACKET_HEADER_SIZE) {
    const magic = input.readUInt16BE(offset)
    const length = input.readUInt16BE(offset + 2)

    if (magic !== GS_PACKET_MAGIC) {
      throw new GamePacketProtocolError(`Invalid packet magic at byte ${offset}.`)
    }
    if (length < GS_PACKET_HEADER_SIZE || length > GS_PACKET_MAX_SIZE) {
      throw new GamePacketProtocolError(`Invalid packet length ${length}.`)
    }
    if (input.length - offset < length) break

    packets.push(parseFrame(input.subarray(offset, offset + length)))
    offset += length
  }

  const remainder = input.subarray(offset)
  if (remainder.length > GS_PACKET_MAX_SIZE) {
    throw new GamePacketProtocolError('Incomplete packet exceeds the legacy maximum size.')
  }

  return { packets, pending: Buffer.from(remainder) }
}

/** Encode one unencrypted legacy packet, including its 20-byte header. */
export function encodeGamePacket(packet: GamePacket): Buffer {
  if (!Number.isInteger(packet.code) || packet.code < -32768 || packet.code > 32767) {
    throw new RangeError('code must be a signed 16-bit integer.')
  }
  for (const [name, value] of Object.entries({
    clientId: packet.clientId,
    parameter1: packet.parameter1,
    parameter2: packet.parameter2,
  })) {
    if (!Number.isInteger(value) || value < -2147483648 || value > 2147483647) {
      throw new RangeError(`${name} must be a signed 32-bit integer.`)
    }
  }

  const length = GS_PACKET_HEADER_SIZE + packet.payload.length
  if (length > GS_PACKET_MAX_SIZE) throw new RangeError(`Packet exceeds ${GS_PACKET_MAX_SIZE} bytes.`)

  const output = Buffer.allocUnsafe(length)
  output.writeUInt16BE(GS_PACKET_MAGIC, 0)
  output.writeUInt16BE(length, 2)
  output.writeUInt16BE(0, 4)
  output.writeInt16BE(packet.code, 6)
  output.writeInt32BE(packet.clientId, 8)
  output.writeInt32BE(packet.parameter1, 12)
  output.writeInt32BE(packet.parameter2, 16)
  packet.payload.copy(output, GS_PACKET_HEADER_SIZE)

  // Legacy GSPacketIn.WriteHeader computes the checksum before writing the
  // fields at offsets 6..19; newly constructed server packets therefore sum
  // the payload with the initial value 119.
  let checksum = 119
  for (let index = GS_PACKET_HEADER_SIZE; index < output.length; index++) checksum += output[index]!
  output.writeUInt16BE(checksum & 0x7f7f, 4)
  return output
}

/** Stateful legacy stream cipher used by Game.Server's encrypted clients. */
export class GamePacketStreamCodec {
  private pending = Buffer.alloc(0)
  private receiveKey = Buffer.from(DEFAULT_GAME_PACKET_KEY)
  private sendKey = Buffer.from(DEFAULT_GAME_PACKET_KEY)
  private readonly encrypted: boolean

  constructor(encrypted = false) {
    this.encrypted = encrypted
  }

  setKey(key: Buffer | Uint8Array): void {
    if (key.length !== 8) throw new RangeError('Legacy game packet keys must contain exactly 8 bytes.')
    this.receiveKey = Buffer.from(key)
    this.sendKey = Buffer.from(key)
  }

  push(chunk: Buffer): void {
    if (chunk.length === 0) return
    this.pending = this.pending.length ? Buffer.concat([this.pending, chunk]) : Buffer.from(chunk)
  }

  readPacket(): GamePacket | undefined {
    if (this.encrypted) return this.readEncryptedPacket()
    if (this.pending.length < GS_PACKET_HEADER_SIZE) return undefined

    const magic = this.pending.readUInt16BE(0)
    const length = this.pending.readUInt16BE(2)
    if (magic !== GS_PACKET_MAGIC) throw new GamePacketProtocolError('Invalid packet magic.')
    if (length < GS_PACKET_HEADER_SIZE || length > GS_PACKET_MAX_SIZE) {
      throw new GamePacketProtocolError(`Invalid packet length ${length}.`)
    }
    if (this.pending.length < length) return undefined

    const frame = this.pending.subarray(0, length)
    this.pending = Buffer.from(this.pending.subarray(length))
    return parseFrame(frame)
  }

  decode(chunk: Buffer): GamePacket[] {
    this.push(chunk)
    const packets: GamePacket[] = []
    let packet: GamePacket | undefined
    while ((packet = this.readPacket()) !== undefined) packets.push(packet)
    return packets
  }

  encode(packet: GamePacket): Buffer {
    const frame = encodeGamePacket(packet)
    return this.encrypted ? this.encrypt(frame, this.sendKey) : frame
  }

  private readEncryptedPacket(): GamePacket | undefined {
    if (this.pending.length < 4) return undefined

    const header = this.decrypt(this.pending.subarray(0, 4), Buffer.from(this.receiveKey))
    if (header.readUInt16BE(0) !== GS_PACKET_MAGIC) {
      throw new GamePacketProtocolError('Invalid encrypted packet magic.')
    }
    const length = header.readUInt16BE(2)
    if (length < GS_PACKET_HEADER_SIZE || length > GS_PACKET_MAX_SIZE) {
      throw new GamePacketProtocolError(`Invalid encrypted packet length ${length}.`)
    }
    if (this.pending.length < length) return undefined

    const frame = this.decrypt(this.pending.subarray(0, length), this.receiveKey)
    this.pending = Buffer.from(this.pending.subarray(length))
    return parseFrame(frame)
  }

  private decrypt(ciphertext: Buffer, key: Buffer): Buffer {
    const plaintext = Buffer.allocUnsafe(ciphertext.length)
    if (ciphertext.length === 0) return plaintext

    plaintext[0] = ciphertext[0]! ^ key[0]!
    for (let index = 1; index < ciphertext.length; index++) {
      const keyIndex = index % 8
      key[keyIndex] = ((key[keyIndex]! + ciphertext[index - 1]!) ^ index) & 0xff
      plaintext[index] = ((ciphertext[index]! - ciphertext[index - 1]!) ^ key[keyIndex]!) & 0xff
    }
    return plaintext
  }

  private encrypt(plaintext: Buffer, key: Buffer): Buffer {
    const ciphertext = Buffer.allocUnsafe(plaintext.length)
    if (plaintext.length === 0) return ciphertext

    ciphertext[0] = plaintext[0]! ^ key[0]!
    for (let index = 1; index < plaintext.length; index++) {
      const keyIndex = index % 8
      const previousCiphertext = ciphertext[index - 1]!
      key[keyIndex] = ((key[keyIndex]! + previousCiphertext) ^ index) & 0xff
      ciphertext[index] = ((plaintext[index]! ^ key[keyIndex]!) + previousCiphertext) & 0xff
    }
    return ciphertext
  }
}
