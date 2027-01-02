import assert from 'node:assert/strict'
import { findFirstEmptyInventorySlot, moveInventoryItem } from '../server/game/inventoryEngine.ts'

const item = (id, place, count = 1, extra = {}) => ({
  id, templateId: 100, count, maxCount: 99, bagType: 0, place, stackable: true, stackKey: 'normal', ...extra,
})
const run = (items, fromSlot, toSlot, count = 0) => moveInventoryItem(items, {
  capacity: 127, bagType: 0, fromSlot, toSlot, count, createItemId: () => 900,
})

let result = run([item(1, 0)], 0, 31)
assert.equal(result.moved, true)
assert.deepEqual(result.items.map(x => [x.id, x.place]), [[1, 31]])
assert.deepEqual(result.changedPlaces, [0, 31])

result = run([item(1, 0, 10)], 0, 31, 3)
assert.equal(result.moved, true)
assert.deepEqual(result.items.map(x => [x.id, x.place, x.count]).sort((a,b) => a[1]-b[1]), [[1, 0, 7], [900, 31, 3]])

result = run([item(1, 0, 10), item(2, 31, 95)], 0, 31, 0)
assert.equal(result.moved, true)
assert.deepEqual(result.items.map(x => [x.id, x.place, x.count]).sort((a,b) => a[1]-b[1]), [[1, 0, 6], [2, 31, 99]])

result = run([item(1, 0, 10), item(2, 31, 5)], 0, 31, 4)
assert.equal(result.moved, true)
assert.deepEqual(result.items.map(x => [x.id, x.place, x.count]).sort((a,b) => a[1]-b[1]), [[1, 0, 6], [2, 31, 9]])

result = run([item(1, 0), item(2, 31, 1, { templateId: 101 })], 0, 31)
assert.deepEqual(result.items.map(x => [x.id, x.place]).sort((a,b) => a[1]-b[1]), [[2, 0], [1, 31]])

assert.equal(run([item(1, 0)], -1, 31).moved, false)
assert.equal(run([item(1, 0)], 0, 127).moved, false)
assert.equal(run([item(1, 0)], 0, 31, -1).moved, false)
assert.equal(findFirstEmptyInventorySlot([item(1, 31), item(2, 32)], 0, 127, 31), 33)
assert.equal(findFirstEmptyInventorySlot([item(1, 31)], 0, 32, 32), -1)

console.log('PASS: inventory move, split, stack-capacity, partial stack, exchange and slot search')
