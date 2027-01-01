import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { inflateSync } from 'node:zlib'
import {
  GamePacketProtocolError,
  GamePacketStreamCodec,
  encodeGamePacket,
  type GamePacket,
} from '../server/protocol/gsPacket.ts'
import {
  calculateBombForces,
  computeEulerStep,
  computeDeltaX,
  computeVelocityX,
  computeVelocityY,
  findShootSolution,
  getBombMoveProbePoints,
  interpolatePointByX,
  pointFromEuler,
} from '../server/domain/gamePhysics.ts'
import {
  canMoveOnMap,
  createPackedTile,
  findMapSurfaceDown,
  findTileNotEmptyPoint,
  isMapPointEmpty,
  isOutMap,
  isTileEmpty,
  isTileRectangleEmptyQuick,
  isTileYLineEmpty,
  normalizePoint,
  pointDistance,
} from '../server/domain/gameTerrain.ts'
import {
  GamePhysicsObject,
  GamePhysicalObject,
  createLayerObject,
  createLayerTopObject,
  findPhysicalObjects,
  rectanglesIntersect,
} from '../server/domain/gameObjects.ts'
import {
  createLegacyServerListFailureXml,
  createLegacyServerListXml,
  getLiveCenterServerList,
  parseCenterServerList,
} from '../server/services/centerServerCatalog.ts'
import { createLoginSelectListXml } from '../server/utils/legacyLoginList.ts'
import {
  createCheckRegistrationPayload,
  createShortcutResponse,
} from '../server/utils/legacyRequestResponses.ts'

const packet: GamePacket = {
  code: 7,
  clientId: 0x102,
  parameter1: 0,
  parameter2: 0,
  payload: Buffer.from([1, 2]),
}
const expectedFrame = Buffer.from([
  0x71, 0xab, 0x00, 0x16, 0x00, 0x7a, 0x00, 0x07,
  0x00, 0x00, 0x01, 0x02, 0, 0, 0, 0, 0, 0, 0, 0, 1, 2,
])
assert.deepEqual(encodeGamePacket(packet), expectedFrame, 'Match GSPacketIn.WriteHeader bytes for a new packet.')

const frameCodec = new GamePacketStreamCodec()
for (let split = 1; split < expectedFrame.length; split++) {
  const fragmented = new GamePacketStreamCodec()
  fragmented.push(expectedFrame.subarray(0, split))
  assert.equal(fragmented.readPacket(), undefined, `Do not emit a partial unencrypted frame at byte ${split}.`)
  fragmented.push(expectedFrame.subarray(split))
  assert.deepEqual(fragmented.readPacket(), packet, `Reassemble an unencrypted frame split at byte ${split}.`)
  assert.equal(fragmented.readPacket(), undefined)
}
frameCodec.push(Buffer.concat([expectedFrame, expectedFrame]))
assert.deepEqual(frameCodec.readPacket(), packet, 'Decode the first frame from a coalesced TCP chunk.')
assert.deepEqual(frameCodec.readPacket(), packet, 'Decode the second frame from a coalesced TCP chunk.')
assert.equal(frameCodec.readPacket(), undefined)
assert.throws(
  () => new GamePacketStreamCodec().decode(Buffer.from([0, 1, 0, 20, ...new Array(16).fill(0)])),
  GamePacketProtocolError,
  'Reject an invalid packet magic value.',
)
assert.throws(
  () => new GamePacketStreamCodec().decode(Buffer.from([0x71, 0xab, 0, 19, ...new Array(16).fill(0)])),
  GamePacketProtocolError,
  'Reject packet lengths smaller than the 20-byte header.',
)

const encryptedFixtureSender = new GamePacketStreamCodec(true)
const encryptedFixture = encryptedFixtureSender.encode(packet)
for (let split = 1; split < encryptedFixture.length; split++) {
  const fragmented = new GamePacketStreamCodec(true)
  fragmented.push(encryptedFixture.subarray(0, split))
  assert.equal(fragmented.readPacket(), undefined, `Do not emit a partial encrypted frame at byte ${split}.`)
  fragmented.push(encryptedFixture.subarray(split))
  assert.deepEqual(fragmented.readPacket(), packet, `Reassemble an encrypted frame split at byte ${split}.`)
  assert.equal(fragmented.readPacket(), undefined)
}

