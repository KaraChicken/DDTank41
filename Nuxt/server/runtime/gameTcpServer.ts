import { createServer, type Server, type Socket } from 'node:net'
import {
  GamePacketStreamCodec,
  type GamePacket,
} from '../protocol/gsPacket.ts'

export interface GameTcpSession {
  socket: Socket
  send: (packet: GamePacket) => boolean
  setKey: (key: Buffer | Uint8Array) => void
}

export interface GameTcpServerOptions {
  host: string
  port: number
  encrypted?: boolean
  onPacket: (session: GameTcpSession, packet: GamePacket) => void | Promise<void>
  onClientError?: (error: Error, socket: Socket) => void
}

function reportClientError(error: unknown, socket: Socket, handler?: (error: Error, socket: Socket) => void): void {
  const normalized = error instanceof Error ? error : new Error(String(error))
  try {
    handler?.(normalized, socket)
  } catch {
    // Diagnostics must not turn a client error into an uncaught server exception.
  }
}

/**
 * Shared TCP lifecycle for the legacy DDTank packet protocol. Service-specific
 * authentication, packet dispatch, and game state remain supplied by onPacket.
 */
export function createGameTcpServer(options: GameTcpServerOptions): Server {
  const server = createServer((socket) => {
    let dispatch = Promise.resolve()
    const codec = new GamePacketStreamCodec(options.encrypted ?? false)
    const session: GameTcpSession = {
      socket,
      send: packet => socket.write(codec.encode(packet)),
      setKey: key => codec.setKey(key),
    }

    socket.setNoDelay(true)
    socket.on('data', (chunk: Buffer) => {
      try {
        codec.push(chunk)
      } catch (error) {
        reportClientError(error, socket, options.onClientError)
        socket.destroy()
        return
      }

      socket.pause()
      dispatch = dispatch
        .then(async () => {
          let packet: GamePacket | undefined
          while ((packet = codec.readPacket()) !== undefined) {
            if (socket.destroyed) return
            await options.onPacket(session, packet)
          }
        })
        .then(() => {
          if (!socket.destroyed) socket.resume()
        })
        .catch((error: unknown) => {
          reportClientError(error, socket, options.onClientError)
          socket.destroy()
        })
    })

    socket.on('error', error => reportClientError(error, socket, options.onClientError))
  })

  server.listen(options.port, options.host)
  return server
}
