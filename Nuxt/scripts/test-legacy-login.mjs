import assert from 'node:assert/strict'
import { decodeLegacyLoginPlaintext, LegacyLoginPayloadError } from '../server/protocol/legacyLogin.ts'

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
  Buffer.concat([Buffer.from([0x07, 0xea, 13, 1, 0, 0, 0]), key, credentials]),
  Buffer.concat([prefix, key, Buffer.from([0xff, 0xfe])]),
]) {
  assert.throws(() => decodeLegacyLoginPlaintext(invalid), LegacyLoginPayloadError)
}

console.log('PASS: legacy SWF login plaintext layout and credentials')
console.log('PASS: malformed dates, separators, truncation and UTF-8 rejection')
