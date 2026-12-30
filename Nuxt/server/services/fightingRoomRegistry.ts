export interface FightingRoomRecord {
  roomId: number
  isPlaying: boolean
  hasGame: boolean
  isAutoBot: boolean
  startWithNpc: boolean
  pickUpCount: number
}

/**
 * Ports the room-index and wait-room selection semantics in
 * Fighting.Server.Rooms.ProxyRoomMgr. Scheduling and battle creation remain
 * explicit runtime responsibilities.
 */
export class FightingRoomRegistry<T extends FightingRoomRecord> {
  private readonly rooms = new Map<number, T>()

  addRoomUnsafe(room: T): boolean {
    this.assertRoomId(room.roomId)
    if (this.rooms.has(room.roomId)) return false
    this.rooms.set(room.roomId, room)
    return true
  }

  removeRoomUnsafe(roomId: number): boolean {
    this.assertRoomId(roomId)
    return this.rooms.delete(roomId)
  }

  getRoomUnsafe(roomId: number): T | null {
    this.assertRoomId(roomId)
    return this.rooms.get(roomId) ?? null
  }

  getAllRoomUnsafe(): T[] {
    return [...this.rooms.values()]
  }

  getWaitMatchRoomUnsafe(): T[] {
    return this.getAllRoomUnsafe().filter(room => !room.isPlaying && !room.hasGame)
  }

  getWaitMatchRoomWithoutBotUnsafe(roomCompare?: T): T[] {
    return this.getAllRoomUnsafe().filter(room =>
      room !== roomCompare
      && !room.isPlaying
      && !room.hasGame
      && !room.isAutoBot
      && !room.startWithNpc,
    )
  }

  clearRooms(): T[] {
    const stale = this.getAllRoomUnsafe().filter(room => !room.isPlaying && room.hasGame)
    for (const room of stale) this.rooms.delete(room.roomId)
    return stale
  }

  clearAutoBotRooms(): T[] {
    const stale = this.getAllRoomUnsafe().filter(room => !room.isPlaying && room.pickUpCount < -1)
    for (const room of stale) this.rooms.delete(room.roomId)
    return stale
  }

  get size(): number {
    return this.rooms.size
  }

  private assertRoomId(roomId: number): void {
    if (!Number.isSafeInteger(roomId) || roomId <= 0) {
      throw new RangeError('Fighting room IDs must be positive safe integers.')
    }
  }
}
