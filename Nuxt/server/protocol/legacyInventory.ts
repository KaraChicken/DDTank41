import type { GamePacket } from './gsPacket.ts'
import type { GameTcpSession } from '../runtime/gameTcpServer.ts'
import type { AuthenticatedLegacyGamePlayer } from './legacyLogin.ts'
import { decodeUnchainEquipmentRequest } from './clientRequests.ts'
import { getDatabase } from '../db/connection.ts'

interface LegacyInventoryWireItem {
  id: number
  character_id: number
  template_id: number
  count: number
  place: number
  is_bound: number
  is_judge: number
  is_used: number
  valid_days: number
  strengthen_level: number
  strengthen_exp: number
  strengthen_times: number
  attack_compose: number
  defend_compose: number
  agility_compose: number
  luck_compose: number
  color: string
  skin: string
  begin_at: number
  hole1: number
  hole2: number
  hole3: number
  hole4: number
  hole5: number
  hole6: number
  hole5_level: number
  hole5_exp: number
  hole6_level: number
  hole6_exp: number
  gold_template_id: number | null
  gold_valid_days: number
  gold_begin_at: number
  latent_energy_current: string
  latent_energy_new: string
  latent_energy_end_at: number
  pic: string
  refinery_level: number
}

const EQUIPMENT_BAG_CAPACITY = 127
const GRID_GOODS_OPCODE = 64

/** Port of PlayerEquipInventory's 127-slot EquipBag, whose first bag slot is 31. */
export function findLegacyUnchainDestination(occupiedPlaces: readonly number[], capacity = EQUIPMENT_BAG_CAPACITY): number {
  const occupied = new Set(occupiedPlaces)
  for (let place = 31; place < capacity; place++) {
    if (!occupied.has(place)) return place
  }
  return -1
}

function int32(value: number): Buffer {
  const output = Buffer.allocUnsafe(4)
  output.writeInt32BE(Number.isSafeInteger(value) ? value : 0)
  return output
}

function uint16(value: number): Buffer {
  const output = Buffer.allocUnsafe(2)
  output.writeUInt16BE(value & 0xffff)
  return output
}

function byte(value: number): Buffer {
  return Buffer.from([value & 0xff])
}

function bool(value: boolean): Buffer {
  return byte(value ? 1 : 0)
}

/** GSPacketIn.WriteString uses a 16-bit byte length including its NUL terminator. */
function legacyString(value: string | null | undefined): Buffer {
  const bytes = Buffer.from(value ?? '', 'utf8')
  if (bytes.length > 32766) throw new RangeError('Legacy inventory string exceeds the protocol limit.')
  return Buffer.concat([uint16(bytes.length + 1), bytes, byte(0)])
}

/** GSPacketIn.WriteDateTime writes year, month, day, hour, minute and second. */
function legacyDate(value: number | Date): Buffer {
  const date = value instanceof Date
    ? value
    : new Date(value > 0 ? value * 1000 : Date.UTC(2000, 0, 1))
  const output = Buffer.allocUnsafe(7)
  output.writeUInt16BE(date.getFullYear(), 0)
  output.writeUInt8(date.getMonth() + 1, 2)
  output.writeUInt8(date.getDate(), 3)
  output.writeUInt8(date.getHours(), 4)
  output.writeUInt8(date.getMinutes(), 5)
  output.writeUInt8(date.getSeconds(), 6)
  return output
}

/** Field order is copied from AbstractPacketLib.SendUpdateInventorySlot. */
function serializeGridGoodsItem(item: LegacyInventoryWireItem): Buffer {
  const fields = [
    int32(item.character_id),
    int32(item.id),
    int32(item.count),
    int32(item.place),
    int32(item.template_id),
    int32(item.attack_compose),
    int32(item.defend_compose),
    int32(item.agility_compose),
    int32(item.luck_compose),
    int32(item.strengthen_level),
    int32(item.strengthen_exp),
    bool(item.is_bound === 1),
    bool(item.is_judge === 1),
    legacyDate(item.begin_at),
    int32(item.valid_days),
    legacyString(item.color),
    legacyString(item.skin),
    bool(item.is_used === 1),
    int32(item.hole1),
    int32(item.hole2),
    int32(item.hole3),
    int32(item.hole4),
    int32(item.hole5),
    int32(item.hole6),
    legacyString(item.pic),
    int32(item.refinery_level),
    legacyDate(new Date(Date.now() + 5 * 24 * 60 * 60 * 1000)),
    int32(item.strengthen_times),
    byte(item.hole5_level),
    int32(item.hole5_exp),
    byte(item.hole6_level),
    int32(item.hole6_exp),
    bool(item.gold_template_id !== null),
  ]
  if (item.gold_template_id !== null) {
    fields.push(int32(item.gold_valid_days), legacyDate(item.gold_begin_at))
  }
  fields.push(
    legacyString(item.latent_energy_current),
    // The legacy C# serializer writes latentEnergyCurStr twice. Preserve wire compatibility.
    legacyString(item.latent_energy_current),
    legacyDate(item.latent_energy_end_at),
  )
  return Buffer.concat(fields)
}

function createGridGoodsPacket(
  playerId: number,
  changedSlots: readonly number[],
  itemBySlot: ReadonlyMap<number, LegacyInventoryWireItem>,
): GamePacket {
  const chunks: Buffer[] = [int32(0), int32(changedSlots.length)]
  for (const slot of changedSlots) {
    chunks.push(int32(slot))
    const item = itemBySlot.get(slot)
    if (!item) {
      chunks.push(bool(false))
      continue
    }
    chunks.push(bool(true), serializeGridGoodsItem(item))
  }
  return {
    code: GRID_GOODS_OPCODE,
    clientId: playerId,
    parameter1: 0,
    parameter2: 0,
    payload: Buffer.concat(chunks),
  }
}

/**
 * Port of UserUnchainItemHandler (SWF opcode 47).
 * C# permits this only when CurrentRoom is null or not playing. The present
 * TCP session has no room association, so that guard remains an explicit gap.
 */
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

    if (!item) return null
    const occupied = (db.prepare(`
      SELECT place FROM game_inventory_items
      WHERE character_id = ? AND bag_type = 0 AND place >= 31 AND place < ?
      ORDER BY place
    `).all(player.characterId, EQUIPMENT_BAG_CAPACITY) as Array<{ place: number }>).map(row => row.place)
    const toSlot = findLegacyUnchainDestination(occupied)
    if (toSlot < 0) return null

    const updated = db.prepare(`
      UPDATE game_inventory_items
      SET place = ?, is_equipped = 0
      WHERE id = ? AND character_id = ? AND bag_type = 0 AND place = ?
    `).run(toSlot, item.id, player.characterId, fromSlot)
    if (updated.changes !== 1) return null

    const movedItem = db.prepare(`
      SELECT i.*, t.pic AS pic, t.refinery_level AS refinery_level
      FROM game_inventory_items i
      LEFT JOIN game_item_templates t ON t.template_id = i.template_id
      WHERE i.id = ? AND i.character_id = ? AND i.bag_type = 0 AND i.place = ?
    `).get(item.id, player.characterId, toSlot) as LegacyInventoryWireItem | undefined
    if (!movedItem) throw new Error('Moved inventory item could not be reloaded.')
    return { toSlot, movedItem }
  })

  const result = move.immediate()
  if (!result) return

  // PlayerInventory.MoveItem marks both source and destination slots changed.
  const itemBySlot = new Map<number, LegacyInventoryWireItem>([[result.toSlot, result.movedItem]])
  session.send(createGridGoodsPacket(player.characterId, [fromSlot, result.toSlot], itemBySlot))
}
