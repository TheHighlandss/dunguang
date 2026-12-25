import type { ActorState } from '../npc/disciples.ts'
import * as T from 'three'
import { type Site, mainHall, meadow } from '../world/valley.ts'
import { landingHeight, piers, world } from '../world/courtyard.ts'

const { smoothstep, lerp, clamp, euclideanModulo } = T.MathUtils
export const stopTime = 9,
  travelTime = 25
export const legTime = stopTime + travelTime
export const ferryPeriod = legTime * 2
export const gateDepth = 6
function berth(site: Site) {
  const { x, height, edge, side } = piers.get(site)!
  return world(site, new T.Vector3(x, height, edge + side * gateDepth), new T.Vector3())
}
export const valleyPier = berth(meadow)
export const hallPier = berth(mainHall)

export const sections = [
  [-30, 3.8, 1.58],
  [-27, 4.43, 0.83],
  [-24, 5.14, 0.19],
  [-21, 5.65, 0],
  [-15, 5.96, 0],
  [-6, gateDepth, 0],
  [4, gateDepth, 0],
  [12, 5.4, 0.2],
  [18, 4.3, 0.86],
  [22, 2.7, 1.84],
  [25, 1.55, 2.87],
]

// The forward mast and the old midships mast step (now a capstan) are
// solid. Moving the second sail aft leaves the boarding lane unobstructed.
export const capstanX = 0.35, foremastX = 14.5

export const noviceChest = { x: 3.85, z: 1.42, halfWidth: 1.03, halfDepth: .66 }

export function deckHeightAt(x: number, z: number) {
  if (Math.abs(x - noviceChest.x) < noviceChest.halfWidth &&
    Math.abs(z - noviceChest.z) < noviceChest.halfDepth) return null
  if (x < -7.15 || x > 21.7) return null
  if (Math.abs(x - 7.1) < 0.4 && Math.abs(Math.abs(z) - 4.3) < 0.41) return null
  if (Math.abs(x - 19.1) < 0.4 && Math.abs(Math.abs(z) - 2.7) < 0.41) return null
  if (Math.abs(z) < 0.55 && (Math.abs(x - capstanX) < 0.56 || Math.abs(x - foremastX) < 0.56)) return null
  return hullHeight(x, z, Math.abs(x) <= 3.5 ? 0 : -0.48)
}

function hullHeight(x: number, z: number, margin: number) {
  for (let i = 1; i < sections.length; i++) {
    const [end, width, height] = sections[i]
    if (x > end) continue
    const [start, w, y] = sections[i - 1]
    const t = (x - start) / (end - start)
    return Math.abs(z) <= lerp(w, width, t) + margin ? lerp(y, height, t) : null
  }
  return null
}

export function ferryStop(time: number) {
  const t = euclideanModulo(time, ferryPeriod)
  return t % legTime < stopTime ? (t < legTime ? meadow : mainHall) : null
}

// Both the ship and each passenger use this transform, even if a frame is
// skipped. The ship stays level and still while the gangway is in use.
export function ferryPose(time: number, out: T.Object3D) {
  const t = euclideanModulo(time, ferryPeriod)
  const returning = t >= legTime
  const f = clamp(((t % legTime) - stopTime) / travelTime, 0, 1)
  const progress = smoothstep(f, 0.07, 0.93)
  const arc = smoothstep(f, 0, 0.21) * (1 - smoothstep(f, 0.79, 1))
  const u = returning ? 1 - progress : progress
  out.position.lerpVectors(valleyPier, hallPier, u)
  // Follow the river between the two chains of peaks, then bank west.
  const bend = returning ? 57 : 63
  out.position.x += bend * Math.sin(Math.PI * u)
  const ridge = smoothstep(u, 0.23, 0.62) * (1 - smoothstep(u, 0.81, 1))
  out.position.y += arc * (38 + 0.46 * Math.sin(t * 1.5)) + ridge * 71
  const steer = smoothstep(f, 0.046, 0.2) * (1 - smoothstep(f, 0.8, 0.954))
  const bearing = Math.atan2(
    valleyPier.x - hallPier.x - Math.PI * bend * Math.cos(Math.PI * u),
    valleyPier.z - hallPier.z
  )
  out.rotation.set(
    0,
    lerp(Math.PI + mainHall.angle * u, Math.PI * (returning ? 1.5 : 0.5) + bearing, steer),
    0.032 * arc * Math.cos(f * Math.PI),
    'YXZ'
  )
  return out
}

const ferryDeck = { name: '接引飞舟', onDeck: true } as const
const landingFrame = new T.Object3D()
const relative = new T.Vector3()
const inverse = new T.Quaternion()

export function deckPosition(frame: T.Object3D, position: T.Vector3, out: T.Vector3) {
  return out.copy(position).sub(frame.position).applyQuaternion(inverse.copy(frame.quaternion).invert())
}

