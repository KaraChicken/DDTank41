import type { IntPoint, IntRect } from './gameTerrain.ts'
import { pointDistance } from './gameTerrain.ts'

function offsetRect(rect: IntRect, x: number, y: number): IntRect {
  return { x: rect.x + x, y: rect.y + y, width: rect.width, height: rect.height }
}

/** System.Drawing.Rectangle.IntersectsWith uses half-open right/bottom edges. */
export function rectanglesIntersect(first: IntRect, second: IntRect): boolean {
  return first.width > 0 && first.height > 0 && second.width > 0 && second.height > 0
    && first.x < second.x + second.width
    && second.x < first.x + first.width
    && first.y < second.y + second.height
    && second.y < first.y + first.height
}

export class GamePhysicsObject {
  readonly id: number
  x = 0
  y = 0
  living = true
  moving = false
  shootCount = 0
  properties1 = 0
  properties2: unknown
  properties3: unknown
  actionMovie?: string
  protected mapAttached = false
  protected bounds: IntRect = { x: -5, y: -5, width: 10, height: 10 }
  protected bombBounds: IntRect = { x: 0, y: 0, width: 0, height: 0 }

  constructor(id: number) {
    this.id = id
  }

  get bound(): IntRect { return { ...this.bounds } }
  get bound1(): IntRect { return { ...this.bombBounds } }
  getCollidePoint(): IntPoint { return { x: this.x, y: this.y } }

  distance(x: number, y: number): number {
    return pointDistance({ x: this.x, y: this.y }, { x, y })
  }

  die(): void {
    this.stopMoving()
    this.living = false
  }

  setMap(attached: boolean): void { this.mapAttached = attached }
  setXY(x: number, y: number): void { this.x = x; this.y = y }
  setRect(rect: IntRect): void { this.bounds = { ...rect } }
  setBombRect(rect: IntRect): void { this.bombBounds = { ...rect } }
  startMoving(): void { if (this.mapAttached) this.moving = true }
  stopMoving(): void { this.moving = false }
  prepareNewTurn(): void {}
}

const BALL_ACTION_MAP: Readonly<Record<string, string>> = Object.freeze({
  s1: 'shield1', s2: 'shield2', s3: 'shield3', s4: 'shield4', s5: 'shield5', s6: 'shield6',
  's-1': 'shield-1', 's-2': 'shield-2', 's-3': 'shield-3', 's-4': 'shield-4', 's-5': 'shield-5', 's-6': 'shield-6',
  double: 'shield-double',
})

export interface PhysicalObjectOptions {
  id: number
  name: string
  model: string
  defaultAction: string
  scale: number
  rotation: number
  typeEffect: number
  canPenetrate?: boolean
}

export class GamePhysicalObject extends GamePhysicsObject {
  readonly name: string
  readonly model: string
  readonly scale: number
  readonly rotation: number
  readonly typeEffect: number
  readonly bringToFront: number
  readonly actionMapping: Record<string, string> = {}
  currentAction: string
  canPenetrate: boolean
  type = 0

  constructor(options: PhysicalObjectOptions) {
    super(options.id)
    this.name = options.name
    this.model = options.model
    this.currentAction = options.defaultAction
    this.scale = options.scale
    this.rotation = options.rotation
    this.typeEffect = options.typeEffect
    this.canPenetrate = options.canPenetrate ?? false
    this.bringToFront = options.name === 'hide' ? 6 : options.name === 'top' ? 1 : options.name === 'normal' ? 0 : -1
    if (options.model === 'asset.game.six.ball') {
      this.actionMapping[options.defaultAction] = BALL_ACTION_MAP[options.defaultAction] ?? options.defaultAction
    }
  }
}

export interface CollisionBoundsObject extends GamePhysicsObject {
  readonly bound: IntRect
  readonly bound1: IntRect
}

/** Mirrors Map.FindPhysicalObjects across both normal and bomb-specific bounds. */
export function findPhysicalObjects<T extends CollisionBoundsObject>(
  objects: readonly T[],
  query: IntRect,
  except?: T,
): T[] {
  return objects.filter((object) => object.living && object !== except
    && (rectanglesIntersect(offsetRect(object.bound, object.x, object.y), query)
      || rectanglesIntersect(offsetRect(object.bound1, object.x, object.y), query)))
}

export function createLayerObject(options: Omit<PhysicalObjectOptions, 'typeEffect'> & { canPenetrate?: boolean }): GamePhysicalObject {
  const layer = new GamePhysicalObject({ ...options, typeEffect: 0 })
  layer.type = 2
  layer.setRect({ x: 0, y: 0, width: 0, height: 0 })
  return layer
}

export function createLayerTopObject(options: Omit<PhysicalObjectOptions, 'typeEffect'>): GamePhysicalObject {
  const layerTop = new GamePhysicalObject({ ...options, typeEffect: -1 })
  layerTop.type = 0
  return layerTop
}
