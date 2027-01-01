export interface CenterMacroDropDefinition {
  id: number
  time: number
  count: number
}

interface CenterMacroDropState {
  id: number
  time: number
  count: number
  maxCount: number
}

export class CenterMacroDropRegistry {
  private readonly drops = new Map<number, CenterMacroDropState>()
  private counter = 0

  constructor(definitions: readonly CenterMacroDropDefinition[]) {
    for (const definition of definitions) {
      if (
        !Number.isSafeInteger(definition.id)
        || definition.id < 1
        || definition.id > 2_147_483_647
        || !Number.isSafeInteger(definition.time)
        || definition.time < 0
        || definition.time > 2_147_483_647
        || !Number.isSafeInteger(definition.count)
        || definition.count < 0
        || definition.count > 2_147_483_647
        || this.drops.has(definition.id)
      ) {
        throw new TypeError('Center MacroDrop definitions must have unique positive Int32 IDs and non-negative Int32 time/count values.')
      }
      this.drops.set(definition.id, {
        id: definition.id,
        time: definition.time,
        count: definition.count,
        maxCount: definition.count,
      })
    }
  }

  consume(notices: ReadonlyMap<number, number>): void {
    const entries = [...notices]
    for (const [, amount] of entries) {
      if (!Number.isSafeInteger(amount) || amount < 0 || amount > 2_147_483_647) {
        throw new RangeError('Center MacroDrop consumption amounts must be non-negative Int32 values.')
      }
    }
    for (const [id, amount] of entries) {
      const drop = this.drops.get(id)
      if (drop && drop.count > 0) drop.count -= amount
    }
  }

  advanceFiveMinutes(): void {
    this.counter += 1
    if (this.counter % 12 !== 0) return
    for (const drop of this.drops.values()) {
      if (this.counter > drop.time && drop.time > 0 && this.counter % drop.time === 0) {
        drop.count = drop.maxCount
      }
    }
  }

  snapshot(): CenterMacroDropDefinition[] {
    return [...this.drops.values()].map(({ id, time, count }) => ({ id, time, count }))
  }

  getCount(id: number): number | undefined {
    return this.drops.get(id)?.count
  }

  getMaxCount(id: number): number | undefined {
    return this.drops.get(id)?.maxCount
  }
}
