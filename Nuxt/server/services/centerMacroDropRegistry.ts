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
        || !Number.isSafeInteger(definition.time)
        || definition.time < 0
        || !Number.isSafeInteger(definition.count)
        || definition.count < 0
        || this.drops.has(definition.id)
      ) {
        throw new TypeError('Center MacroDrop definitions must have unique IDs and non-negative integer time/count values.')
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
    for (const [id, amount] of notices) {
      const drop = this.drops.get(id)
      if (drop && drop.count > 0 && Number.isSafeInteger(amount)) drop.count -= amount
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
