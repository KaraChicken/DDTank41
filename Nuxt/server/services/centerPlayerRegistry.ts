export const CENTER_PLAYER_NOT_LOGIN = 0
export const CENTER_PLAYER_LOGGING_IN = 1
export const CENTER_PLAYER_PLAYING = 2

export interface CenterPlayerRecord {
  id: number
  name: string
  password: string
  isFirst: boolean
  nickname: string
  state: number
  currentServerId: number | null
  lastTime: number
}

export interface CenterPlayerLoginResult {
  allowed: boolean
  kickServerId: number | null
}

function clonePlayer(player: CenterPlayerRecord): CenterPlayerRecord {
  return { ...player }
}

/** Source-derived port of Center.Server.LoginMgr's in-memory player map. */
export class CenterPlayerRegistry {
  private readonly players = new Map<number, CenterPlayerRecord>()

  createPlayer(input: Pick<CenterPlayerRecord, 'id' | 'name' | 'password' | 'isFirst'>): number | null {
    this.assertPlayerId(input.id)
    const previousById = this.players.get(input.id)
    const previousByName = previousById ?? [...this.players.values()].find(player => player.name === input.name)
    const player: CenterPlayerRecord = {
      ...input,
      nickname: '',
      state: previousById?.state ?? CENTER_PLAYER_NOT_LOGIN,
      currentServerId: previousById?.currentServerId ?? null,
      lastTime: Date.now(),
    }

    if (previousByName && previousByName.id !== input.id) {
      this.players.delete(previousByName.id)
    }
    this.players.set(input.id, player)
    return previousByName?.currentServerId ?? null
  }

  getPlayer(playerId: number): CenterPlayerRecord | null {
    this.assertPlayerId(playerId)
    const player = this.players.get(playerId)
    return player ? clonePlayer(player) : null
  }

  getPlayerByName(name: string): CenterPlayerRecord | null {
    const player = [...this.players.values()].find(candidate => candidate.name === name)
    return player ? clonePlayer(player) : null
  }

  getAllPlayers(): CenterPlayerRecord[] {
    return [...this.players.values()].map(clonePlayer)
  }

  validateLoginAndGetId(name: string, password: string): Pick<CenterPlayerRecord, 'id' | 'isFirst'> | null {
    const player = [...this.players.values()].find(candidate => candidate.name === name && candidate.password === password)
    return player ? { id: player.id, isFirst: player.isFirst } : null
  }

  getOnlineCount(): number {
    return [...this.players.values()].filter(player => player.state !== CENTER_PLAYER_NOT_LOGIN).length
  }

  getOnlineForLine(): Map<number, number> {
    const counts = new Map<number, number>()
    for (const player of this.players.values()) {
      if (player.currentServerId !== null) {
        counts.set(player.currentServerId, (counts.get(player.currentServerId) ?? 0) + 1)
      }
    }
    return counts
  }

  getServerPlayers(serverId: number): CenterPlayerRecord[] {
    return [...this.players.values()]
      .filter(player => player.currentServerId === serverId)
      .map(clonePlayer)
  }

  tryLoginPlayer(playerId: number, serverId: number): CenterPlayerLoginResult {
    this.assertPlayerId(playerId)
    const player = this.players.get(playerId)
    if (!player) return { allowed: false, kickServerId: null }

    if (player.currentServerId === null) {
      player.currentServerId = serverId
      player.state = CENTER_PLAYER_LOGGING_IN
      return { allowed: true, kickServerId: null }
    }

    return {
      allowed: false,
      kickServerId: player.state === CENTER_PLAYER_PLAYING ? player.currentServerId : null,
    }
  }

  playerLogined(playerId: number, serverId: number): void {
    const player = this.players.get(playerId)
    if (!player) return
    player.currentServerId = serverId
    player.state = CENTER_PLAYER_PLAYING
  }

  playerLoginOut(playerId: number, serverId: number): void {
    const player = this.players.get(playerId)
    if (!player || player.currentServerId !== serverId) return
    player.currentServerId = null
    player.state = CENTER_PLAYER_NOT_LOGIN
  }

  removePlayer(playerId: number): boolean {
    this.assertPlayerId(playerId)
    return this.players.delete(playerId)
  }

  removeServerPlayers(serverId: number): CenterPlayerRecord[] {
    const removed = this.getServerPlayers(serverId)
    for (const player of removed) this.players.delete(player.id)
    return removed
  }

  expireUnloggedPlayers(expirationThresholdMs: number, now = Date.now()): number {
    if (!Number.isSafeInteger(expirationThresholdMs) || expirationThresholdMs < 0) {
      throw new RangeError('Center player expiration threshold must be a non-negative safe integer.')
    }
    if (!Number.isSafeInteger(now)) throw new RangeError('Center player expiration time must be a safe integer.')
    let removed = 0
    for (const [playerId, player] of this.players) {
      if (player.state === CENTER_PLAYER_NOT_LOGIN) {
        if (player.lastTime + expirationThresholdMs < now) {
          this.players.delete(playerId)
          removed++
        }
      } else {
        player.lastTime = now
      }
    }
    return removed
  }

  private assertPlayerId(playerId: number): void {
    if (!Number.isSafeInteger(playerId) || playerId <= 0 || playerId > 2_147_483_647) {
      throw new RangeError('Center player IDs must be positive signed Int32 values.')
    }
  }
}
