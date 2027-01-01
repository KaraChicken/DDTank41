import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { spawn } from 'node:child_process'
import net from 'node:net'
import { setTimeout as delay } from 'node:timers/promises'
import { WebSocket } from 'ws'

const targetPort = 39501
const proxyPort = 39502
const targetId = 'ci-echo'
const secret = 'ci-socket-proxy-secret-with-at-least-32-bytes'
const origin = 'http://127.0.0.1:3000'

const echoServer = net.createServer((socket) => {
  socket.on('data', (data) => socket.write(data))
})
await new Promise((resolve, reject) => {
  echoServer.once('error', reject)
  echoServer.listen(targetPort, '127.0.0.1', resolve)
})

const proxy = spawn(process.execPath, ['--experimental-strip-types', 'scripts/game-socket-proxy.ts'], {
  env: {
    ...process.env,
    NUXT_GAME_SOCKET_TARGETS: JSON.stringify([{ id: targetId, host: '127.0.0.1', port: targetPort }]),
    NUXT_GAME_SOCKET_PROXY_SECRET: secret,
    NUXT_GAME_SOCKET_ALLOWED_ORIGINS: origin,
    NUXT_GAME_SOCKET_HOST: '127.0.0.1',
    NUXT_GAME_SOCKET_PORT: String(proxyPort),
  },
  stdio: ['ignore', 'pipe', 'pipe'],
})

let proxyOutput = ''
proxy.stdout.on('data', chunk => { proxyOutput += chunk.toString() })
proxy.stderr.on('data', chunk => { proxyOutput += chunk.toString() })

let webSocket
try {
  let ready = false
  for (let attempt = 0; attempt < 40; attempt += 1) {
    if (proxy.exitCode !== null) throw new Error(proxyOutput || 'Socket proxy exited before listening.')
    try {
      await new Promise((resolve, reject) => {
        const socket = net.createConnection({ host: '127.0.0.1', port: proxyPort })
        socket.once('connect', () => { socket.destroy(); resolve() })
        socket.once('error', reject)
      })
      ready = true
      break
    } catch {
      await delay(100)
    }
  }
  assert.equal(ready, true, 'Socket proxy should start listening')

  const expires = Math.floor(Date.now() / 1000) + 60
  const signature = createHmac('sha256', secret)
    .update(targetId + '.' + expires)
    .digest('base64url')
  const url = `ws://127.0.0.1:${proxyPort}/ws/${targetId}?expires=${expires}&signature=${signature}`

  async function assertUpgradeRejected(candidateUrl, candidateOrigin) {
    const candidate = new WebSocket(candidateUrl, { headers: { Origin: candidateOrigin } })
    const outcome = await new Promise((resolve) => {
      candidate.once('open', () => {
        candidate.close()
        resolve('open')
      })
      candidate.once('unexpected-response', (_request, response) => {
        response.resume()
        resolve(response.statusCode)
      })
      candidate.once('error', () => resolve('error'))
    })
    assert.notEqual(outcome, 'open', 'Invalid proxy credentials or origins must not upgrade')
  }

  await assertUpgradeRejected(url, 'https://untrusted.example')
  await assertUpgradeRejected(url.replace(signature, 'invalid-signature'), origin)

  webSocket = new WebSocket(url, { headers: { Origin: origin } })
  await new Promise((resolve, reject) => {
    webSocket.once('open', resolve)
    webSocket.once('error', reject)
  })

  const message = 'ruffle-tcp-proxy-roundtrip'
  const echoed = new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Timed out waiting for TCP echo.')), 3000)
    webSocket.once('message', (data) => {
      clearTimeout(timeout)
      resolve(data.toString())
    })
  })
  webSocket.send(message)
  assert.equal(await echoed, message, 'WebSocket payload should round-trip through TCP')
  console.log('PASS: authenticated WebSocket-to-TCP game socket proxy')
} finally {
  webSocket?.close()
  proxy.kill()
  await new Promise(resolve => echoServer.close(resolve))
}
