import assert from 'node:assert/strict'
import { analyzeSource, buildInventory } from './inventory-legacy-packets.mjs'
const peerSource = [
'public override void OnRecvPacket(GSPacketIn pkg)', '{', 'switch (pkg.Code)', '{',
'case 1:', 'HandleLogin(pkg);', 'break;', 'case 0x40:', 'HandleRoom(pkg);', 'break;', '}', '}',
'public void Send()', '{', 'var packet = new GSPacketIn(65);', '}',
].join('\n')
const peer = analyzeSource(peerSource, 'Fighting.Server/ServerClient.cs')
assert.deepEqual(peer.dispatchCases.map(item => item.code), [1, 64])
assert.deepEqual(peer.packetConstructors.map(item => item.code), [65])
const handlerSource = [
'[PacketHandler(64, "Create room")]', 'public class GameRoomCreateHandler : IPacketHandler { }',
'[PacketHandler(65, "Remove room")]', 'public sealed class GameRoomRemoveHandler : IPacketHandler { }',
'[PacketHandler(64, "Duplicate room code")]', 'public class LegacyRoomCreateHandler : IPacketHandler { }',
].join('\n')
const handlers = analyzeSource(handlerSource, 'Game.Server/Packets/Client/RoomHandlers.cs')
assert.deepEqual(handlers.handlerAttributes.map(item => [item.code, item.className]), [[64, 'GameRoomCreateHandler'], [65, 'GameRoomRemoveHandler'], [64, 'LegacyRoomCreateHandler']])
const enumSource = ['public enum eFightPackageType', '{', 'LOGIN = 1,', 'ROOM_CREATE = 0x40,', 'ROOM_REMOVE = 65,', '}'].join('\n')
const enums = analyzeSource(enumSource, 'Game.Logic/Protocol/eFightPackageType.cs')
assert.deepEqual(enums.enumMembers.map(item => [item.memberName, item.code]), [['LOGIN', 1], ['ROOM_CREATE', 64], ['ROOM_REMOVE', 65]])
const inventory = buildInventory([
{ file: 'Fighting.Server/ServerClient.cs', content: peerSource },
{ file: 'Game.Server/Packets/Client/RoomHandlers.cs', content: handlerSource },
{ file: 'Game.Logic/Protocol/eFightPackageType.cs', content: enumSource },
])
assert.equal(inventory.schemaVersion, 1)
assert.equal(inventory.summary.dispatchCaseOccurrences, 2)
assert.equal(inventory.summary.uniqueDispatchCodes, 2)
assert.equal(inventory.summary.uniqueHandlerCodes, 2)
assert.equal(inventory.summary.duplicateHandlerCodes, 1)
assert.deepEqual(inventory.duplicateHandlerCodes[0].handlers.map(item => item.className), ['GameRoomCreateHandler', 'LegacyRoomCreateHandler'])
assert.ok(!Object.hasOwn(inventory.summary, 'dispatchCodesWithoutScannedHandler'))
assert.equal(inventory.summary.duplicateHandlerCodes, 0)
assert.match(inventory.methodology.classification, /not a C# compiler/)
assert.match(inventory.methodology.namespaceRule, /separate namespaces/)
console.log('PASS: numeric peer dispatch and packet constructor inventory')
console.log('PASS: Game.Server PacketHandlerAttribute inventory')
console.log('PASS: explicitly assigned eFightPackageType enum inventory')
console.log('PASS: duplicate handler-code detection and opcode namespace isolation')
