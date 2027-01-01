import assert from 'node:assert/strict'
import {
  FIGHTING_ROOM_INTERVALS,
  FightingRoomActionQueue,
} from '../server/services/fightingRoomActionQueue.ts'

assert.deepEqual(FIGHTING_ROOM_INTERVALS, {
  loopMs: 20,
  matchPickupMs: 5000,
  roomCleanupMs: 250,
})

const queue = new FightingRoomActionQueue()
const executed = []
const errors = []
queue.enqueue(() => {
  executed.push('first')
  queue.enqueue(() => executed.push('deferred'))
})
queue.enqueue(() => {
  executed.push('throws')
  throw new Error('action failure')
})
queue.enqueue(() => executed.push('last'))

assert.equal(queue.pendingCount, 3)
assert.equal(queue.drain((error) => {
  errors.push(error.message)
  throw new Error('diagnostic callback failure')
}), 3, 'A throwing error reporter must not abort the current action batch')
assert.deepEqual(executed, ['first', 'throws', 'last'], 'A failing action must not abort the current batch.')
assert.deepEqual(errors, ['action failure'])
assert.equal(queue.pendingCount, 1, 'Actions enqueued during drain are deferred to the next batch.')
assert.equal(queue.drain(), 1)
assert.deepEqual(executed, ['first', 'throws', 'last', 'deferred'])
assert.equal(queue.pendingCount, 0)

assert.throws(() => queue.enqueue(null), TypeError)
queue.enqueue(() => executed.push('cleared'))
queue.clear()
assert.equal(queue.pendingCount, 0)
assert.equal(queue.drain(), 0)

console.log('PASS: source-derived Fighting action queue snapshot/drain behavior')
console.log('PASS: per-action exception isolation and deferred enqueue')
console.log('PASS: legacy Fighting room scheduler interval constants')
