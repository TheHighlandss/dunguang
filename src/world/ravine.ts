import { MathUtils } from 'three'

const { smoothstep, lerp } = MathUtils

// Local axes along the stream (positive upstream) and across it, in metres.
// The centreline runs straight under the arch before bending into the headpool.
export const ravine = { x: 540, z: -345, angle: Math.atan2(.6, .8) }
export const upstream = (x: number, z: number) => .8 * (x - ravine.x) - .6 * (z - ravine.z)
export const across = (x: number, z: number) => .6 * (x - ravine.x) + .8 * (z - ravine.z)
export const bankX = (s: number, v: number) => ravine.x + .8 * s + .6 * v
export const bankZ = (s: number, v: number) => ravine.z - .6 * s + .8 * v
export const spring = { s: 260, v: -123, height: 92 }
export const caveS = spring.s - 7
export const cave = { x: bankX(caveS, spring.v), z: bankZ(caveS, spring.v),
  y: 2.4, width: 3.6, depth: 5.2, angle: ravine.angle }
export const bough = { ...ravine, width: 1.65, depth: 8, y: 23.5 }
export const boughTop = (v: number) => bough.y - .0305 * v * v
export const ravineBank = { ...ravine, width: 240, depth: 180, y: 0 }

export function stream(s: number) {
  if (s < -340) return -59 + 72 * smoothstep(s, -552, -340)
  if (s < -190) return 13 - 55 * smoothstep(s, -340, -190)
  if (s < 35) return -42 + 42 * smoothstep(s, -190, -53)
  if (s < 113) return -49 * smoothstep(s, 35, 113)
  if (s < 148) return -49 + 9 * smoothstep(s, 113, 148)
  return -40 + (spring.v + 40) * smoothstep(s, 148, 232)
}

// Both banks bend away from the aerial roots. The east bank continues
// around the widening pool to a view of the waterfall.
export function ravineTrail(s: number, side: number) {
  const roots = 1 - smoothstep(Math.abs(s), 8, 37)
  const shore = 22.8 + 1.8 * Math.sin(s * .067) + 19 * smoothstep(s, 185, 228)
  return stream(s) + side * lerp(shore, side > 0 ? 37 : 34, roots)
}

// Stone tops and the walking surface share the same stream coordinates.
const stride = 1.6
export const ravineSteps = Array.from({ length: 19 }, (_, i) => {
  const v = (i - 9) * stride
  return {
    s: 26 + .62 * Math.sin(v * .27), v,
    y: .44 + .99 * smoothstep(Math.abs(v), 3.2, 14.4),
    width: 1.36 + .12 * Math.sin(i * 4.1), depth: .98 + .06 * Math.cos(i * 2.3),
  }
})

export function steppingStone(s: number, v: number) {
  if (Math.abs(s - 26) > 2.2 || Math.abs(v) > 15.2) return
  const step = ravineSteps[Math.round(v / stride) + 9]
  if (step && Math.abs(s - step.s) <= step.width - .36) return step.y
}

// Trunks are registered once with the visible trees. Keep only cells close
// to the stream and duplicate boundary entries so each probe reads one bin.
type Trunk = { s: number, v: number, radius: number, height: number }
const trunks = new Map<number, Trunk[]>()
const cell = (n: number) => Math.floor(n / 8)
export function clearRavineTrunks() {
  trunks.clear()
}

export function registerRavineTrunk(x: number, z: number, radius: number, height: number) {
  const s = upstream(x, z), v = across(x, z)
  if (s < -205 || s > 257 || Math.abs(v - stream(s)) > 87) return
  const trunk = { s, v, radius, height }
  const pad = radius + .6
  for (let i = cell(s - pad); i <= cell(s + pad); i++)
    for (let j = cell(v - pad); j <= cell(v + pad); j++) {
      const key = i + 128 * j
      const bin = trunks.get(key)
      if (bin) bin.push(trunk)
      else trunks.set(key, [trunk])
    }
}

export function ravineObstacle(s: number, v: number, above = 0, margin = .5) {
  const d = Math.abs(v)
  if (Math.abs(s) < 16 && d > 11) {
    if (above < 78 && s * s + (v - 25) ** 2 < (9 + margin) ** 2) return true
    if (d < 30 && Math.abs(s) < Math.max(4.6, (d - 13) * .92) + margin && above < 30 - d) return true
  }
  if (above < 7 && (s - 78) ** 2 + (v - stream(78) - 15) ** 2 < (.85 + margin) ** 2) return true
  const bin = trunks.get(cell(s) + 128 * cell(v))
  if (bin) for (const tree of bin) {
    if (above < tree.height && (s - tree.s) ** 2 + (v - tree.v) ** 2 < (tree.radius + margin) ** 2) return true
  }
  return false
}

