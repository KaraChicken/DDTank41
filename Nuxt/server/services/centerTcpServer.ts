import { createCenterPeerAuthenticator, type CenterPeerCredential } from './centerPeerAuth.ts'
import {
  CenterServerRegistry,
  type CenterServerDefinition,
  type CenterServerSnapshot,
} from './centerServerRegistry.ts'
import { createGameTcpServer, type GameTcpSession } from '../runtime/gameTcpServer.ts'
import type { GamePacket } from '../protocol/gsPacket.ts'
import type { Server, Socket } from 'node:net'

/**
 * New Node↔Node Center protocol extension.
 *
 * 243: JSON HMAC peer handshake request.
 * 244: JSON handshake acknowledgement containing the accepted server snapshot.
 * 12: legacy-shaped heartbeat payload (one signed int32 online count), accepted
 *     only after the new HMAC handshake. Legacy RSA packet 0 is deliberately
 *     not accepted by this listener.
 */
export const CENTER_PEER_HANDSHAKE_CODE = 243
export const CENTER_PEER_HANDSHAKE_ACK_CODE = 244
export const CENTER_PEER_PING_CODE = 12

export interface CenterTcpServerOptions {
  host: string
  port: number
  servers: readonly CenterServerDefinition[]
  credentials: readonly CenterPeerCredential[]
  onClientError?: (error: Error, socket: Socket) => void
}

function createPacket(code: number, payload: Buffer = Buffer.alloc(0)): GamePacket {
  return {
    code,
    clientId: 0,
    parameter1: 0,
    parameter2: 0,
    payload,
  }
}

function parseHandshake(payload: Buffer): unknown {
  if (payload.length === 0) throw new Error('Center handshake payload is empty.')
  let value: unknown
  try {
    value = JSON.parse(payload.toString('utf8'))
  } catch {
    throw new Error('Center handshake payload is not valid JSON.')
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Center handshake payload must be a JSON object.')
  }
  return value
}

function assertCredentialCatalog(
  servers: readonly CenterServerDefinition[],
  credentials: readonly CenterPeerCredential[],
): void {
  const byId = new Map(servers.map(server => [server.id, server]))
  if (credentials.length !== servers.length) {
    throw new TypeError('Every configured Center server must have exactly one peer credential.')
  }
  for (const credential of credentials) {
    const server = byId.get(credential.serverId)
    if (!server || server.name !== credential.serverName) {
      throw new TypeError(`Center peer credential ${credential.serverId} does not match the server catalog.`)
    }
  }
}

export function createCenterTcpServer(options: CenterTcpServerOptions): {
  server: Server
  registry: CenterServerRegistry
} {
  assertCredentialCatalog(options.servers, options.credentials)
  const authenticator = createCenterPeerAuthenticator(options.credentials)
  const registry = new CenterServerRegistry(options.servers)
  const authenticatedPeers = new Map<Socket, number>()

  const server = createGameTcpServer({
    host: options.host,
    port: options.port,
    onClientError: options.onClientError,
    onPacket: (session: GameTcpSession, packet: GamePacket) => {
      const socket = session.socket
      const authenticatedServerId = authenticatedPeers.get(socket)

      if (packet.code === CENTER_PEER_HANDSHAKE_CODE) {
        if (authenticatedServerId !== undefined) {
          socket.destroy()
          return
        }

        const handshake = parseHandshake(packet.payload)
        const identity = authenticator.verify(handshake as Parameters<typeof authenticator.verify>[0])
        if (!identity) {
          socket.destroy()
          return
        }

        let snapshot: CenterServerSnapshot
        try {
          snapshot = registry.registerPeer(identity.serverId)
        } catch {
          socket.destroy()
          return
        }

        authenticatedPeers.set(socket, identity.serverId)
        socket.once('close', () => {
          authenticatedPeers.delete(socket)
          registry.disconnectPeer(identity.serverId)
        })
        session.send(createPacket(
          CENTER_PEER_HANDSHAKE_ACK_CODE,
          Buffer.from(JSON.stringify(snapshot), 'utf8'),
        ))
        return
      }

      if (authenticatedServerId === undefined) {
        socket.destroy()
        return
      }

      if (packet.code === CENTER_PEER_PING_CODE) {
        if (packet.payload.length !== 4) {
          socket.destroy()
          return
        }
        try {
          registry.updateOnlineCount(authenticatedServerId, packet.payload.readInt32BE(0))
        } catch {
          socket.destroy()
        }
        return
      }

      // No legacy business packet is enabled until its handler and data
      // ownership have been migrated and verified independently.
      socket.destroy()
    },
  })

  return { server, registry }
}
