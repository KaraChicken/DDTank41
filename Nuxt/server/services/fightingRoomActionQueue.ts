export const FIGHTING_ROOM_INTERVALS = Object.freeze({
  loopMs: 20,
  matchPickupMs: 5_000,
  roomCleanupMs: 250,
})

export type FightingRoomAction = () => void

/**
 * Mirrors Fighting.Server.Rooms.ProxyRoomMgr's lock/snapshot/clear/drain
 * behavior: actions queued while a batch is executing are deferred to the
 * next drain, and one failed action does not prevent later actions in the
 * current batch from running.
 */
export class FightingRoomActionQueue {
  private pending: FightingRoomAction[] = []

  enqueue(action: FightingRoomAction): void {
    if (typeof action !== 'function') {
      throw new TypeError('Fighting room actions must be functions.')
    }
    this.pending.push(action)
  }

  drain(onError: (error: Error) => void = () => undefined): number {
    const batch = this.pending
    this.pending = []

    for (const action of batch) {
      try {
        action()
      } catch (error) {
        try {
          onError(error instanceof Error ? error : new Error(String(error)))
        } catch {
          // Diagnostic callbacks must not stop the rest of the queued batch.
        }
      }
    }

    return batch.length
  }

  get pendingCount(): number {
    return this.pending.length
  }

  clear(): void {
    this.pending = []
  }
}
