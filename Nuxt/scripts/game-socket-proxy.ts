import { createHmac, timingSafeEqual } from 'node:crypto'
import { createServer, type IncomingMessage } from 'node:http'
import type { Duplex } from 'node:stream'
import net from 'node:net'
import { WebSocket, WebSocketServer } from 'ws'

interface SocketTarget {
  id: string
  host: string
  port: number
}

interface ResolvedTarget {
  host: string
  port: number
}

const rawTargets = process.env.NUXT_GAME_SOCKET_TARGETS || ''
const secret = process.env.NUXT_GAME_SOCKET_PROXY_SECRET || ''
const allowedOrigins = new Set(
  (process.env.NUXT_GAME_SOCKET_ALLOWED_ORIGINS || '')
    .split(',')
    .map(value => value.trim())
    .filter(Boolean),
)
const port = Number(process.env.NUXT_GAME_SOCKET_PORT || 3001)
const host = process.env.NUXT_GAME_SOCKET_HOST || '0.0.0.0'

if (!rawTargets || !secret || allowedOrigins.size === 0) {
  throw new Error('Set NUXT_GAME_SOCKET_TARGETS, NUXT_GAME_SOCKET_PROXY_SECRET and NUXT_GAME_SOCKET_ALLOWED_ORIGINS before starting the game socket proxy.')
}

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('NUXT_GAME_SOCKET_PORT must be a valid TCP port.')
}

let parsedTargets: unknown
try {
  parsedTargets = JSON.parse(rawTargets)
} catch {
  throw new Error('NUXT_GAME_SOCKET_TARGETS must be a JSON array.')
}

if (!Array.isArray(parsedTargets) || parsedTargets.length === 0) {
  throw new Error('NUXT_GAME_SOCKET_TARGETS must contain at least one server.')
}

const targets = new Map<string, ResolvedTarget>()
for (const rawTarget of parsedTargets as unknown[]) {
  const target = rawTarget as Partial<SocketTarget> | null
  if (
    !target
    || typeof target.id !== 'string'
    || !/^[A-Za-z0-9_-]{1,64}$/.test(target.id)
    || targets.has(target.id)
    || typeof target.host !== 'string'
    || !/^[A-Za-z0-9.:-]+$/.test(target.host)
    || !Number.isInteger(target.port)
    || (target.port as number) < 1
    || (target.port as number) > 65535
  ) {
    throw new Error('Each socket target must have a unique id, a valid host and a valid port.')
  }
  targets.set(target.id, { host: target.host, port: target.port as number })
}

function rejectUpgrade(socket: Duplex, status: number, message: string): void {
  socket.write(`HTTP/1.1 ${status} ${message}\r\nConnection: close\r\n\r\n`)
  socket.destroy()
}

function isValidTicket(id: string, expiresValue: string | null, signature: string | null): boolean {
  const expires = Number(expiresValue)
  const now = Math.floor(Date.now() / 1000)
  if (!Number.isInteger(expires) || expires <= now || expires > now + 9 * 60 * 60) return false
  if (typeof signature !== 'string') return false

  const expected = createHmac('sha256', secret)
    .update(id + '.' + expires)
    .digest()
  let provided: Buffer
  try {
    provided = Buffer.from(signature, 'base64url')
  } catch {
    return false
  }
  return provided.length === expected.length && timingSafeEqual(provided, expected)
}

const server = createServer((_request, response) => {
  response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' })
  response.end('Not found')
})
const webSockets = new WebSocketServer({ noServer: true, perMessageDeflate: false })

server.on('upgrade', (request: IncomingMessage, socket: Duplex, head: Buffer) => {
  let requestUrl: URL
  try {
    requestUrl = new URL(request.url || '/', 'http://localhost')
  } catch {
    rejectUpgrade(socket, 400, 'Bad Request')
    return
  }

  const match = /^\/ws\/([A-Za-z0-9_-]{1,64})$/.exec(requestUrl.pathname)
  if (!match) {
    rejectUpgrade(socket, 404, 'Not Found')
    return
  }

  const origin = request.headers.origin
  if (typeof origin !== 'string' || !allowedOrigins.has(origin)) {
    rejectUpgrade(socket, 403, 'Forbidden')
    return
  }

  const targetId = match[1]!
  const target = targets.get(targetId)
  if (!target || !isValidTicket(targetId, requestUrl.searchParams.get('expires'), requestUrl.searchParams.get('signature'))) {
    rejectUpgrade(socket, 403, 'Forbidden')
    return
  }

  webSockets.handleUpgrade(request, socket, head, (webSocket) => {
    const tcpSocket = net.createConnection({ host: target.host, port: target.port })
    tcpSocket.setNoDelay(true)

    webSocket.on('message', (data) => {
      if (!tcpSocket.destroyed && tcpSocket.writable) tcpSocket.write(data)
    })

    tcpSocket.on('data', (data) => {
      if (webSocket.readyState === WebSocket.OPEN) webSocket.send(data, { binary: true })
    })

    tcpSocket.on('error', () => {
      if (webSocket.readyState === WebSocket.OPEN) webSocket.close(1011, 'TCP connection failed')
    })

    tcpSocket.on('close', () => {
      if (webSocket.readyState === WebSocket.OPEN) webSocket.close()
    })

    webSocket.on('close', () => tcpSocket.destroy())
    webSocket.on('error', () => tcpSocket.destroy())
  })
})

server.listen(port, host, () => {
  process.stdout.write(`DDTank Ruffle TCP proxy listening on ${host}:${port} for ${targets.size} configured game server(s).\n`)
})
