import assert from 'node:assert/strict'
import {
  CenterServerRegistry,
  getCenterServerState,
} from '../server/services/centerServerRegistry.ts'

assert.equal(getCenterServerState(0, 100), 2)
assert.equal(getCenterServerState(50, 100), 2, 'Exactly half capacity remains state 2.')
assert.equal(getCenterServerState(51, 100), 4, 'More than half capacity becomes state 4.')
assert.equal(getCenterServerState(100, 100), 5, 'Full capacity becomes state 5.')
assert.equal(getCenterServerState(0, 0), 5, 'Preserve the source behavior for zero configured capacity.')
assert.throws(() => getCenterServerState(-1, 100), RangeError)
assert.throws(() => getCenterServerState(1, -1), RangeError)

const registry = new CenterServerRegistry([{
  id: 4,
  name: 'Road-4',
  ip: '127.0.0.1',
  port: 9500,
  lowestLevel: 1,
  mustLevel: 10,
  total: 100,
}])
assert.equal(registry.get(4)?.state, 1, 'Startup servers are available for peer registration.')
assert.equal(registry.get(4)?.online, 0)

assert.throws(() => registry.updateOnlineCount(4, 1), /no registered peer/)
assert.deepEqual(registry.registerPeer(4), {
  id: 4,
  name: 'Road-4',
  ip: '127.0.0.1',
  port: 9500,
  lowestLevel: 1,
  mustLevel: 10,
  total: 100,
  online: 0,
  state: 2,
})
assert.throws(() => registry.registerPeer(4), /not available/)

assert.equal(registry.updateOnlineCount(4, 50).state, 2)
assert.equal(registry.updateOnlineCount(4, 51).state, 4)
assert.equal(registry.updateOnlineCount(4, 100).state, 5)
assert.throws(() => registry.updateOnlineCount(4, -1), RangeError)
assert.equal(registry.get(4).online, 100, 'Invalid ping data must not partially mutate registry state.')
assert.equal(registry.get(4).state, 5)

const snapshot = registry.get(4)
snapshot.name = 'mutated-copy'
assert.equal(registry.get(4).name, 'Road-4', 'Snapshots must not expose mutable registry state.')

assert.equal(registry.disconnectPeer(4).state, 1)
assert.equal(registry.get(4).online, 0)
assert.equal(registry.registerPeer(4).state, 2, 'A disconnected server may reconnect.')
assert.equal(registry.get(99), null)
assert.throws(() => registry.registerPeer(99), /Unknown Center server ID/)

console.log('PASS: source-derived Center load-state thresholds')
console.log('PASS: Center peer register/ping/disconnect lifecycle')
console.log('PASS: Center registry snapshots and unknown-server handling')
