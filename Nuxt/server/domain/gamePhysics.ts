export interface EulerVectorState {
  x: number
  velocity: number
  acceleration: number
}

export interface ShootSolution {
  force: number
  angle: number
  time: number
  velocityX: number
  velocityY: number
}

export interface IntPoint {
  x: number
  y: number
}

export interface BombForceFactors {
  airResistance: number
  gravity: number
  wind: number
}

/** Mirrors Game.Logic.Phy.Maths.EulerVector's single-precision state updates. */
export function computeEulerStep(
  state: EulerVectorState,
  mass: number,
  airResistance: number,
  force: number,
  deltaTime: number,
): EulerVectorState {
  const m = Math.fround(mass)
  const af = Math.fround(airResistance)
  const f = Math.fround(force)
  const dt = Math.fround(deltaTime)
  const drag = Math.fround(af * Math.fround(state.velocity))
  const acceleration = Math.fround(Math.fround(f - drag) / m)
  const velocity = Math.fround(Math.fround(state.velocity) + Math.fround(acceleration * dt))
  const x = Math.fround(Math.fround(state.x) + Math.fround(velocity * dt))
  return { x, velocity, acceleration }
}

/** Mirrors Game.Logic.Living.ComputDX, including its double arithmetic. */
export function computeDeltaX(velocity: number, mass: number, airResistance: number, force: number, time: number): number {
  return velocity * time + (force - airResistance * velocity) / mass * time * time
}

function computeLaunchVelocity(delta: number, mass: number, airResistance: number, force: number, time: number, dragScale: number): number {
  const m = Math.fround(mass)
  const af = Math.fround(airResistance)
  const f = Math.fround(force)
  const t = Math.fround(time)
  const halfGravity = Math.fround(Math.fround(Math.fround(Math.fround(f / m) * t) * t) / Math.fround(2))
  const drag = Math.fround(af / m)
  return (delta - halfGravity) / t + drag * delta * dragScale
}

/** Source equation used by Game.Logic.Living.ComputeVx. */
export function computeVelocityX(deltaX: number, mass: number, airResistance: number, force: number, time: number): number {
  return computeLaunchVelocity(deltaX, mass, airResistance, force, time, 0.7)
}

/** Source equation used by Game.Logic.Living.ComputeVy. */
export function computeVelocityY(deltaY: number, mass: number, airResistance: number, force: number, time: number): number {
  return computeLaunchVelocity(deltaY, mass, airResistance, force, time, 1.3)
}

/**
 * Port of Living.GetShootForceAndAngle's bounded 0.6-second search. The
 * caller supplies deltas from its own GetShootPoint result and direction.
 */
export function findShootSolution(input: {
  deltaX: number
  deltaY: number
  mass: number
  airResistance: number
  gravityForce: number
  windForce: number
  direction: number
  startTime: number
}): ShootSolution | null {
  const mass = Math.fround(input.mass)
  const airResistance = Math.fround(input.airResistance)
  const gravityForce = Math.fround(input.gravityForce)
  const windForce = Math.fround(input.windForce)
  const direction = Math.fround(input.direction)
  const endTime = Math.fround(4)
  const interval = Math.fround(0.6)

  for (let time = Math.fround(input.startTime); time <= endTime; time = Math.fround(time + interval)) {
    const velocityX = computeVelocityX(input.deltaX, mass, airResistance, windForce, time)
    const velocityY = computeVelocityY(input.deltaY, mass, airResistance, gravityForce, time)
    if (velocityY >= 0 || velocityX * direction <= 0) continue

    const speed = Math.sqrt(velocityX * velocityX + velocityY * velocityY)
    if (speed >= 2000) continue

    let angle = Math.trunc(Math.atan(velocityY / velocityX) / Math.PI * 180)
    if (velocityX < 0) angle += 180
    return {
      force: Math.trunc(speed),
      angle,
      time,
      velocityX,
      velocityY,
    }
  }

  return null
}

/** C# casts Point coordinates by truncating each float toward zero. */
export function pointFromEuler(stateX: number, stateY: number): { x: number; y: number } {
  return { x: Math.trunc(stateX), y: Math.trunc(stateY) }
}

/** Mirrors BombObject.UpdateAGW's left-to-right single-precision products. */
export function calculateBombForces(
  map: { airResistance: number; gravity: number; wind: number },
  mass: number,
  factors: BombForceFactors,
): { airResistance: number; gravity: number; wind: number } {
  return {
    airResistance: Math.fround(Math.fround(map.airResistance) * Math.fround(factors.airResistance)),
    gravity: Math.fround(Math.fround(Math.fround(map.gravity) * Math.fround(factors.gravity)) * Math.fround(mass)),
    wind: Math.fround(Math.fround(map.wind) * Math.fround(factors.wind)),
  }
}

/** Mirrors BombObject.GetNextPointByX integer division (truncate toward zero). */
export function interpolatePointByX(x1: number, x2: number, y1: number, y2: number, x: number): IntPoint {
  if (x2 === x1) return { x, y: y1 }
  return { x, y: Math.trunc((x - x1) * (y2 - y1) / (x2 - x1)) + y1 }
}

/** Mirrors BombObject.GetNextPointByY integer division (truncate toward zero). */
export function interpolatePointByY(x1: number, x2: number, y1: number, y2: number, y: number): IntPoint {
  if (y2 === y1) return { x: x1, y }
  return { x: Math.trunc((y - y1) * (x2 - x1) / (y2 - y1)) + x1, y }
}

/**
 * Returns the collision probe positions generated by BombObject.MoveTo.
 * The final destination is applied separately by the C# method after probes.
 */
export function getBombMoveProbePoints(from: IntPoint, to: IntPoint): IntPoint[] {
  if (from.x === to.x && from.y === to.y) return []
  const dx = to.x - from.x
  const dy = to.y - from.y
  const useX = Math.abs(dx) > Math.abs(dy)
  const steps = Math.abs(useX ? dx : dy)
  const direction = Math.trunc((useX ? dx : dy) / steps)
  const points: IntPoint[] = []
  for (let index = 1; index <= steps; index += 3) {
    points.push(useX
      ? interpolatePointByX(from.x, to.x, from.y, to.y, from.x + index * direction)
      : interpolatePointByY(from.x, to.x, from.y, to.y, from.y + index * direction))
  }
  return points
}
