import { createPrivateKey } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { connectCenterGamePeer } from '../services/centerGamePeerClient.ts'
import { createLegacyGameTcpServer } from '../protocol/legacyGameServer.ts'
import { handleLegacyEquipmentListRequest } from '../protocol/legacyEquipment.ts'
import { handleLegacyUnchainEquipmentRequest } from '../protocol/legacyInventory.ts'

function required(name: string): string {
  const value = process.env[name]?.trim()
  if (!value) throw new Error(`Missing required environment variable ${name}.`)
  return value
}

function integer(name: string, min: number, max: number): number {
  const value = Number(required(name))
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    throw new Error(`Environment variable ${name} must be an integer from ${min} to ${max}.`)
  }
  return value
}

export default defineNitroPlugin(async (nitroApp) => {
  if (process.env.NUXT_GAME_TCP_ENABLED !== 'true') return

  const privateKeyPem = process.env.NUXT_GAME_RSA_PRIVATE_KEY
    ?? (process.env.NUXT_GAME_RSA_PRIVATE_KEY_PATH
      ? readFileSync(process.env.NUXT_GAME_RSA_PRIVATE_KEY_PATH, 'utf8')
      : '')
  if (!privateKeyPem) throw new Error('Set NUXT_GAME_RSA_PRIVATE_KEY or NUXT_GAME_RSA_PRIVATE_KEY_PATH.')

  const host = process.env.NUXT_GAME_TCP_HOST?.trim() || '0.0.0.0'
  const port = integer('NUXT_GAME_TCP_PORT', 1, 65535)
  const serverId = integer('NUXT_GAME_SERVER_ID', 1, 2_147_483_647)
  const serverName = required('NUXT_GAME_SERVER_NAME')
  const centerPeer = await connectCenterGamePeer({
    host: required('NUXT_CENTER_TCP_HOST'),
    port: integer('NUXT_CENTER_TCP_PORT', 1, 65535),
    serverId,
    serverName,
    secret: required('NUXT_CENTER_PEER_SECRET'),
  })

  const game = createLegacyGameTcpServer({
    host,
    port,
    serverId,
    privateKey: createPrivateKey(privateKeyPem),
    centerPeer,
    handlers: new Map([
      [47, handleLegacyUnchainEquipmentRequest],
      [74, handleLegacyEquipmentListRequest],
    ]),
    onAuthenticated: async () => {
      // Center approval is complete; the login pipeline sends the initial
      // Flash login-success and public-character packets after this hook.
    },
    onClientError: error => console.error('[legacy-game-tcp]', error),
  })

  game.server.on('listening', () => {
    console.info(`[legacy-game-tcp] listening on ${host}:${port}; Center peer authenticated.`)
  })
  game.server.on('error', error => {
    console.error('[legacy-game-tcp] server error', error)
    centerPeer.close()
  })
  nitroApp.hooks.hook('close', async () => {
    game.server.close()
    centerPeer.close()
  })
})
