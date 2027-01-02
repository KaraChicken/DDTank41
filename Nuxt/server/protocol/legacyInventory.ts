import type { GamePacket } from './gsPacket.ts'
import type { GameTcpSession } from '../runtime/gameTcpServer.ts'
import type { AuthenticatedLegacyGamePlayer } from './legacyLogin.ts'
import { decodeUnchainEquipmentRequest } from './clientRequests.ts'
import { getDatabase } from '../db/connection.ts'

/**
 * Port of UserUnchainItemHandler (SWF opcode 47).
 * The current TypeScript runtime has no active battle-room attachment yet,
 * so authenticated players are not room-locked here. Revisit this guard when
 * the game-room session lifecycle is connected to GameTcpSession.
 */
export function findLegacyUnchainDestination(occupiedPlaces: readonly number[], capacity = 127): number {
  const occupied = new Set(occupiedPlaces)
  for (let place = 31; place < capacity; place++) {
    if (!occupied.has(place)) return place
  }
  return -1
}

export function handleLegacyUnchainEquipmentRequest(
  session: GameTcpSession,
  packet: GamePacket,
  player: AuthenticatedLegacyGamePlayer,
): void {
  if (packet.code !== 47) throw new Error('Expected legacy UNCHAIN_EQUIP opcode 47.')
  const { fromSlot } = decodeUnchainEquipmentRequest(packet.payload)
  if (!Number.isSafeInteger(fromSlot) || fromSlot < 0 || fromSlot >= 31) {
    session.socket.destroy()
    return
  }

  const db = getDatabase()
  const move = db.transaction(() => {
    const item = db.prepare(`
      SELECT id FROM game_inventory_items
      WHERE character_id = ? AND bag_type = 0 AND place = ?
    `).get(player.characterId, fromSlot) as { id: number } | undefined

    // Match PlayerInventory.FindFirstEmptySlot(31), then MoveItem(from,to,0).
    if (!item) return null
    const occupied = (db.prepare(`
      SELECT place FROM game_inventory_items
      WHERE character_id = ? AND bag_type = 0 AND place >= 31
      ORDER BY place
    `).all(player.characterId) as Array<{ place: number }>).map(row => row.place)
    const toSlot = findLegacyUnchainDestination(occupied)
    if (toSlot < 0) return null

    db.prepare(`
      UPDATE game_inventory_items
      SET place = ?, is_equipped = 0
      WHERE id = ? AND character_id = ? AND bag_type = 0 AND place = ?
    `).run(toSlot, item.id, player.characterId, fromSlot)
    return toSlot
  })

  move.immediate()
}
