import { createPrivateKey, privateDecrypt, type KeyObject, constants } from 'node:crypto'

export class LegacyRsaDecryptionError extends Error {
  constructor() {
    super('Legacy RSA login payload could not be decrypted.')
    this.name = 'LegacyRsaDecryptionError'
  }
}

const XML_FIELDS = ['Modulus', 'Exponent', 'P', 'Q', 'DP', 'DQ', 'InverseQ', 'D'] as const
type XmlField = typeof XML_FIELDS[number]

function decodeXmlBase64(value: string): Buffer {
  if (!value || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)) {
    throw new LegacyRsaDecryptionError()
  }
  const decoded = Buffer.from(value, 'base64')
  if (decoded.length === 0 || decoded.toString('base64') !== value) {
    throw new LegacyRsaDecryptionError()
  }
  return decoded
}

/** Import the .NET RSACryptoServiceProvider ToXmlString(true) representation. */
export function importLegacyRsaPrivateKey(xml: string): KeyObject {
  try {
    if (typeof xml !== 'string' || xml.length > 16_384 || !/^\s*<RSAKeyValue>/.test(xml) || !/<\/RSAKeyValue>\s*$/.test(xml)) {
      throw new LegacyRsaDecryptionError()
    }

    const values = new Map<XmlField, string>()
    for (const field of XML_FIELDS) {
      const match = xml.match(new RegExp('<' + field + '>([^<]+)</' + field + '>'))
      if (!match) throw new LegacyRsaDecryptionError()
      values.set(field, match[1]!)
    }

    const toJwk = (field: XmlField): string => decodeXmlBase64(values.get(field)!).toString('base64url')
    const key = createPrivateKey({
      key: {
        kty: 'RSA',
        n: toJwk('Modulus'),
        e: toJwk('Exponent'),
        d: toJwk('D'),
        p: toJwk('P'),
        q: toJwk('Q'),
        dp: toJwk('DP'),
        dq: toJwk('DQ'),
        qi: toJwk('InverseQ'),
      },
      format: 'jwk',
    })
    if (key.asymmetricKeyType !== 'rsa') throw new LegacyRsaDecryptionError()
    return key
  } catch {
    throw new LegacyRsaDecryptionError()
  }
}

/** Legacy Flash uses PKCS#1 v1.5 RSA encryption (OAEP=false). */
export function decryptLegacyRsaPayload(ciphertext: Buffer, privateKey: KeyObject): Buffer {
  try {
    if (!Buffer.isBuffer(ciphertext) || ciphertext.length === 0 || privateKey.asymmetricKeyType !== 'rsa') {
      throw new LegacyRsaDecryptionError()
    }
    return privateDecrypt({ key: privateKey, padding: constants.RSA_PKCS1_PADDING }, ciphertext)
  } catch {
    throw new LegacyRsaDecryptionError()
  }
}
