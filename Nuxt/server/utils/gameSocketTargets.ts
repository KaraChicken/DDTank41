import { isIP } from 'node:net'

export interface GameSocketTarget {
  id: string
  host: string
  port: number
}

function isValidHost(host: string): boolean {
  if (isIP(host) !== 0) return true
  if (host.length === 0 || host.length > 253 || /^[0-9.]+$/.test(host)) return false

  return host.split('.').every((label) => (
    label.length >= 1
    && label.length <= 63
    && /^[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?$/.test(label)
  ))
}

/**
 * Parse the public Ruffle socket target list. Invalid deployment configuration
 * must fail closed instead of leaking a TypeError or returning malformed hosts.
 */
export function parseGameSocketTargets(value: unknown): GameSocketTarget[] {
  let parsed: unknown = value
  if (typeof value === 'string') {
    try {
      parsed = JSON.parse(value)
    } catch {
      throw new Error('遊戲連線代理設定格式錯誤。')
    }
  }

  if (!Array.isArray(parsed) || parsed.length === 0) {
    throw new Error('尚未設定遊戲伺服器連線代理。')
  }

  const ids = new Set<string>()
  return parsed.map((item: unknown) => {
    if (typeof item !== 'object' || item === null || Array.isArray(item)) {
      throw new Error('遊戲伺服器連線代理設定無效。')
    }

    const target = item as Record<string, unknown>
    const id = target.id
    const host = target.host
    const port = target.port

    if (
      typeof id !== 'string'
      || !/^[A-Za-z0-9_-]{1,64}$/.test(id)
      || ids.has(id)
      || typeof host !== 'string'
      || !isValidHost(host)
      || typeof port !== 'number'
      || !Number.isInteger(port)
      || port < 1
      || port > 65535
    ) {
      throw new Error('遊戲伺服器連線代理設定無效。')
    }

    ids.add(id)
    return { id, host, port }
  })
}
