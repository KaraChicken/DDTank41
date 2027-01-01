import assert from 'node:assert/strict'
import {
  CENTER_PLAYER_LOGGING_IN,
  CENTER_PLAYER_NOT_LOGIN,
  CENTER_PLAYER_PLAYING,
  CenterPlayerRegistry,
} from '../server/services/centerPlayerRegistry.ts'

const registry = new CenterPlayerRegistry()
const input = { id: 101, name: 'alpha', password: 'secret', isFirst: true }

assert.equal(registry.createPlayer(input), null)
assert.deepEqual(registry.validateLoginAndGetId('alpha', 'secret'), { id: 101, isFirst: true })
assert.equal(registry.getPlayer(101)?.state, CENTER_PLAYER_NOT_LOGIN)
assert.equal(registry.tryLoginPlayer(101, 7).allowed, true)
assert.equal(registry.getPlayer(101)?.state, CENTER_PLAYER_LOGGING_IN)
assert.deepEqual(registry.tryLoginPlayer(101, 8), { allowed: false, kickServerId: null })

registry.playerLogined(101, 7)
assert.equal(registry.getPlayer(101)?.state, CENTER_PLAYER_PLAYING)
assert.deepEqual(registry.tryLoginPlayer(101, 8), { allowed: false, kickServerId: 7 })
registry.playerLoginOut(101, 8)
assert.equal(registry.getPlayer(101)?.currentServerId, 7, 'A stale server logout must not clear a newer session.')
registry.playerLoginOut(101, 7)
assert.equal(registry.getPlayer(101)?.state, CENTER_PLAYER_NOT_LOGIN)

const snapshot = registry.getPlayer(101)
snapshot.name = 'mutated'
assert.equal(registry.getPlayer(101)?.name, 'alpha', 'Returned player records must not mutate registry state.')

const oldLogin = registry.tryLoginPlayer(101, 9)
assert.equal(oldLogin.allowed, true)
registry.playerLogined(101, 9)
assert.equal(registry.createPlayer({ ...input, id: 102 }), 9, 'A duplicate account name returns the old active server ID.')
assert.equal(registry.getPlayer(101), null, 'A duplicate account name replaces the old player ID.')
assert.equal(registry.getPlayer(102)?.currentServerId, null)

assert.equal(registry.tryLoginPlayer(102, 3).allowed, true)
registry.playerLogined(102, 3)
const active = registry.getPlayer(102)
const now = active.lastTime + 10_000
assert.equal(registry.expireUnloggedPlayers(1_000, now), 0)
assert.equal(registry.getPlayer(102)?.lastTime, now, 'Active players refresh their expiry timestamp.')
registry.playerLoginOut(102, 3)
assert.equal(registry.expireUnloggedPlayers(1_000, now + 1_001), 1)
assert.equal(registry.getPlayer(102), null)

registry.createPlayer({ id: 201, name: 'road-a', password: 'pw', isFirst: false })
registry.createPlayer({ id: 202, name: 'road-b', password: 'pw', isFirst: false })
registry.tryLoginPlayer(202, 4)
registry.playerLogined(202, 4)
assert.deepEqual(registry.removeServerPlayers(4).map(player => player.id), [202])
assert.equal(registry.getPlayer(202), null)
assert.equal(registry.getPlayer(201)?.state, CENTER_PLAYER_NOT_LOGIN)

assert.throws(() => registry.createPlayer({ ...input, id: 0 }), RangeError)
assert.throws(() => registry.createPlayer({ ...input, id: 2_147_483_648 }), RangeError)
assert.throws(() => registry.expireUnloggedPlayers(-1), RangeError)

console.log('PASS: Center player login state transitions and duplicate-login kick routing')
console.log('PASS: Center player snapshots, stale logout protection and expiry lifecycle')
console.log('PASS: Center player server disconnect cleanup and input validation')