let eulerState = { x: 0, velocity: 100, acceleration: 0 }
for (let step = 0; step < 3; step++) eulerState = computeEulerStep(eulerState, 10, 0.25, 0, 0.1)
assert.deepEqual(eulerState, {
  x: 29.850252151489258,
  velocity: 99.25187683105469,
  acceleration: -2.487515687942505,
}, 'Match the single-precision EulerVector update order over three steps.')
assert.deepEqual(pointFromEuler(-12.9, 8.99), { x: -12, y: 8 }, 'Match C# float-to-int truncation for physics points.')
assert.equal(computeDeltaX(100, 40, 10, 6, 0.2), 19.006, 'Match Living.ComputDX double arithmetic.')
assert.equal(computeVelocityX(250, 40, 10, 6, 0.2), 1293.7349813724777, 'Match Living.ComputeVx source equation.')
assert.equal(computeVelocityY(180, 40, 10, 6, 0.2), 958.4849865878841, 'Match Living.ComputeVy source equation.')
assert.deepEqual(findShootSolution({
  deltaX: 250,
  deltaY: -50,
  mass: 6,
  airResistance: 0.2,
  gravityForce: 40,
  windForce: 10,
  direction: 1,
  startTime: 0.6,
}), {
  force: 430,
  angle: -11,
  time: 0.6000000238418579,
  velocityX: 421.9999837473869,
  velocityY: -87.49999680163145,
}, 'Match Living.GetShootForceAndAngle search and integer result conversion.')
assert.deepEqual(calculateBombForces(
  { airResistance: 0.35, gravity: 9.8, wind: -1.2 },
  5,
  { airResistance: 2, gravity: 1.25, wind: 0.5 },
), { airResistance: 0.699999988079071, gravity: 61.25, wind: -0.6000000238418579 }, 'Match BombObject.UpdateAGW float products.')
assert.deepEqual(getBombMoveProbePoints({ x: 0, y: 0 }, { x: 10, y: 4 }), [
  { x: 1, y: 0 }, { x: 4, y: 1 }, { x: 7, y: 2 }, { x: 10, y: 4 },
], 'Match BombObject.MoveTo 3-pixel probe stepping.')
assert.deepEqual(interpolatePointByX(0, 10, 0, -4, 7), { x: 7, y: -2 }, 'Truncate negative BombObject line interpolation toward zero.')

const terrain = createPackedTile(4, 4, new Uint8Array([0, 0x30, 0, 0]))
assert.equal(pointDistance({ x: 3, y: 4 }, { x: 0, y: 0 }), 5, 'Match PointHelper.Distance.')
assert.deepEqual(normalizePoint({ x: 3, y: 4 }, 10), { x: 6, y: 8 }, 'Match integer PointHelper.Normalize truncation.')
assert.equal(isTileEmpty(terrain, 2, 1), false, 'Read Tile occupancy bits most-significant bit first.')
assert.equal(isTileEmpty(terrain, -1, 1), true, 'Treat out-of-bounds Tile coordinates as empty.')
assert.equal(isTileYLineEmpty(terrain, 2, 0, 4), false, 'Scan a vertical terrain line.')
assert.deepEqual(findTileNotEmptyPoint(terrain, 2, 0, 4), { x: 2, y: 1 }, 'Return the first solid point on a tile column.')
assert.equal(isTileRectangleEmptyQuick(terrain, { x: 1, y: 0, width: 1, height: 1 }), false, 'Match Tile quick corner collision check.')
assert.equal(isMapPointEmpty(terrain, null, 2, 1), false, 'Combine map ground/dead layers with ground precedence.')
assert.equal(canMoveOnMap(terrain, null, 2, 1, 4, 4), false, 'Reject movement through solid terrain.')
assert.equal(isOutMap(4, 4, 4, 4), false, 'Preserve Map.IsOutMap inclusive lower/right bounds.')
assert.equal(isOutMap(4, 5, 4, 4), true, 'Reject points below map bounds.')
assert.deepEqual(findMapSurfaceDown(terrain, null, 4, 4, 2, 1, 3), { x: 2, y: 1 }, 'Find a surface from adjacent terrain occupancy.')

