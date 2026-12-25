import { clearFerry, ferryPeriod, legTime } from '../ferry/ferry.ts'
import * as T from 'three'
import { type Site, assembly, meadow, herbs, mainHall, flightFloor } from '../world/valley.ts'
import { surface, world } from '../world/courtyard.ts'
import { workshop, lecture, quarters, spans, laneCenter, laneStart, laneEnd, laneHeight } from '../world/peaks.ts'

export interface ActorState {
  site?: Site
  floor: number
  sword: number
  stride: number
  walk: number
  face: number
  gesture: number
  size: number
}

export type Topic = 'pier' | 'hall' | 'register' | 'books' | 'beds' | 'basket' | 'forge' | 'lesson' | 'well'

export interface Resident {
  site: Site
  topic?: Topic
  role?: string
  apprentice?: boolean
  sample(time: number, out: T.Vector3, state?: ActorState): T.Vector3
}

const { smoothstep, lerp, clamp } = T.MathUtils
const angleDelta = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a))

// Patrols walk short routes in the same local frame used by the player.
// A pair standing together turn and gesture in alternation.
function patrol(site: Site, x: number, z: number, endX: number, endZ: number, face: number, offset: number) {
  const distance = Math.hypot(endX - x, endZ - z)
  const duration = distance / 1.23
  const outward = Math.atan2(x - endX, z - endZ)
  const point = new T.Vector3()
  return {
    site,
    sample(time: number, out: T.Vector3, state?: ActorState) {
      const half = duration + 2.3
      const cycle = (time + offset) % (half * 2)
      const back = cycle >= half
      const t = cycle % half
      const pct = distance ? clamp(t / duration, 0, 1) : 0
      const u = back ? 1 - pct : pct
      point.set(lerp(x, endX, u), 0, lerp(z, endZ, u))
      point.y = surface(site, point.x, point.z)!
      // Interpolate hip height across a tread while the feet exchange weight.
      if ((site === assembly || site === mainHall) && z !== endZ && Math.abs(point.x) < 9) {
        const a = surface(site, point.x, point.z - 0.22)!
        const b = surface(site, point.x, point.z + 0.22)!
        point.y = (point.y * 2 + a + b) / 4
      }
      if (state) {
        state.floor = site.y + point.y
        state.sword = 0
        state.stride = pct * distance * 4.62
        state.walk = distance ? smoothstep(t, 0, 0.19) * (1 - smoothstep(t, duration - 0.18, duration)) : 0
        state.face =
          site.angle +
          (distance
            ? outward + (back ? Math.PI : 0) + Math.PI * smoothstep(t, duration + 0.45, half - 0.12)
            : face + 0.13 * Math.sin(time * 1.5 + offset))
        state.gesture = (1 - state.walk) * Math.max(0, Math.sin(time * 1.19 + offset))
      }
      return world(site, point, out)
    },
  }
}

function duty(site: Site, x: number, z: number, face: number, role: string, offset = 0) {
  const route = patrol(site, x, z, x, z, face, offset)
  return {
    site, role,
    sample(time: number, out: T.Vector3, state?: ActorState) {
      route.sample(time, out, state)
      if (!state) return out
      const t = time + offset
      state.face = site.angle + face
      if (role === 'practice') {
        const beat = (t % 5.6) / 5.6
        state.gesture = smoothstep(beat, 0.06, 0.45) - smoothstep(beat, 0.48, 0.61)
        state.face += 0.52 * state.gesture - 0.23
      } else if (role === 'gather') {
        state.gesture = 0.5 - 0.5 * Math.cos(t * 1.27)
      } else if (role === 'welcome') {
        const arrival = (t % ferryPeriod) - legTime
        state.gesture = smoothstep(arrival, 2, 4.8) - smoothstep(arrival, 7.8, 9.6)
        state.face += 0.7 * smoothstep(arrival, 5, 10) * (1 - smoothstep(arrival, 12, 17))
      } else state.gesture = 0
      return out
    },
  }
}

function neighbours(site: Site, topic: Topic, left: [number, number, number], right: [number, number, number]) {
  return [left, right].map(([x, z, face], i) => ({
    ...patrol(site, x, z, x, z, face, i * Math.PI),
    topic,
  }))
}

export function apprenticePost(path?: string) {
  if (path === 'garden') return patrol(herbs, -3.2, 3.32, -3.2, 3.32, Math.PI, 1)
  if (path === 'lecture') return patrol(assembly, -3, 12.8, -3, 12.8, Math.PI, 1)
  return patrol(mainHall, 4.8, 45, 4.8, 45, 2.1, 1)
}

