export interface IntPoint {
  x: number
  y: number
}

export interface IntRect {
  x: number
  y: number
  width: number
  height: number
}

export interface PackedTile {
  width: number
  height: number
  bytesPerRow: number
  data: Uint8Array
}

export function pointDistance(point: IntPoint, target: IntPoint): number {
  const dx = point.x - target.x
  const dy = point.y - target.y
  return Math.sqrt(dx * dx + dy * dy)
}

export function pointLength(point: IntPoint): number {
  return Math.sqrt(point.x * point.x + point.y * point.y)
}

/** PointHelper.Normalize(Point, int), including truncation toward zero. */
export function normalizePoint(point: IntPoint, length: number): IntPoint {
  const magnitude = pointLength(point)
  return {
    x: Math.trunc(point.x * length / magnitude),
    y: Math.trunc(point.y * length / magnitude),
  }
}

/** Tile(byte[], width, height, ...): MSB-first packed occupancy bits. */
export function createPackedTile(width: number, height: number, data: Uint8Array): PackedTile {
  const bytesPerRow = Math.trunc(width / 8) + 1
  if (width < 0 || height < 0 || data.length < bytesPerRow * height) {
    throw new RangeError('Packed tile dimensions or data length are invalid.')
  }
  return { width, height, bytesPerRow, data: data.slice(0, bytesPerRow * height) }
}

/** Tile.IsEmpty: out-of-bounds pixels are empty; set bits represent solid terrain. */
export function isTileEmpty(tile: PackedTile, x: number, y: number): boolean {
  if (x < 0 || x >= tile.width || y < 0 || y >= tile.height) return true
  const bit = 1 << (7 - x % 8)
  return (tile.data[y * tile.bytesPerRow + Math.trunc(x / 8)] & bit) === 0
}

export function isTileYLineEmpty(tile: PackedTile, x: number, y: number, height: number): boolean {
  if (x < 0 || x >= tile.width) return true
  const startY = Math.max(y, 0)
  const scanHeight = startY + height > tile.height ? tile.height - startY : height
  for (let offset = 0; offset < scanHeight; offset++) {
    if (!isTileEmpty(tile, x, startY + offset)) return false
  }
  return true
}

/** Tile.FindNotEmptyPoint; no hit is represented by (-1,-1). */
export function findTileNotEmptyPoint(tile: PackedTile, x: number, y: number, height: number): IntPoint {
  if (x < 0 || x >= tile.width) return { x: -1, y: -1 }
  const startY = Math.max(y, 0)
  const scanHeight = startY + height > tile.height ? tile.height - startY : height
  for (let offset = 0; offset < scanHeight; offset++) {
    if (!isTileEmpty(tile, x, startY + offset)) return { x, y: startY + offset }
  }
  return { x: -1, y: -1 }
}

/** Tile.IsRectangleEmptyQuick tests the four clipped rectangle corners only. */
export function isTileRectangleEmptyQuick(tile: PackedTile, rect: IntRect): boolean {
  const left = Math.max(0, rect.x)
  const top = Math.max(0, rect.y)
  const right = Math.min(tile.width, rect.x + rect.width)
  const bottom = Math.min(tile.height, rect.y + rect.height)
  return isTileEmpty(tile, right, bottom)
    && isTileEmpty(tile, left, bottom)
    && isTileEmpty(tile, right, top)
    && isTileEmpty(tile, left, top)
}

/** Map.IsEmpty combines ground and dead tile layers with the legacy precedence. */
export function isMapPointEmpty(ground: PackedTile | null, deadTile: PackedTile | null, x: number, y: number): boolean {
  if (ground && !isTileEmpty(ground, x, y)) return false
  return deadTile ? isTileEmpty(deadTile, x, y) : true
}

export function isMapRectangleEmpty(ground: PackedTile | null, deadTile: PackedTile | null, rect: IntRect): boolean {
  if (ground && !isTileRectangleEmptyQuick(ground, rect)) return false
  return deadTile ? isTileRectangleEmptyQuick(deadTile, rect) : true
}

/** Map.IsOutMap preserves the source's inclusive right/bottom checks. */
export function isOutMap(x: number, y: number, width: number, height: number): boolean {
  return x < 0 || x > width || y > height
}

export function canMoveOnMap(ground: PackedTile | null, deadTile: PackedTile | null, x: number, y: number, width: number, height: number): boolean {
  return isMapPointEmpty(ground, deadTile, x, y) && !isOutMap(x, y, width, height)
}

/** Map.FindYLineNotEmptyPointDown; (0,0) is the legacy Point.Empty sentinel. */
export function findMapSurfaceDown(
  ground: PackedTile | null,
  deadTile: PackedTile | null,
  width: number,
  height: number,
  x: number,
  y: number,
  scanHeight: number,
): IntPoint {
  const scanX = x < 0 ? 0 : x >= width ? width - 1 : x
  let scanY = Math.max(y, 0)
  const limit = scanY + scanHeight >= height ? height - scanY - 1 : scanHeight
  for (let index = 0; index < limit; index++) {
    if (!isMapPointEmpty(ground, deadTile, scanX - 1, scanY)
      || !isMapPointEmpty(ground, deadTile, scanX + 1, scanY)) return { x: scanX, y: scanY }
    scanY++
  }
  return { x: 0, y: 0 }
}

export function findMapSurfaceUp(
  ground: PackedTile | null,
  deadTile: PackedTile | null,
  width: number,
  height: number,
  x: number,
  y: number,
  scanHeight: number,
): IntPoint {
  const scanX = x < 0 ? 0 : x >= width ? width : x
  let scanY = Math.max(y, 0)
  const limit = scanY + scanHeight >= height ? height - scanY : scanHeight
  for (let index = 0; index < limit; index++) {
    if (!isMapPointEmpty(ground, deadTile, scanX - 1, scanY)
      || !isMapPointEmpty(ground, deadTile, scanX + 1, scanY)) return { x: scanX, y: scanY }
    scanY--
  }
  return { x: 0, y: 0 }
}
