import assert from 'node:assert/strict'
import { GamePacketStreamCodec } from '../server/protocol/gsPacket.ts'
import { decodeLegacyLoginPlaintext, decodeLegacyLoginRequest, LegacyLoginPayloadError } from '../server/protocol/legacyLogin.ts'

const requestPayload = Buffer.alloc(12)
requestPayload.writeInt32BE(4100, 0)
requestPayload.writeInt32BE(0, 4)
requestPayload.writeUInt32BE(0x12345678, 8)
const request = decodeLegacyLoginRequest(1, requestPayload)
assert.equal(request.kind, 'login')
if (request.kind === 'login') {
  assert.equal(request.request.version, 4100)
  assert.equal(request.request.clientType, 0)
  assert.deepEqual(request.request.encryptedPayload, requestPayload.subarray(8))
}
assert.deepEqual(decodeLegacyLoginRequest(1, Buffer.from([0,0,0,1,0,0,0,69,1])).kind, 'ignored-client-type')
assert.throws(() => decodeLegacyLoginRequest(2, requestPayload), LegacyLoginPayloadError)
assert.throws(() => decodeLegacyLoginRequest(1, Buffer.alloc(8)), LegacyLoginPayloadError)

const prefix = Buffer.from([0x07, 0xea, 12, 31, 23, 59, 58])
const key = Buffer.from([1, 2, 3, 4, 5, 6, 7, 8])
const credentials = Buffer.from('test-account,secret-password', 'utf8')
const decoded = decodeLegacyLoginPlaintext(Buffer.concat([prefix, key, credentials]))

assert.deepEqual(decoded.clientDate, {
  year: 2026, month: 12, day: 31, hour: 23, minute: 59, second: 58,
})
assert.deepEqual(decoded.sessionKey, key)
assert.equal(decoded.account, 'test-account')
assert.equal(decoded.password, 'secret-password')

for (const invalid of [
  Buffer.alloc(15),
  Buffer.concat([prefix, key, Buffer.from(',password')]),
  Buffer.concat([prefix, key, Buffer.from('account,')]),
  Buffer.concat([prefix, key, Buffer.from('account,password,extra')]),
  Buffer.concat([Buffer.from([0x07, 0xea, 2, 31, 0, 0, 0]), key, credentials]),
  Buffer.concat([Buffer.from([0x07, 0xea, 2, 29, 0, 0, 0]), key, credentials]),
  Buffer.concat([prefix, key, Buffer.from([0xff, 0xfe])]),
]) {
  assert.throws(() => decodeLegacyLoginPlaintext(invalid), LegacyLoginPayloadError)
}

console.log('PASS: legacy SWF login plaintext layout and credentials')
console.log('PASS: malformed dates, separators, truncation and UTF-8 rejection')

console.log('PASS: legacy LOGIN envelope, version/client type and ciphertext extraction')

const clientCodec = new GamePacketStreamCodec(true)
const serverCodec = new GamePacketStreamCodec(true)
const loginFrame = clientCodec.encode({
  code: 1, clientId: 0, parameter1: 0, parameter2: 0,
  payload: Buffer.from('legacy-login-envelope'),
})
assert.equal(serverCodec.decode(loginFrame)[0]?.code, 1)

const negotiatedKey = Buffer.from([11, 22, 33, 44, 55, 66, 77, 88])
clientCodec.setKey(negotiatedKey)
serverCodec.setKey(negotiatedKey)
const postLoginFrame = clientCodec.encode({
  code: 47, clientId: 123, parameter1: 0, parameter2: 0,
  payload: Buffer.from([1, 2, 3]),
})
assert.deepEqual(serverCodec.decode(postLoginFrame)[0], {
  code: 47, clientId: 123, parameter1: 0, parameter2: 0,
  payload: Buffer.from([1, 2, 3]),
})
const responseFrame = serverCodec.encode({
  code: 1, clientId: 123, parameter1: 0, parameter2: 0,
  payload: Buffer.from([0]),
})
assert.equal(clientCodec.decode(responseFrame)[0]?.payload[0], 0)
console.log('PASS: encrypted SWF LOGIN uses default key, then negotiated 8-byte session key')