export function woodland(x: number, z: number) {
  const r2 = ((x - 555) / 287) ** 2 + ((z + 321) / 316) ** 2
  if (r2 > 1.46) return 0
  return 1 - smoothstep(r2 + .13 * Math.sin(x * .041 + z * .023) + .08 * Math.sin(z * .062), .56, 1.22)
}
export function wooded(x: number, z: number) {
  return woodland(x, z) > .34
}

export function ravineHeight(x: number, z: number, h: number, a: number, b: number, c: number) {
  const s = upstream(x, z), v = across(x, z)
  if (s < -600 || s > 478) return h
  const bend = stream(s)
  const d = Math.abs(v - bend)
  const basin = Math.hypot((x - 555) / 284, (z + 321) / 302)
  const neck = 1 - smoothstep(d, 20, 65 + 14 * b)
  const forest = 1 - smoothstep(basin + .052 * b, .73, 1.16)
  const weight = Math.max(forest, neck) * smoothstep(s, -600, -548) * (1 - smoothstep(s, 410, 478))
  if (!weight) return h
  const pool = 21 * smoothstep(s, 191, 232)
  const width = 12 + 3 * a + 1.2 * c + pool + 4 * smoothstep(-s, 140, 411)
  const edge = d - width
  const shale = smoothstep(edge + 6 * c, 8, 95) * (29 + 22 * b + 13 * a + 7 * c)
  const rim = (78 + 45 * a + 42 * b + 16 * c) * smoothstep(edge, 72, 185)
  const bank = 1.5 + shale + rim + smoothstep(edge, 2, 27) * (3 + 3 * b + 1.4 * c)
  let bed = lerp(-5 + a, bank, smoothstep(edge, -5.4, 2))
  if (s > 215) {
    const lip = s - spring.s
    const flank = smoothstep(d, 10, 39)
    const slope = smoothstep(lip + flank * (14 + 9 * b + 8 * c), -5, 1)
    // The upper stream meanders inside the water mesh. Both edges and its
    // upstream end must meet dry rock even at the coarsest terrain detail.
    const turn = smoothstep(lip, 1, 27)
    const offset = Math.abs(v - spring.v + turn * (3 * Math.sin(lip * .086) + b))
    const shore = smoothstep(offset + turn * (1 + c), 6.7, 16)
    const shelf = spring.height - 1.8 + shore * (10 + 4 * c) + flank * (49 + 19 * b + 9 * c)
      + 33 * smoothstep(lip + 5 * b, 76, 111)
    bed = lerp(bed, shelf, slope)
    // The water veil is in front of a dry, recessed shelf. The rock roof
    // is a separate mesh because the terrain only has one height per point.
    const recess = smoothstep(s, 241, 245) * (1 - smoothstep(s, 261, 264)) * (1 - smoothstep(d, 10, 14))
    bed = lerp(bed, cave.y, recess)
  }
  return lerp(h, bed, weight)
}

// Separate the two flight corridors like a bridge. The roots themselves
// curve down into the banks, leaving the middle open for low flight.
export function overhang(x: number, z: number) {
  if (Math.abs(x - cave.x) < 26 && Math.abs(z - cave.z) < 26) {
    const s = upstream(x,z)
    if (s >= 246 && s < 261 && Math.abs(across(x,z) - spring.v) < 12) return 15
  }
  if (Math.abs(x - ravine.x) > 28 || Math.abs(z - ravine.z) > 28) return
  const v = across(x, z)
  if (Math.abs(v) <= 24 && Math.abs(upstream(x, z)) < 4.5) return boughTop(v) - 2.5
}

export function ravineFloor(x: number, z: number) {
  const s = upstream(x, z), v = across(x, z)
  if (s > spring.s - 5 && s < spring.s + 116) {
    const dist = Math.abs(v - spring.v)
    if (s < spring.s + 18 && dist > 6.5 && dist < 20) return spring.height + 9
    if (dist < 12 && s > spring.s) return spring.height + (s > spring.s + 73 ? 5 : 2)
  }
  if (s > 246 && s <= spring.s) {
    const side = Math.abs(v - spring.v)
    if (side > 7 && side < 13) return 21
    if ((s - caveS - 1.95)**2 + (v - spring.v)**2 < 1.26**2) return cave.y + 3.7
  }
  if (Math.abs(s) < 9 && Math.abs(v - 25) < 9 && s * s + (v - 25) ** 2 < 7.2 ** 2) return 88
  return 0
}
