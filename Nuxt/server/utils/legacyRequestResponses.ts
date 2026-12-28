import { deflateSync } from 'node:zlib'

const checkRegistrationXml = '<Result value="true" message="Registered!" status="1" />'

export function createCheckRegistrationPayload(): Buffer {
  return deflateSync(Buffer.from(checkRegistrationXml, 'utf8'), { level: 9 })
}

export function createShortcutResponse(): string {
  return 'Not support right now'
}