export function ferryLanding(time: number, position: T.Vector3, maxDeckGap?: number) {
  ferryPose(time, landingFrame)
  const { x, y, z } = deckPosition(landingFrame, position, relative)
  // Allow a few metres of drift while the rider catches a moving ship.
  if (x < sections[0][0] - 2 || x > 30 || Math.abs(z) > 9 || y < 0.5 || y > landingHeight) return null
  if (maxDeckGap !== undefined) {
    const deck = deckHeightAt(x, z)
    return deck !== null && y >= deck + 0.5 && y <= deck + maxDeckGap ? ferryDeck : null
  }
  const deck = hullHeight(clamp(x, sections[0][0], sections.at(-1)![0]), z, 3)
  return deck !== null && y >= deck + 0.5 ? ferryDeck : null
}

// Reserve a moving envelope above the masts. This also applies when a trail
// samples an earlier position so the turn remains continuous across the wake.
const traffic = new T.Object3D()
export function clearFerry(time: number, p: T.Vector3, weight = 1) {
  if (p.z < hallPier.z - 70 || p.z > 330 || p.x < hallPier.x - 70 || p.x > 122 || p.y > 246) return p
  ferryPose(time, traffic)
  const dx = p.x - traffic.position.x,
    dz = p.z - traffic.position.z
  if (dx * dx + dz * dz > 64 * 64) return p
  const a = traffic.rotation.y,
    c = Math.cos(a),
    s = Math.sin(a)
  const side = Math.abs(dx * c - dz * s),
    depth = Math.abs(dx * s + dz * c)
  const edge = Math.max(side - 30, depth - 7)
  const top = traffic.position.y + 31
  p.y += Math.max(0, top - p.y) * (1 - smoothstep(edge, 0, 26)) * weight
  return p
}

export const newcomers = 4
const interval = 0.98
const crossing = 4.68
export const arrivalTime = legTime + (newcomers - 1) * interval + crossing

export function passengers() {
  const frame = new T.Object3D()
  const local = new T.Vector3()
  return Array.from({ length: newcomers + 1 }, (_, i) => ({
    sample(time: number, out: T.Vector3, state: ActorState) {
      const t = euclideanModulo(time, ferryPeriod)
      ferryPose(t, frame)
      const captain = i === newcomers
      const boarding = t - i * 1.21
      const leaving = t - legTime - i * interval
      const across = clamp(boarding / 4.79, 0, 1),
        ashore = clamp(leaving / crossing, 0, 1)
      const seat = [-4.43, 4.69, -2.49, 2.56, 10.1][i]
      const berth = i % 2 ? -1 : 1
      let face = -Math.PI / 2
      let walk = 0
      if (captain) local.set(seat, 0.32 + Math.sin(time * 0.64) * 0.012, -1.14)
      else if (t < legTime) {
        // Queue at the valley pier. Walk through the opening in the rail
        // before fanning out to the two sides of the open deck.
        const line = clamp(t / Math.max(0.001, 1.21 * i), 0, 1)
        const z = lerp(-10.8 - i * 1.65 * (1 - line), -2.6, across)
        const spread = smoothstep(across, 0.62, 1)
        local.set(seat * spread, 0.04, z + berth * 0.53 * spread)
        face = Math.PI + Math.sign(seat) * Math.PI * 0.5 * spread
        walk = boarding < 4.79 ? 1 : 0
      } else {
        const spread = 1 - smoothstep(ashore, 0, 0.32)
        local.set(seat * spread, 0.04, lerp(-2.6 + berth * 0.53, 12.5, ashore))
        face = Math.PI + Math.sign(seat) * Math.PI * 0.5 * spread
        walk = leaving > 0 ? 1 : 0
      }
      if (!captain && leaving > crossing) {
        // Continue across the stone court after the empty boat leaves.
        const route = (leaving - crossing) * 1.93
        const turn = smoothstep(route, 13, 17)
        local.set(-Math.min(15, route), 0.295, 65.5 - 1.12 * smoothstep(route, 0, 2.4)
          - Math.min(8, Math.max(0, route - 15)))
        world(mainHall, local, out)
        face = mainHall.angle + Math.PI * 0.5 * (1 - turn)
      } else {
        out.copy(local).applyQuaternion(frame.quaternion).add(frame.position)
        face += frame.rotation.y
      }
      state.size = captain ? 1 : 1 - smoothstep(leaving, 16.8, 19.1)
      state.sword = 0
      state.walk = walk
      state.stride = t * (t < legTime ? 8.54 : 11.74) + i
      state.face = face + 0.064 * Math.sin(t * 1.7 + i)
      state.gesture = walk ? 0 : 0.22 + 0.21 * Math.sin(i * 1.3 + time)
      state.floor = out.y
      return out
    },
  }))
}