const physicsObject = new GamePhysicsObject(42)
assert.deepEqual(physicsObject.bound, { x: -5, y: -5, width: 10, height: 10 }, 'Match Physics default collision bounds.')
physicsObject.startMoving()
assert.equal(physicsObject.moving, false, 'Physics cannot start moving before it is attached to a map.')
physicsObject.setMap(true)
physicsObject.startMoving()
assert.equal(physicsObject.moving, true, 'Physics starts moving when attached to a map.')
physicsObject.die()
assert.equal(physicsObject.living, false, 'Physics.Die clears the living flag.')
assert.equal(physicsObject.moving, false, 'Physics.Die stops movement.')
const collisionObject = new GamePhysicsObject(43)
collisionObject.setXY(20, 20)
collisionObject.setBombRect({ x: 8, y: 0, width: 2, height: 2 })
assert.deepEqual(findPhysicalObjects([collisionObject], { x: 28, y: 20, width: 1, height: 1 }), [collisionObject], 'Search both normal and bomb collision bounds.')
assert.equal(rectanglesIntersect({ x: 0, y: 0, width: 10, height: 10 }, { x: 10, y: 0, width: 2, height: 2 }), false, 'Treat touching rectangle edges as non-intersecting.')
const ballObject = new GamePhysicalObject({ id: 44, name: 'normal', model: 'asset.game.six.ball', defaultAction: 's-2', scale: 1, rotation: 0, typeEffect: 0 })
assert.equal(ballObject.actionMapping['s-2'], 'shield-2', 'Match PhysicalObj ball action remapping.')
assert.equal(ballObject.bringToFront, 0, 'Match PhysicalObj normal layering priority.')
assert.equal(createLayerObject({ id: 45, name: 'layer', model: '', defaultAction: '', scale: 1, rotation: 0 }).type, 2, 'Match Layer type.')
assert.equal(createLayerTopObject({ id: 46, name: 'top', model: '', defaultAction: '', scale: 1, rotation: 0 }).type, 0, 'Match LayerTop type.')

const clientCodec = new GamePacketStreamCodec(true)
const serverCodec = new GamePacketStreamCodec(true)
const loginPacket: GamePacket = { ...packet, code: 1, payload: Buffer.from('login-request') }
const followingPacket: GamePacket = { ...packet, code: 12, payload: Buffer.from('ping') }
const firstEncryptedPacket = clientCodec.encode(loginPacket)
const rotatedKey = Buffer.from([8, 6, 7, 5, 3, 0, 9, 1])
clientCodec.setKey(rotatedKey)
const secondEncryptedPacket = clientCodec.encode(followingPacket)

serverCodec.push(Buffer.concat([firstEncryptedPacket, secondEncryptedPacket]))
assert.deepEqual(serverCodec.readPacket(), loginPacket, 'Decode the login frame with the initial stream key.')
serverCodec.setKey(rotatedKey)
assert.deepEqual(serverCodec.readPacket(), followingPacket, 'Apply key rotation before decoding the next buffered frame.')

const soapFixture = `<?xml version="1.0"?>
<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/"><s:Body>
  <GetServerListResponse xmlns="http://tempuri.org/"><GetServerListResult xmlns:a="http://schemas.datacontract.org/2004/07/Center.Server">
    <a:ServerData><a:Id>3</a:Id><a:Ip>127.0.0.1</a:Ip><a:LowestLevel>1</a:LowestLevel><a:MustLevel>10</a:MustLevel><a:Name>DD &amp; Tank</a:Name><a:Online>21</a:Online><a:Port>9569</a:Port><a:State>2</a:State></a:ServerData>
    <a:ServerData><a:Id>4</a:Id><a:Ip>127.0.0.2</a:Ip><a:LowestLevel>1</a:LowestLevel><a:MustLevel>10</a:MustLevel><a:Name>Hidden</a:Name><a:Online>99</a:Online><a:Port>9569</a:Port><a:State>-1</a:State></a:ServerData>
  </GetServerListResult></GetServerListResponse>
</s:Body></s:Envelope>`
const servers = parseCenterServerList(soapFixture)
assert.equal(servers.length, 2, 'Parse both WCF ServerData rows.')
assert.equal(createLegacyServerListXml(servers), '<Result value="true" message="Success!" total="21"><Item ID="3" Name="DD &amp; Tank" IP="127.0.0.1" Port="9500" State="2" MustLevel="10" LowestLevel="1" Online="21" Remark="" /></Result>', 'Match Tank.Request ServerList filtering, port offset, total and XML shape.')
assert.equal(createLegacyServerListFailureXml(), '<Result value="false" message="Fail!" total="0" />')
const loginListXml = createLoginSelectListXml([{
  id: 17,
  username: 'tank&user',
  nickname: 'Nick <One>',
  grade: 3,
  sex: 1,
  guild_name: 'Guild "A"',
}], new Date(2027, 0, 1, 12, 34, 56))
assert.equal(
  loginListXml,
  '<Result value="true" message="Success!"><Item ID="17" UserName="tank&amp;user" NickName="Nick &lt;One&gt;" Grade="3" Repute="0" Sex="true" WinCount="0" TotalCount="0" ConsortiaName="Guild &quot;A&quot;" Rename="false" IsVIP="false" VIPLevel="0" ConsortiaRename="false" EscapeCount="0" IsFirst="2" LastDate="2026-12-31T12:34:56" /></Result>',
  'Match LoginSelectList XML attributes, XML escaping and SWF DateUtils date format.',
)
assert.equal(createLoginSelectListXml([]), '<Result value="false" message="Fail!" />')
assert.equal(createLoginSelectListXml([{
  id: 18, username: 'empty', nickname: '', grade: 1, sex: 0, guild_name: null,
}]), '<Result value="true" message="Success!" />', 'Keep legacy success envelope when rows exist but all nicknames are empty.')

