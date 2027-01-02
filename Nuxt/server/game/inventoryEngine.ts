export interface InventoryStackItem {
  id: number
  templateId: number
  count: number
  maxCount: number
  bagType: number
  place: number
  /** False when binding, expiry, or other legacy item rules prohibit stacking. */
  stackable?: boolean
  stackKey?: string | number
}

export interface InventoryMoveResult {
  items: InventoryStackItem[]
  changedPlaces: number[]
  moved: boolean
  splitItemId?: number
}

/**
 * TypeScript port of Game.Server.GameUtils.AbstractInventory.MoveItem,
 * StackItems and ExchangeItems for the base inventory implementation.
 *
 * CombineItems is intentionally not emulated here: AbstractInventory's base
 * implementation always returns false; specialized inventory subclasses must
 * supply their own combine rule before using this engine.
 */
export function moveInventoryItem(
  sourceItems: readonly InventoryStackItem[],
  options: {
    capacity: number
    bagType: number
    fromSlot: number
    toSlot: number
    count: number
    createItemId: () => number
  },
): InventoryMoveResult {
  const { capacity, bagType, fromSlot, toSlot, count, createItemId } = options
  const unchanged = (): InventoryMoveResult => ({
    items: sourceItems.map(item => ({ ...item })),
    changedPlaces: [],
    moved: false,
  })

  if (
    !Number.isInteger(capacity) || capacity < 0 ||
    !Number.isInteger(fromSlot) || !Number.isInteger(toSlot) ||
    fromSlot < 0 || toSlot < 0 || fromSlot >= capacity || toSlot >= capacity ||
    !Number.isInteger(count) || count < 0
  ) return unchanged()

  if (fromSlot === toSlot) return unchanged()

  const items = sourceItems.map(item => ({ ...item }))
  const sourceIndex = items.findIndex(item => item.bagType === bagType && item.place === fromSlot)
  if (sourceIndex < 0) return unchanged()

  const source = items[sourceIndex]!
  const targetIndex = items.findIndex(item => item.bagType === bagType && item.place === toSlot)
  const target = targetIndex < 0 ? undefined : items[targetIndex]!
  const requested = count === 0 ? source.count : count
  if (requested <= 0 || requested > source.count) return unchanged()

  const canStack = Boolean(
    target &&
    source.templateId === target.templateId &&
    source.stackable !== false &&
    target.stackable !== false &&
    source.stackKey === target.stackKey &&
    source.maxCount === target.maxCount,
  )

  if (canStack && target) {
    const transferable = Math.min(requested, target.maxCount - target.count)
    if (transferable <= 0) return unchanged()
    target.count += transferable
    source.count -= transferable
    if (source.count === 0) items.splice(sourceIndex, 1)
    return { items, changedPlaces: [fromSlot, toSlot], moved: true }
  }

  if (!target && source.count > requested) {
    const split: InventoryStackItem = {
      ...source,
      id: createItemId(),
      count: requested,
      place: toSlot,
    }
    source.count -= requested
    items.push(split)
    return {
      items,
      changedPlaces: [fromSlot, toSlot],
      moved: true,
      splitItemId: split.id,
    }
  }

  // Legacy ExchangeItems swaps the two slots, including an empty destination.
  source.place = toSlot
  if (target) target.place = fromSlot
  return { items, changedPlaces: [fromSlot, toSlot], moved: true }
}

/** Find the first free slot at or above minSlot, matching AbstractInventory. */
export function findFirstEmptyInventorySlot(
  items: readonly Pick<InventoryStackItem, 'place' | 'bagType'>[],
  bagType: number,
  capacity: number,
  minSlot: number,
): number {
  if (!Number.isInteger(capacity) || !Number.isInteger(minSlot) || minSlot >= capacity) return -1
  const occupied = new Set(items.filter(item => item.bagType === bagType).map(item => item.place))
  for (let slot = Math.max(0, minSlot); slot < capacity; slot++) {
    if (!occupied.has(slot)) return slot
  }
  return -1
}
