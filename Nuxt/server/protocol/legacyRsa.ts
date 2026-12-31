import { createPrivateKey, privateDecrypt, type KeyObject, constants, timingSafeEqual } from 'node:crypto'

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
    const modulusLength = privateKey.asymmetricKeyDetails?.modulusLength
    if (!modulusLength || ciphertext.length !== Math.ceil(modulusLength / 8)) {
      throw new LegacyRsaDecryptionError()
    }

    // Node 22/OpenSSL builds may disable PKCS#1 v1.5 unpadding because of
    // padding-oracle risk. Perform the raw private operation, then scan the
    // entire encoded block before accepting its type-2 padding.
    const encoded = privateDecrypt({ key: privateKey, padding: constants.RSA_NO_PADDING }, ciphertext)
    if (encoded.length < 11 || !timingSafeEqual(encoded.subarray(0, 2), Buffer.from([0, 2]))) {
      throw new LegacyRsaDecryptionError()
    }

    let separator = 0
    let foundSeparator = 0
    for (let index = 2; index < encoded.length; index += 1) {
      const value = encoded[index]!
      const isZero = ((value | -value) >>> 31) ^ 1
      const isFirstZero = isZero & (foundSeparator ^ 1)
      separator += isFirstZero * (index - separator)
      foundSeparator |= isZero
    }

    if (foundSeparator !== 1 || separator < 10) {
      throw new LegacyRsaDecryptionError()
    }
    return Buffer.from(encoded.subarray(separator + 1))
  } catch {
    throw new LegacyRsaDecryptionError()
  }
}
