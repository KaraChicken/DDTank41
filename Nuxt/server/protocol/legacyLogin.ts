/**
 * Decode the plaintext produced by the legacy Game.Server RSA login decryptor.
 * Wire layout is sourced from GameSocketOut.sendLogin and UserLoginHandler:
 * UTC date (7 bytes), 8-byte session key, then UTF-8 "account,password".
 */
export interface LegacyLoginCredentials {
  clientDate: {
    year: number
    month: number
    day: number
    hour: number
    minute: number
    second: number
  }
  sessionKey: Buffer
  account: string
  password: string
}

export class LegacyLoginPayloadError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'LegacyLoginPayloadError'
  }
}

export function decodeLegacyLoginPlaintext(plaintext: Buffer): LegacyLoginCredentials {
  if (plaintext.length <= 15) {
    throw new LegacyLoginPayloadError('Legacy login plaintext is truncated.')
  }

  const clientDate = {
    year: plaintext.readUInt16BE(0),
    month: plaintext.readUInt8(2),
    day: plaintext.readUInt8(3),
    hour: plaintext.readUInt8(4),
    minute: plaintext.readUInt8(5),
    second: plaintext.readUInt8(6),
  }

  if (
    clientDate.month < 1 || clientDate.month > 12 ||
    clientDate.day < 1 || clientDate.day > 31 ||
    clientDate.hour > 23 || clientDate.minute > 59 || clientDate.second > 59
  ) {
    throw new LegacyLoginPayloadError('Legacy login client date is invalid.')
  }

  const credentials = new TextDecoder('utf-8', { fatal: true }).decode(plaintext.subarray(15))
  const separator = credentials.indexOf(',')
  if (separator <= 0 || separator === credentials.length - 1 || credentials.indexOf(',', separator + 1) !== -1) {
    throw new LegacyLoginPayloadError('Legacy login credentials must contain exactly one account separator.')
  }

  const account = credentials.slice(0, separator)
  const password = credentials.slice(separator + 1)
  if (account.length > 254 || password.length > 128) {
    throw new LegacyLoginPayloadError('Legacy login credentials exceed supported limits.')
  }

  return {
    clientDate,
    sessionKey: Buffer.from(plaintext.subarray(7, 15)),
    account,
    password,
  }
}
