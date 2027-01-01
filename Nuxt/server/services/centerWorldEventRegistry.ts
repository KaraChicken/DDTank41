export interface CenterWorldBossRank {
  id: number
  name: string
  damage: number
  honor: number
}

export interface CenterWorldBossSnapshot {
  maxBlood: number
  currentBlood: number
  fightOver: boolean
  roomClose: boolean
  worldOpen: boolean
  ranks: CenterWorldBossRank[]
}

/** Source-derived port of Center.Server.WorldMgr's World Boss state. */
export class CenterWorldEventRegistry {
  readonly maxBlood = 2_147_483_647
  private currentBlood = this.maxBlood
  private fightOver = true
  private roomClose = true
  private worldOpen = false
  private readonly ranks = new Map<string, CenterWorldBossRank>()

  updateRank(damage: number, honor: number, name: string): void {
    for (const [field, value] of [['damage', damage], ['honor', honor]] as const) {
      if (!Number.isInteger(value) || value < -2_147_483_648 || value > 2_147_483_647) {
        throw new RangeError(`World Boss ${field} must be a signed 32-bit integer.`)
      }
    }
    if (typeof name !== 'string') throw new TypeError('World Boss rank names must be strings.')

    const existing = this.ranks.get(name)
    if (existing) {
      // The original Center.Server stores these totals in C# Int32 fields;
      // preserve its unchecked signed 32-bit wraparound semantics.
      existing.damage = (existing.damage + damage) | 0
      existing.honor = (existing.honor + honor) | 0
      return
    }
    this.ranks.set(name, {
      id: this.ranks.size + 1,
      name,
      damage,
      honor,
    })
  }

  reduceBlood(damage: number): void {
    if (this.currentBlood > 0) this.currentBlood -= damage
  }

  fightFinished(): void {
    this.fightOver = true
  }

  closeRoom(): void {
    this.roomClose = true
  }

  setupWorldBoss(): void {
    this.currentBlood = this.maxBlood
    this.fightOver = false
    this.roomClose = false
    this.worldOpen = true
  }

  getRank(name: string): CenterWorldBossRank | null {
    const rank = this.ranks.get(name)
    return rank ? { ...rank } : null
  }

  getTopRanks(limit = 10): CenterWorldBossRank[] {
    if (!Number.isSafeInteger(limit) || limit < 0) {
      throw new RangeError('World Boss rank limit must be a non-negative safe integer.')
    }
    return [...this.ranks.values()]
      .sort((left, right) => right.damage - left.damage)
      .slice(0, limit)
      .map(rank => ({ ...rank }))
  }

  getSnapshot(): CenterWorldBossSnapshot {
    return {
      maxBlood: this.maxBlood,
      currentBlood: this.currentBlood,
      fightOver: this.fightOver,
      roomClose: this.roomClose,
      worldOpen: this.worldOpen,
      ranks: this.getTopRanks(Number.MAX_SAFE_INTEGER),
    }
  }
}
