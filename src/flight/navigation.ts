import { type Vector3, MathUtils } from 'three'
import { type Waypoint, aboveCourt, gladeLandingHeight, landingHeight, waypoints } from '../world/courtyard.ts'
import { ancientTree, ceiling, riderFloor, glade, mainHall, bridgeDeck } from '../world/valley.ts'
import { cragAt } from '../world/sky-crags.ts'

export function bearing(p: Vector3, yaw: number, target: Pick<Waypoint, 'point'>) {
  const angle = Math.atan2(target.point.x - p.x, p.z - target.point.z) - yaw
  return MathUtils.euclideanModulo(angle + Math.PI, 2 * Math.PI) - Math.PI
}

export function facingPlace(p: Vector3, yaw: number, current?: Waypoint | null, places = waypoints) {
  let best = Infinity
  let selected
  for (const target of places) {
    if (aboveCourt(target.site, p)) return target
    // Require a deliberate turn to change targets between adjacent bearings.
    const error = Math.abs(bearing(p, yaw, target))
    // In the gate's narrow view the nearer palace and the far side of the
    // ridge can straddle the reticle. Prefer the near one, except on direct aim.
    const distance = Math.hypot(target.point.x - p.x, target.point.z - p.z)
    const score = error * (1 + .65 * MathUtils.smoothstep(distance, 860, 1490)) -
      (target === current ? Math.min(.12, error * .8) : 0)
    if (score < best) {
      best = score
      selected = target
    }
  }
  return selected
}

// Sample the same terrain and roof clearance as the flight controller.
// Recommend an altitude only for the next stretch, so a distant peak
// doesn't send the rider to the ceiling right after takeoff.
export function altitudeHint(p: Vector3, { site, point }: Waypoint) {
  const limit = site.y + (site === glade ? gladeLandingHeight : landingHeight)
  const approach = aboveCourt(site, p)
  if (site === glade && Math.hypot(p.x - ancientTree.x, p.z - ancientTree.z) <= ancientTree.radius + 10)
    return { text: '绕开树冠，移向花丛' }
  // The lowered roof is below the landing ceiling. Guide arrivals past
  // the covered gallery before asking them to descend to the plaza.
  if (approach && site === mainHall) {
    const z = (p.x - site.x) * Math.sin(site.angle) + (p.z - site.z) * Math.cos(site.angle)
    if (z < 28) return { text: '移向殿前广场' }
  }
  if (approach && riderFloor(p.x, p.z) >= limit) return { text: '移向殿前广场' }
  if (approach && p.y >= limit) return { text: '降至 ' + (limit - 5) + ' m', overhead: true }

  const distance = Math.hypot(point.x - p.x, point.z - p.z)
  const ahead = Math.min(distance, 240)
  let highest = 0
  const samples = Math.ceil(ahead / 4)
  for (let i = 1; i <= samples; i++) {
    const t = (i * ahead) / (samples * distance)
    const x = MathUtils.lerp(p.x, point.x, t)
    const z = MathUtils.lerp(p.z, point.z, t)
    highest = Math.max(highest, riderFloor(x, z))
    const crag = cragAt(x, Math.max(p.y, highest), z)
    if (crag) highest = Math.max(highest, crag[1] + 18)
    const deck = bridgeDeck(x, z)
    if (deck !== undefined) highest = Math.max(highest, deck + 4)
  }
  const safe = Math.ceil((highest + 5) / 10) * 10
  if (safe > ceiling) return { text: '绕过山峰' }
  if (p.y < highest + 2) return { text: '升至 ' + safe + ' m' }
  if (ahead === distance && p.y >= limit && safe < limit) return { text: '降至 ' + (limit - 5) + ' m' }
  return { text: '可平飞' }
}
