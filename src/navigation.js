import { MathUtils } from 'three'
import { aboveCourt, gladeLandingHeight, landingHeight, waypoints } from './courtyard.js'
import { ancientTree, ceiling, flightFloor, glade, nearBridge, deckHeight } from './valley.js'

export function bearing(p, yaw, target) {
  const angle = Math.atan2(target.point.x - p.x, p.z - target.point.z) - yaw
  return MathUtils.euclideanModulo(angle + Math.PI, 2 * Math.PI) - Math.PI
}

export function facingPlace(p, yaw, current, places = waypoints) {
  let best = Infinity
  let selected
  for (const target of places) {
    if (aboveCourt(target.site, p)) return target
    // Require a deliberate turn to change targets between adjacent bearings.
    const score = Math.abs(bearing(p, yaw, target)) - (target === current ? 0.12 : 0)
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
export function altitudeHint(p, { site, point }) {
  const limit = site.y + (site === glade ? gladeLandingHeight : landingHeight)
  const approach = aboveCourt(site, p)
  if (site === glade && Math.hypot(p.x - ancientTree.x, p.z - ancientTree.z) <= ancientTree.radius + 10)
    return { text: '绕开树冠，移向花丛' }
  if (approach && flightFloor(p.x, p.z) >= limit) return { text: '移向殿前广场' }
  if (approach && p.y >= limit) return { text: '降至 ' + (limit - 5) + ' m', overhead: true }

  const distance = Math.hypot(point.x - p.x, point.z - p.z)
  const ahead = Math.min(distance, 240)
  let highest = 0
  const samples = Math.ceil(ahead / 4)
  for (let i = 1; i <= samples; i++) {
    const t = (i * ahead) / (samples * distance)
    const x = MathUtils.lerp(p.x, point.x, t)
    const z = MathUtils.lerp(p.z, point.z, t)
    highest = Math.max(highest, flightFloor(x, z))
    if (nearBridge(x, z)) highest = Math.max(highest, deckHeight(x) + 4)
  }
  const safe = Math.ceil((highest + 5) / 10) * 10
  if (safe > ceiling) return { text: '绕过山峰' }
  if (p.y < highest + 2) return { text: '升至 ' + safe + ' m' }
  if (ahead === distance && p.y >= limit && safe < limit) return { text: '降至 ' + (limit - 5) + ' m' }
  return { text: '可平飞' }
}