// Use distance along the bends for gait and timing. Two sides of the
// paving let the disciples pass each other without meeting head-on.
function hillsideWalk(side: number, offset: number): Resident {
  const path = new T.CatmullRomCurve3(Array.from({length:93}, (_,i) => {
    const z = laneStart + (laneEnd-laneStart)*i/92
    return new T.Vector3(laneCenter(z)+side*.88, laneHeight(z), z)
  }))
  const distance = path.getLength()
  const duration = distance/1.35
  const half = duration+2.7
  return {
    site: lecture,
    sample(time, out, state) {
      const cycle = (time+offset)%(2*half)
      const t = cycle%half, back = cycle>=half
      const u = Math.min(1,t/duration)
      path.getPointAt(back ? 1-u : u,out)
      out.y = laneHeight(out.z)
      if (state) {
        state.floor = out.y
        state.walk = smoothstep(t,0,.2)*(1-smoothstep(t,duration-.19,duration))
        state.stride = u*distance*4.62
        state.sword = state.gesture = 0
        const dx = laneCenter(out.z+.1)-laneCenter(out.z-.1)
        state.face = Math.atan2(-dx,-.2) + Math.PI*((back ? 1 : 0) + smoothstep(t,duration+.4,half-.2))
      }
      return out
    },
  }
}

export function residentPaths(): Resident[] {
  return [
    duty(mainHall, 14, 40, -Math.PI / 2, 'practice'),
    duty(mainHall, 18, 40, Math.PI / 2, 'practice', 2.8),
    duty(mainHall, -16, -3, Math.PI, 'sit'),
    duty(mainHall, -14, -3, Math.PI, 'sit', 0.6),
    duty(mainHall, -2.5, 62.6, Math.PI, 'welcome'),
    { ...duty(herbs, 3.7, 3.37, Math.PI - .65, 'gather'), topic: 'beds' },
    { ...duty(herbs, -6.7, 9.98, 0, 'gather', 2.5), topic: 'basket' },
    ...neighbours(mainHall, 'hall', [-4.2, 48, -1.57], [-2.8, 48, 1.57]),
    patrol(mainHall, 2.4, 58, 2.4, -9, 0, 8),
    patrol(mainHall, -5, 49, -5, 4, 0, 27),
    patrol(mainHall, 22, 49, 5, 49, 0, 0),
    patrol(mainHall, 32, 37, 8, 37, 0, 3.2),
    patrol(mainHall, -23, 43, -8, 43, 0, 11),
    patrol(mainHall, -24, 4, 24, 4, 0, 4),
    patrol(mainHall, -30, 32.7, -7, 32.7, 0, 1),
    patrol(mainHall, 10, -8, 28, -8, 0, 6),
    ...neighbours(assembly, 'register', [-3.18, 22.97, -1.32], [-1.91, 22.45, 1.91]),
    ...neighbours(assembly, 'books', [2.18, 12.91, -1.39], [3.63, 12.78, 1.88]),
    patrol(assembly, -14.5, 4.13, 10.8, 4.13, 0, 7),
    patrol(assembly, -17.5, 7.59, -6.79, 7.59, 0, 11),
    patrol(assembly, 0.87, 23.18, 0.87, 3.37, 0, 1),
    patrol(assembly, -22.1, 26.77, -5.56, 26.77, 0, 10),
    patrol(assembly, 5.21, 27.4, 20.8, 27.4, 0, 16),
    patrol(meadow, 4, 9.9, 12.35, -9.26, 0, 3.1),
    patrol(meadow, 14.1, -12, 27.78, -29.27, 0, 2.5),
    ...neighbours(meadow, 'pier', [-10.4, 1.45, -1.34], [-8.91, 1.17, 1.62]),
    ...neighbours(workshop, 'forge', [7.1, 7.6, -1.4], [8.5, 7.4, 1.7]),
    patrol(workshop, -15, 12.3, 21, 12.3, 0, 7),
    duty(workshop, -7.5, 5.4, 1.65, 'gather'),
    ...neighbours(lecture, 'lesson', [-15.4, 14, -1.4], [-13.9, 14.4, 1.6]),
    patrol(lecture, -2.7, -1.89, -2.7, -1.89, Math.PI, 1),
    ...[-8.1, -3.8, 5.95, 8.1, 10.25].map((x, i) =>
      duty(lecture, x, i % 2 ? 9.4 : 6.1, Math.atan2(x + 2.7, 9), 'sit')),
    patrol(lecture, 25, 21, 25, -4, 0, 2),
    ...neighbours(quarters, 'well', [-6.5, .5, -1.7], [-5.1, .8, 1.4]),
    patrol(quarters, 24, -23, 24, 21, 0, 16),
    patrol(quarters, 1.4, -10, 1.4, 24, 0, 3),
    ...spans.map(({ from: site, east, start, end, cross }) =>
      patrol(site, (east ? start + 1 : cross) - site.x, (east ? cross : start + 1) - site.z,
        (east ? end - 1 : cross) - site.x, (east ? cross : end - 1) - site.z, 0, east ? 21 : 44)),
    hillsideWalk(1, 43), hillsideWalk(-1, 199),
    { ...apprenticePost(), apprentice: true },
  ]
}