const registrationResponse = inflateSync(createCheckRegistrationPayload())
assert.equal(registrationResponse.toString('utf8'), '<Result value="true" message="Registered!" status="1" />', 'Match CheckRegistration legacy zlib payload.')
assert.equal(createShortcutResponse(), 'Not support right now', 'Match CreatShortCut legacy response.')

const centerMock = createServer((request, response) => {
  assert.equal(request.method, 'POST')
  assert.equal(request.headers.soapaction, '"http://tempuri.org/ICenterService/GetServerList"')
  response.writeHead(200, { 'content-type': 'text/xml; charset=utf-8' })
  response.end(soapFixture)
})
await new Promise<void>((resolve) => centerMock.listen(0, '127.0.0.1', resolve))
const centerAddress = centerMock.address()
assert.ok(centerAddress && typeof centerAddress !== 'string')
const fetchedServers = await getLiveCenterServerList(`http://127.0.0.1:${centerAddress.port}/CenterService/`)
assert.deepEqual(fetchedServers, servers, 'Request and parse the Center BasicHttp SOAP operation.')
await new Promise<void>((resolve, reject) => centerMock.close(error => error ? reject(error) : resolve()))

if (process.env.NUXT_COMPAT_TEST_BASE_URL) {
  const response = await fetch(new URL('/ServerList.ashx', process.env.NUXT_COMPAT_TEST_BASE_URL))
  assert.equal(response.status, 200)
  assert.match(response.headers.get('content-type') || '', /^text\/plain/)
  assert.equal(await response.text(), createLegacyServerListXml(servers), 'Match the migrated Nitro route response.')
  const registration = await fetch(new URL('/CheckRegistration.ashx', process.env.NUXT_COMPAT_TEST_BASE_URL))
  assert.equal(registration.status, 200)
  assert.equal(inflateSync(Buffer.from(await registration.arrayBuffer())).toString('utf8'), '<Result value="true" message="Registered!" status="1" />')
  const shortcut = await fetch(new URL('/CreatShortCut.ashx?gameurl=https%3A%2F%2Fexample.invalid', process.env.NUXT_COMPAT_TEST_BASE_URL))
  assert.equal(await shortcut.text(), 'Not support right now')
  console.log('PASS: live Nitro ServerList.ashx compatibility route')
  console.log('PASS: live Nitro CheckRegistration.ashx and CreatShortCut.ashx compatibility routes')
}

console.log('PASS: legacy GSPacketIn header/checksum bytes')
console.log('PASS: source-derived Game.Logic Euler integration and launch solution fixtures')
console.log('PASS: source-derived PointHelper, packed Tile, and Map terrain query fixtures')
console.log('PASS: source-derived Physics, PhysicalObj, Layer and collision-bound fixtures')
console.log('PASS: encrypted stream framing, arbitrary TCP fragmentation, coalescing and in-chunk key rotation')
console.log('PASS: invalid packet magic and undersized frame rejection')
console.log('PASS: Center BasicHttp SOAP request, DataContract parse and Tank.Request ServerList XML compatibility')
console.log('PASS: legacy CheckRegistration compressed response and CreatShortCut text response')


if (process.env.FEATURE_TEST_BASE_URL) {
  const loginList = await fetch(new URL('/LoginSelectList.ashx?username=missing-account', process.env.FEATURE_TEST_BASE_URL))
  assert.equal(loginList.status, 200)
  assert.match(loginList.headers.get('content-type') || '', /^text\/plain/)
  assert.equal(await loginList.text(), '<Result value="false" message="Fail!" />', 'Return the legacy failure envelope for an account without a character.')
  console.log('PASS: live Nitro LoginSelectList.ashx compatibility route')
}
