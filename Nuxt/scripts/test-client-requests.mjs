import assert from 'node:assert/strict'
import {
  ClientRequestProtocolError,
  decodeEquipmentListRequest,
  decodeGuildCommandRequest,
  decodeMoveGoodsRequest,
  decodeUnchainEquipmentRequest,
} from '../server/protocol/clientRequests.ts'

const int = (value) => {
  const buffer = Buffer.alloc(4)
  buffer.writeInt32BE(value)
  return buffer
}
const byte = (value) => Buffer.from([value])

assert.deepEqual(
  decodeMoveGoodsRequest(Buffer.concat([byte(0), int(31), byte(0), int(7), int(2), byte(1)])),
  { fromBagType: 0, fromPlace: 31, toBagType: 0, toPlace: 7, count: 2, allMove: true },
)
assert.deepEqual(decodeUnchainEquipmentRequest(int(8)), { fromSlot: 8 })
assert.deepEqual(decodeEquipmentListRequest(Buffer.concat([byte(1), int(1234)])), { byPlayerId: true, playerId: 1234 })
const nickname = Buffer.from('測試玩家', 'utf8')
const utf = Buffer.alloc(2)
utf.writeUInt16BE(nickname.length)
assert.deepEqual(
  decodeEquipmentListRequest(Buffer.concat([byte(0), utf, nickname])),
  { byPlayerId: false, nickname: '測試玩家' },
)
assert.deepEqual(decodeGuildCommandRequest(Buffer.concat([int(0), int(42)])), { subCommand: 0, guildId: 42 })
assert.deepEqual(decodeGuildCommandRequest(Buffer.concat([int(4), int(99)])), { subCommand: 4, applicantPlayerId: 99 })
assert.deepEqual(decodeGuildCommandRequest(Buffer.concat([int(5), int(99)])), { subCommand: 5, applicantPlayerId: 99 })

assert.throws(() => decodeMoveGoodsRequest(Buffer.from([0, 0])), ClientRequestProtocolError)
assert.equal(
  decodeMoveGoodsRequest(Buffer.concat([byte(0), int(1), byte(0), int(2), int(-1), byte(0)])).count,
  -1,
  'preserve negative count for the original handler disconnect policy',
)
assert.deepEqual(
  decodeEquipmentListRequest(Buffer.concat([byte(2), int(1234)])),
  { byPlayerId: true, playerId: 1234 },
  'Flash ByteArray.readBoolean treats any non-zero byte as true',
)
assert.deepEqual(
  decodeGuildCommandRequest(Buffer.concat([int(1), int(0), byte(7)])),
  { subCommand: 1, payload: Buffer.concat([int(0), byte(7)]) },
  'preserve valid unimplemented guild subcommand payloads for later dispatch',
)
assert.throws(() => decodeUnchainEquipmentRequest(Buffer.concat([int(1), byte(0)])), ClientRequestProtocolError)

console.log('PASS: SWF inventory, equipment-view and guild-application request payload decoding')
console.log('PASS: truncation, opaque guild payload preservation and trailing-byte rejection')
console.log('PASS: Flash boolean and legacy negative-count semantics preserved')
