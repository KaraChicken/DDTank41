import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import {
  CenterServerRegistry,
  getCenterServerState,
} from '../server/services/centerServerRegistry.ts'
import { getNodeCenterServerList, parseCenterServerList } from '../server/services/centerServerCatalog.ts'
import { CenterWorldEventRegistry } from '../server/services/centerWorldEventRegistry.ts'
import { CenterMacroDropRegistry } from '../server/services/centerMacroDropRegistry.ts'

assert.equal(getCenterServerState(0, 100), 2)
assert.equal(getCenterServerState(50, 100), 2, 'Exactly half capacity remains state 2.')
assert.equal(getCenterServerState(51, 100), 4, 'More than half capacity becomes state 4.')
assert.equal(getCenterServerState(100, 100), 5, 'Full capacity becomes state 5.')
assert.equal(getCenterServerState(0, 0), 5, 'Preserve the source behavior for zero configured capacity.')
assert.throws(() => getCenterServerState(-1, 100), RangeError)
assert.throws(() => getCenterServerState(2_147_483_648, 100), RangeError)
assert.throws(() => getCenterServerState(1, -1), RangeError)
assert.throws(() => getCenterServerState(1, 2_147_483_648), RangeError)
assert.throws(() => new CenterServerRegistry([{ id: 2_147_483_648, name: 'Invalid', ip: '127.0.0.1', port: 9500, lowestLevel: 1, mustLevel: 10, total: 100 }]), TypeError)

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

const worldEvents = new CenterWorldEventRegistry()
worldEvents.updateRank(2_147_483_647, 2_147_483_647, 'overflow-rank')
worldEvents.updateRank(1, 1, 'overflow-rank')
assert.deepEqual(worldEvents.getRank('overflow-rank'), {
  id: 1,
  name: 'overflow-rank',
  damage: -2_147_483_648,
  honor: -2_147_483_648,
}, 'World Boss cumulative scores preserve legacy C# signed Int32 overflow')
assert.throws(() => worldEvents.updateRank(2_147_483_648, 0, 'invalid'), RangeError)
assert.throws(() => worldEvents.getTopRanks(-1), RangeError)
assert.deepEqual(worldEvents.getTopRanks(0), [])

const macroDrops = new CenterMacroDropRegistry([{ id: 1, time: 12, count: 20 }])
macroDrops.consume(new Map([[1, 3]]))
assert.equal(macroDrops.getCount(1), 17)
assert.throws(() => new CenterMacroDropRegistry([{ id: 0, time: 1, count: 1 }]), TypeError)
assert.throws(() => new CenterMacroDropRegistry([{ id: 1, time: 1, count: 2_147_483_648 }]), TypeError)
assert.throws(() => macroDrops.consume(new Map([[1, -1]])), RangeError)
assert.throws(() => macroDrops.consume(new Map([[1, 2_147_483_648]])), RangeError)
assert.throws(() => macroDrops.consume(new Map([[1, 5], [2, -1]])), RangeError)
assert.equal(macroDrops.getCount(1), 17, 'Invalid MacroDrop batches must not partially consume counts')

const validCatalogServer = {
  id: 4,
  name: 'Road-4',
  ip: '127.0.0.1',
  port: 9500,
  lowestLevel: 1,
  mustLevel: 10,
  online: 25,
  state: 2,
}
const soapXml = `<?xml version="1.0" encoding="utf-8"?>
<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/">
  <soap:Body><GetServerListResponse><GetServerListResult><ServerData>
    <Id>4</Id><Ip>127.0.0.1</Ip><LowestLevel>1</LowestLevel><MustLevel>10</MustLevel>
    <Name>Road-4</Name><Online>25</Online><Port>9500</Port><State>2</State>
  </ServerData></GetServerListResult></GetServerListResponse></soap:Body>
</soap:Envelope>`
assert.deepEqual(parseCenterServerList(soapXml), [validCatalogServer])
assert.throws(
  () => parseCenterServerList(soapXml.replace('<Online>25</Online>', '<Online>-1</Online>')),
  /invalid online player count/,
  'Reject negative online counts from the legacy WCF catalog',
)
assert.throws(
  () => parseCenterServerList(soapXml.replace('<Port>9500</Port>', '<Port>69</Port>')),
  /invalid Center port/,
  'Reject ports that would become invalid after the legacy -69 offset',
)

let catalogPayload = [validCatalogServer]
const catalogServer = createServer((_request, response) => {
  response.writeHead(200, { 'content-type': 'application/json' })
  response.end(JSON.stringify(catalogPayload))
})
await new Promise((resolve, reject) => {
  catalogServer.once('error', reject)
  catalogServer.listen(0, '127.0.0.1', resolve)
})
try {
  const address = catalogServer.address()
  assert.ok(address && typeof address !== 'string')
  assert.deepEqual(await getNodeCenterServerList(`http://127.0.0.1:${address.port}/servers`), [validCatalogServer])
  catalogPayload = [{ ...validCatalogServer, online: -1 }]
  await assert.rejects(
    () => getNodeCenterServerList(`http://127.0.0.1:${address.port}/servers`),
    /invalid online player count/,
    'Reject invalid Node Center catalog data',
  )
  catalogPayload = [validCatalogServer, validCatalogServer]
  await assert.rejects(
    () => getNodeCenterServerList(`http://127.0.0.1:${address.port}/servers`),
    /duplicate server ID/,
    'Reject duplicate Center server IDs',
  )
} finally {
  await new Promise((resolve, reject) => catalogServer.close(error => error ? reject(error) : resolve()))
}

console.log('PASS: source-derived Center load-state thresholds')
console.log('PASS: Center peer register/ping/disconnect lifecycle')
console.log('PASS: Center registry snapshots and unknown-server handling')
console.log('PASS: WCF and Node Center catalog field validation')
console.log('PASS: World Boss signed Int32 score arithmetic and rank limits')
console.log('PASS: MacroDrop Int32 configuration and consumption validation')
