import assert from 'node:assert/strict'
import { RoadLoginSessionRegistry } from '../server/services/roadLoginSessionRegistry.ts'

const registry = new RoadLoginSessionRegistry()
const first = { isConnected: true, player: { account: 'legacy-user', id: 71 } }
const replacement = { isConnected: true, player: { account: 'legacy-user', id: 71 } }

assert.equal(registry.containsPlayer(71), false)
assert.equal(registry.add(71, first), null)
assert.equal(registry.containsPlayer(71), true)
assert.equal(registry.containsAccount('legacy-user'), true)

assert.equal(registry.add(71, replacement), first, 'A duplicate player ID replaces the previous client.')
assert.equal(registry.clearLoginPlayerIfSame(71, first), false, 'An old socket must not remove its replacement.')
assert.equal(registry.containsPlayer(71), true)

const loggedInPlayer = registry.loginClient(71)
assert.deepEqual(loggedInPlayer, replacement.player)
assert.equal(registry.containsPlayer(71), false, 'LoginClient transfers the player and removes the pending client entry.')

const disconnected = { isConnected: false, player: { account: 'stale-user', id: 72 } }
registry.add(72, disconnected)
assert.equal(registry.containsPlayer(72), false)
assert.equal(registry.containsAccount('stale-user'), true, 'Preserve source ContainsUser(account) behavior, which does not check socket connectivity.')

assert.equal(registry.clearLoginPlayerIfSame(72, disconnected), true)
assert.equal(registry.containsAccount('stale-user'), false)

const removable = { isConnected: true, player: { account: 'remove-user', id: 73 } }
registry.add(73, removable)
assert.equal(registry.remove(73), true)
assert.equal(registry.remove(73), false)
assert.equal(registry.clearLoginPlayer(73), null)

assert.throws(() => registry.add(0, first), RangeError)
assert.throws(() => registry.containsPlayer(-1), RangeError)

console.log('PASS: Road LoginMgr player-ID and account lookup semantics')
console.log('PASS: duplicate login replacement and stale-socket cleanup protection')
console.log('PASS: LoginClient transfer, disconnect and remove lifecycle')
