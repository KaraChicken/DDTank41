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

export interface LegacyLoginRequest {
  version: number
  clientType: number
  encryptedPayload: Buffer
}

export type LegacyLoginRequestResult =
  | { kind: 'login'; request: LegacyLoginRequest }
  | { kind: 'ignored-client-type'; version: number; clientType: 69 }

export class LegacyLoginPayloadError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'LegacyLoginPayloadError'
  }
}

/** Decode the LOGIN (opcode 1) body: Int32 version, Int32 client type, RSA ciphertext. */
export function decodeLegacyLoginRequest(code: number, payload: Buffer): LegacyLoginRequestResult {
  if (code !== 1) throw new LegacyLoginPayloadError('Expected legacy LOGIN opcode 1.')
  if (payload.length <= 8) throw new LegacyLoginPayloadError('Legacy login request is truncated.')

  const version = payload.readInt32BE(0)
  const clientType = payload.readInt32BE(4)
  if (clientType === 69) return { kind: 'ignored-client-type', version, clientType: 69 }

  return {
    kind: 'login',
    request: { version, clientType, encryptedPayload: Buffer.from(payload.subarray(8)) },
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

  const daysInMonth = clientDate.month >= 1 && clientDate.month <= 12
    ? new Date(Date.UTC(clientDate.year, clientDate.month, 0)).getUTCDate()
    : 0
  if (
    clientDate.day < 1 || clientDate.day > daysInMonth ||
    clientDate.hour > 23 || clientDate.minute > 59 || clientDate.second > 59
  ) {
    throw new LegacyLoginPayloadError('Legacy login client date is invalid.')
  }

  let credentials: string
  try {
    credentials = new TextDecoder('utf-8', { fatal: true }).decode(plaintext.subarray(15))
  } catch {
    throw new LegacyLoginPayloadError('Legacy login credentials are not valid UTF-8.')
  }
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
