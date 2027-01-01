export interface CenterServerDefinition {
  id: number
  name: string
  ip: string
  port: number
  lowestLevel: number
  mustLevel: number
  total: number
}

export interface CenterServerSnapshot extends CenterServerDefinition {
  online: number
  state: number
}

export function getCenterServerState(online: number, total: number): number {
  if (!Number.isSafeInteger(online) || online < 0 || online > 2_147_483_647) {
    throw new RangeError('online must be a non-negative signed Int32.')
  }
  if (!Number.isSafeInteger(total) || total < 0 || total > 2_147_483_647) {
    throw new RangeError('total must be a non-negative signed Int32.')
  }

  // Match Center.Server.ServerMgr.GetState exactly:
  // full => 5; strictly above half capacity => 4; otherwise => 2.
  if (online >= total) return 5
  if (online > total * 0.5) return 4
  return 2
}

function cloneServer(server: CenterServerSnapshot): CenterServerSnapshot {
  return { ...server }
}

/**
 * In-memory Center peer registry matching the source lifecycle:
 * startup/peer disconnect => state 1; successful peer login => state 2;
 * ping updates online count and load state.
 */
export class CenterServerRegistry {
  private readonly servers = new Map<number, CenterServerSnapshot>()

  constructor(definitions: readonly CenterServerDefinition[]) {
    for (const definition of definitions) {
      if (!Number.isSafeInteger(definition.id) || definition.id <= 0 || definition.id > 2_147_483_647) {
        throw new TypeError('Center server IDs must be positive signed Int32 values.')
      }
      if (this.servers.has(definition.id)) {
        throw new TypeError(`Duplicate Center server ID ${definition.id}.`)
      }
      if (typeof definition.name !== 'string' || !definition.name.trim()) {
        throw new TypeError('Center server names must not be empty.')
      }
      if (typeof definition.ip !== 'string' || !definition.ip.trim()) {
        throw new TypeError('Center server IP addresses must not be empty.')
      }
      if (!Number.isSafeInteger(definition.port) || definition.port < 1 || definition.port > 65535) {
        throw new RangeError('Center server ports must be between 1 and 65535.')
      }
      if (
        !Number.isSafeInteger(definition.lowestLevel) || definition.lowestLevel < 0 || definition.lowestLevel > 2_147_483_647
        || !Number.isSafeInteger(definition.mustLevel) || definition.mustLevel < 0 || definition.mustLevel > 2_147_483_647
        || !Number.isSafeInteger(definition.total) || definition.total < 0 || definition.total > 2_147_483_647
      ) {
        throw new RangeError('Center server level and capacity values must be non-negative signed Int32 values.')
      }

      this.servers.set(definition.id, {
        ...definition,
        online: 0,
        state: 1,
      })
    }
  }

  registerPeer(serverId: number): CenterServerSnapshot {
    const server = this.requireServer(serverId)
    if (server.state !== 1) {
      throw new Error(`Center server ${serverId} is not available for peer registration.`)
    }
    server.online = 0
    server.state = 2
    return cloneServer(server)
  }

  updateOnlineCount(serverId: number, online: number): CenterServerSnapshot {
    const server = this.requireServer(serverId)
    if (server.state === 1) {
      throw new Error(`Center server ${serverId} has no registered peer.`)
    }
    const state = getCenterServerState(online, server.total)
    server.online = online
    server.state = state
    return cloneServer(server)
  }

  disconnectPeer(serverId: number): CenterServerSnapshot {
    const server = this.requireServer(serverId)
    server.online = 0
    server.state = 1
    return cloneServer(server)
  }

  get(serverId: number): CenterServerSnapshot | null {
    const server = this.servers.get(serverId)
    return server ? cloneServer(server) : null
  }

  getAll(): CenterServerSnapshot[] {
    return [...this.servers.values()].map(cloneServer)
  }

  getVisible(): CenterServerSnapshot[] {
    return this.getAll().filter(server => server.state !== -1)
  }

  private requireServer(serverId: number): CenterServerSnapshot {
    const server = this.servers.get(serverId)
    if (!server) throw new Error(`Unknown Center server ID ${serverId}.`)
    return server
  }
}
