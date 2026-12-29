export interface RoadPlayerSession {
  isConnected: boolean
  player?: {
    account: string
    [key: string]: unknown
  } | null
}

/**
 * Source-derived port of Game.Server.Managers.LoginMgr's player-to-client map.
 * Network kick/Disconnect side effects remain the caller's responsibility.
 */
export class RoadLoginSessionRegistry {
  private readonly players = new Map<number, RoadPlayerSession>()

  add(playerId: number, client: RoadPlayerSession): RoadPlayerSession | null {
    this.assertPlayerId(playerId)
    const previous = this.players.get(playerId) ?? null
    this.players.set(playerId, client)
    return previous
  }

  clearLoginPlayer(playerId: number): RoadPlayerSession | null {
    this.assertPlayerId(playerId)
    const client = this.players.get(playerId) ?? null
    this.players.delete(playerId)
    return client
  }

  clearLoginPlayerIfSame(playerId: number, client: RoadPlayerSession): boolean {
    this.assertPlayerId(playerId)
    if (this.players.get(playerId) !== client) return false
    this.players.delete(playerId)
    return true
  }

  containsPlayer(playerId: number): boolean {
    this.assertPlayerId(playerId)
    return this.players.has(playerId) && this.players.get(playerId)!.isConnected
  }

  containsAccount(account: string): boolean {
    for (const client of this.players.values()) {
      if (client && client.player && client.player.account === account) return true
    }
    return false
  }

  loginClient(playerId: number): RoadPlayerSession['player'] {
    this.assertPlayerId(playerId)
    const client = this.players.get(playerId) ?? null
    this.players.delete(playerId)
    return client?.player ?? null
  }

  remove(playerId: number): boolean {
    this.assertPlayerId(playerId)
    return this.players.delete(playerId)
  }

  private assertPlayerId(playerId: number): void {
    if (!Number.isSafeInteger(playerId) || playerId <= 0) {
      throw new RangeError('Road player IDs must be positive safe integers.')
    }
  }
}