function berth(site: Site, x: number, z: number, walkX: number, walkZ: number) {
  const origin = new T.Vector3(x, surface(site, x, z)!, z)
  const dock = world(site, origin, new T.Vector3())
  return {
    site,
    origin,
    dock,
    walkX,
    walkZ,
    distance: Math.hypot(walkX, walkZ),
    face: site.angle + Math.atan2(-walkX, -walkZ),
  }
}

// Each flyer has a reserved berth per platform. Successive trips can change
// destination. Generate choices once so wake sampling never rolls new dice.
export function shuttlePaths(random = Math.random) {
  const slots = [
    [berth(mainHall, 8.7, 47.5, 2.8, 1.2), berth(assembly, 8.6, 24, 3.5, 0.3)],
    [berth(mainHall, -9.2, 40, -2.88, 1.5), berth(mainHall, -13, 49, -4.7, -0.4)],
    [berth(assembly, 6.48, 20.08, -0.91, -2.86), berth(assembly, 5.14, 23.12, 4.28, 0)],
    [berth(assembly, -6.31, 19.32, -4.7, 0.1), berth(meadow, 8.7, 8.1, 1.86, -3.9)],
    [berth(meadow, -5.42, 6.54, 2.88, -2.85), berth(assembly, -12.64, 22.33, 4.43, 0)],
    [berth(herbs, -3.59, 9.98, 3.12, 0), berth(meadow, 13.22, 4.5, 2.63, 2.26)],
    [berth(assembly, 12.4, 21.09, 4.5, 0), berth(herbs, 4.58, 9.98, -3.27, 0)],
  ]
  return slots.map((choices, i) => {
    const period = 22.8 + random() * 3.6
    const first = [17.4, 6.3, 13.1, 20.8, 11.2, 14.7, 5.91][i] + 1.65 * random()
    const trips = Array.from({ length: 24 }, (_, j) => ({
      spot: choices[j === 0 ? 0 : random() < 0.52 ? 0 : 1],
      side: random() > 0.5 ? 1 : -1,
      arc: 17 + random() * 24,
      wait: random() * 1.77,
    }))
    const point = new T.Vector3()
    const index = (n: number) => T.MathUtils.euclideanModulo(n, trips.length)
    function sample(time: number, out: T.Vector3, state?: ActorState) {
      const n = Math.floor((time - first) / period)
      const t = time - first - n * period
      const { spot, side, arc, wait } = trips[index(n)]
      const next = trips[index(n + 1)].spot
      const { site, origin, dock, distance, face } = spot
      const mount = 8.45 + wait
      const depart = mount + 1.03
      if (t < depart) {
        const back = mount - 3.55
        const u = smoothstep(t, 1.04, 3.96) - smoothstep(t, back, back + 2.95)
        point.copy(origin)
        point.x += spot.walkX * u
        point.z += spot.walkZ * u
        point.y = surface(site, point.x, point.z)!
        const sword = 1 - smoothstep(t, 0.05, 0.83) + smoothstep(t, mount, mount + 0.77)
        const lift = 1 - smoothstep(t, 0.18, 0.72) + smoothstep(t, mount + 0.35, depart)
        const bounce =
          Math.sin(Math.PI * clamp(t / 0.75, 0, 1)) +
          0.8 * Math.sin(Math.PI * clamp((t - mount - 0.2) / 0.83, 0, 1))
        world(site, point, out)
        if (state) {
          state.site = site
          state.sword = sword
          state.floor = out.y
          state.walk = Math.min(1, u * 7, (1 - u) * 7)
          state.stride = distance * 4.65 * (t < back ? u : 2 - u)
          state.gesture = (1 - state.walk) * (1 - sword) * (0.49 + 0.44 * Math.sin(3.4 * t + i))
          state.face = face + Math.PI * smoothstep(t, back - 1.04, back - 0.09)
        }
        out.y += 1.16 * lift + 0.24 * bounce
        return out
      }
      // Climb almost vertically to clear the parapet. The broad return arc
      // crosses the lake above roofs, then banks in and slows at the next stop.
      const f = (t - depart) / (period - depart)
      const u = smoothstep(f, 0.125, 0.875)
      const arch = Math.sin(Math.PI * f)
      const height = site === next.site ? 85 : 110
      out.lerpVectors(dock, next.dock, u)
      out.y += 1.16 + height * arch * arch + 28 * smoothstep(arch, 0.2, 0.55) * (1 - arch * arch)
      const outward = arch * arch * smoothstep(arch, 0.25, 0.86)
      out.x += side * (arc * outward + 3 * arch * (1 - arch)) * Math.cos(Math.PI * f)
      out.z += (69 + arc) * outward
      const cruising = smoothstep(arch, 0.26, 0.38)
      out.y += cruising * Math.max(0, flightFloor(out.x, out.z) + 9 - out.y)
      clearFerry(time, out, cruising)
      if (state) {
        state.sword = 1
        state.floor = f < 0.5 ? dock.y : next.dock.y
        state.stride = state.walk = state.gesture = 0
        const start = face + Math.PI
        state.face = start + angleDelta(start, next.face) * u
      }
      return out
    }
    return { period, first, sample }
  })
}
