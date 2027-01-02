import type { KeyObject } from 'node:crypto'
import { createLegacyLoginPacketHandler, type AuthenticatedLegacyGamePlayer } from './legacyLogin.ts'
import type { GamePacket } from './gsPacket.ts'
import { createGameTcpServer, type GameTcpSession } from '../runtime/gameTcpServer.ts'
import { RoadLoginSessionRegistry } from '../services/roadLoginSessionRegistry.ts'
import type { CenterGamePeerClient } from '../services/centerGamePeerClient.ts'
import {
  createLegacyLoginBootstrapPackets,
  createLegacyLoginSuccessPacket,
  createLegacyPublicPlayerPacket,
} from './legacyLoginPackets.ts'

export type LegacyGamePacketHandler = (
  session: GameTcpSession,
  packet: GamePacket,
  player: AuthenticatedLegacyGamePlayer,
) => void | Promise<void>

export interface LegacyGameTcpServerOptions {
  host: string
  port: number
  serverId?: number
  privateKey: KeyObject
  sessions?: RoadLoginSessionRegistry
  centerPeer?: CenterGamePeerClient
  authenticate?: (account: string, password: string) => Promise<AuthenticatedLegacyGamePlayer | null>
  onAuthenticated: (context: {
    session: GameTcpSession
    player: AuthenticatedLegacyGamePlayer
    version: number
    clientType: number
  }) => void | Promise<void>
  /** Only handlers verified against the matching Flash opcode and C# handler belong here. */
  handlers?: ReadonlyMap<number, LegacyGamePacketHandler>
  onClientError?: (error: Error, socket: import('node:net').Socket) => void
}

/**
 * Production composition root for the Flash Game.Server TCP protocol.
 * LOGIN (1) is always handled by the source-derived RSA login handler.
 * Other opcodes are accepted only after login and only when a verified
 * TypeScript port has been registered for that exact opcode.
 */
export function createLegacyGameTcpServer(options: LegacyGameTcpServerOptions) {
  const authenticatedSessions = new WeakSet<GameTcpSession>()
  const playersBySession = new WeakMap<GameTcpSession, AuthenticatedLegacyGamePlayer>()
  const loginHandler = createLegacyLoginPacketHandler({
    privateKey: options.privateKey,
    sessions: options.sessions,
    centerPeer: options.centerPeer,
    authenticate: options.authenticate,
    onAuthenticated: async context => {
      await options.onAuthenticated(context)
      playersBySession.set(context.session, context.player)
      context.session.send(createLegacyLoginSuccessPacket(context.player, options.serverId ?? 1))
      context.session.send(createLegacyPublicPlayerPacket(context.player))
      for (const packet of createLegacyLoginBootstrapPackets(context.player)) {
        context.session.send(packet)
      }
      authenticatedSessions.add(context.session)
    },
  })

  const handlers = new Map(options.handlers ?? [])
  if (handlers.has(1)) throw new TypeError('LOGIN opcode 1 is reserved for the legacy login handler.')

  const server = createGameTcpServer({
    host: options.host,
    port: options.port,
    encrypted: true,
    onClientError: options.onClientError,
    onPacket: async (session, packet) => {
      if (packet.code === 1) {
        if (authenticatedSessions.has(session)) {
          session.socket.destroy()
          return
        }
        await loginHandler(session, packet)
        return
      }

      if (!authenticatedSessions.has(session)) {
        session.socket.destroy()
        return
      }

      const handler = handlers.get(packet.code)
      const player = playersBySession.get(session)
      if (!handler || !player) {
        // A missing TypeScript port must not be mistaken for a successful
        // no-op implementation of an existing C# request.
        session.socket.destroy()
        return
      }
      await handler(session, packet, player)
    },
  })

  return { server, handlers }
}
