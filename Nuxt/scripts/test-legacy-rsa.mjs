import assert from 'node:assert/strict'
import { constants, generateKeyPairSync, publicEncrypt } from 'node:crypto'
import { decryptLegacyRsaPayload, importLegacyRsaPrivateKey, LegacyRsaDecryptionError } from '../server/protocol/legacyRsa.ts'

const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048, publicExponent: 0x10001 })
const jwk = privateKey.export({ format: 'jwk' })
const fromBase64Url = (value) => Buffer.from(value, 'base64url').toString('base64')
const xml = [
  '<RSAKeyValue>',
  '<Modulus>' + fromBase64Url(jwk.n) + '</Modulus>',
  '<Exponent>' + fromBase64Url(jwk.e) + '</Exponent>',
  '<P>' + fromBase64Url(jwk.p) + '</P>',
  '<Q>' + fromBase64Url(jwk.q) + '</Q>',
  '<DP>' + fromBase64Url(jwk.dp) + '</DP>',
  '<DQ>' + fromBase64Url(jwk.dq) + '</DQ>',
  '<InverseQ>' + fromBase64Url(jwk.qi) + '</InverseQ>',
  '<D>' + fromBase64Url(jwk.d) + '</D>',
  '</RSAKeyValue>',
].join('')

const imported = importLegacyRsaPrivateKey(xml)
const plaintext = Buffer.from('legacy-login-payload,account,password', 'utf8')
const ciphertext = publicEncrypt({ key: publicKey, padding: constants.RSA_PKCS1_PADDING }, plaintext)
assert.deepEqual(decryptLegacyRsaPayload(ciphertext, imported), plaintext)
assert.throws(() => importLegacyRsaPrivateKey('<RSAKeyValue><Modulus>bad</Modulus></RSAKeyValue>'), LegacyRsaDecryptionError)
assert.throws(() => decryptLegacyRsaPayload(Buffer.from('invalid'), imported), LegacyRsaDecryptionError)
const malformedBlock = Buffer.alloc(256, 0x41)
malformedBlock[0] = 0
malformedBlock[1] = 1
const malformedCiphertext = publicEncrypt({ key: publicKey, padding: constants.RSA_NO_PADDING }, malformedBlock)
assert.throws(() => decryptLegacyRsaPayload(malformedCiphertext, imported), LegacyRsaDecryptionError)

console.log('PASS: .NET XML RSA private key import and PKCS#1 v1.5 decrypt')
console.log('PASS: malformed keys and ciphertext return one generic protocol error')
