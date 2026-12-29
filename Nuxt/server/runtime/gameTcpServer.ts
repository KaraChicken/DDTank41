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
        const normalized = error instanceof Error ? error : new Error(String(error))
        options.onClientError?.(normalized, socket)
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
          const normalized = error instanceof Error ? error : new Error(String(error))
          options.onClientError?.(normalized, socket)
          socket.destroy()
        })
    })

    socket.on('error', (error) => options.onClientError?.(error, socket))
  })

  server.listen(options.port, options.host)
  return server
}
