import assert from 'node:assert/strict'
import { FightingRoomRegistry } from '../server/services/fightingRoomRegistry.ts'

const registry = new FightingRoomRegistry()
const room = (roomId, overrides = {}) => ({
  roomId, isPlaying: false, hasGame: false, isAutoBot: false,
  startWithNpc: false, pickUpCount: 0, ...overrides,
})
const human = room(1)
const bot = room(2, { isAutoBot: true })
const npc = room(3, { startWithNpc: true })
const playing = room(4, { isPlaying: true, hasGame: true })
const finished = room(5, { hasGame: true })
const staleBot = room(6, { isAutoBot: true, pickUpCount: -2 })

assert.equal(registry.addRoomUnsafe(human), true)
assert.equal(registry.addRoomUnsafe(human), false)
for (const item of [bot, npc, playing, finished, staleBot]) registry.addRoomUnsafe(item)
assert.equal(registry.size, 6)
assert.equal(registry.getRoomUnsafe(1), human)
assert.equal(registry.getRoomUnsafe(99), null)
assert.deepEqual(registry.getWaitMatchRoomUnsafe().map(x => x.roomId), [1, 2, 3, 6])
assert.deepEqual(registry.getWaitMatchRoomWithoutBotUnsafe().map(x => x.roomId), [1])
assert.deepEqual(registry.getWaitMatchRoomWithoutBotUnsafe(human).map(x => x.roomId), [])
assert.deepEqual(registry.clearRooms().map(x => x.roomId), [5])
assert.deepEqual(registry.clearAutoBotRooms().map(x => x.roomId), [6])
assert.equal(registry.removeRoomUnsafe(4), true)
assert.equal(registry.removeRoomUnsafe(4), false)
assert.equal(registry.size, 3)
assert.throws(() => registry.getRoomUnsafe(0), RangeError)

console.log('PASS: Fighting room registration and duplicate rejection')
console.log('PASS: wait-match and human-room filtering')
console.log('PASS: finished-room and stale bot-room cleanup')
