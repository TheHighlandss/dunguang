import type { Site } from './valley.ts'

// The two side gates and the north gate face along the world's axes.
export const workshop = { x: 250, z: -1300, y: 178, width: 26, depth: 23, angle: 0 }
export const lecture = { x: 500, z: -1300, y: 202, width: 32, depth: 26, angle: 0 }
export const quarters = { x: 500, z: -1060, y: 164, width: 32, depth: 30, angle: 0 }
export const peakCourts = [
  { site: workshop, name: '百机堂', entry: 18 },
  { site: lecture, name: '传功堂', entry: 17 },
  { site: quarters, name: '弟子住所', entry: 27 },
]
export function onPeak(site: Site) {
  return site === workshop || site === lecture || site === quarters
}

export const pavingHeight = 0.28
// A second route winds down the wooded side of the gorge, west of the
// suspension bridge. Each cross-section has one height across the lane.
export const laneStart = lecture.z + lecture.depth
export const laneEnd = quarters.z - quarters.depth
export function laneCenter(z: number) {
  const t = (z - laneStart) / (laneEnd - laneStart)
  return lecture.x - 11 + 16.5 * t * t * (3 - 2*t)
    - (58 - 10 * Math.sin(4*Math.PI*t)) * Math.sin(Math.PI*t) ** 2
}
export function laneHeight(z: number) {
  const t = (z - laneStart) / (laneEnd - laneStart)
  const roll = (4.5 * Math.sin(4*Math.PI*t) + 2 * Math.cos(6*Math.PI*t)) * Math.sin(Math.PI*t) ** 2
  return pavingHeight + lecture.y + (quarters.y - lecture.y) * t*t*(3-2*t) + roll
}
export function laneWidth(z: number) {
  const slope = (laneCenter(z + .5) - laneCenter(z - .5))
  return 2.12 * Math.sqrt(1 + slope*slope) + 1.65 * Math.exp(-(((z + 1182) / 13) ** 2))
}
export function onLane(x: number, z: number, margin = 0) {
  return z >= laneStart && z <= laneEnd && Math.abs(x - laneCenter(z)) <= laneWidth(z) - .38 + margin
}
export const teaHouse = { x: laneCenter(-1182) - 12, y: laneHeight(-1182), z: -1182 }
export function inPavilion(x: number, z: number) {
  const u = x - teaHouse.x, v = Math.abs(z - teaHouse.z)
  if (u >= 3.8 && v < 1.47 && x <= laneCenter(z)) return true
  return Math.abs(u) < 3.92 && v < 2.59 && u*u + Math.max(0,v-1.6)**2 > 1.38**2
}

export const spans = [
  { from: workshop, to: lecture, east: true, cross: workshop.z + 13,
    start: workshop.x + workshop.width, end: lecture.x - lecture.width, sag: 10 },
  { from: lecture, to: quarters, east: false, cross: lecture.x + 25,
    start: lecture.z + lecture.depth, end: quarters.z - quarters.depth, sag: 12 },
]
export type Span = typeof spans[number]

export function spanAt(x: number, z: number, halfWidth = 2.85) {
  if (x < workshop.x + workshop.width || z > quarters.z - quarters.depth) return
  for (const span of spans) {
    const along = span.east ? x : z
    if (along >= span.start && along <= span.end && Math.abs((span.east ? z : x) - span.cross) <= halfWidth)
      return span
  }
}

export function spanHeight(span: Span, along: number) {
  const t = (along - span.start) / (span.end - span.start)
  return pavingHeight + span.from.y + (span.to.y - span.from.y) * t - 4 * span.sag * t * (1 - t)
}

// Openings are inset from the physical rails to leave room for the rider.
export function bridgeCourt(x: number, z: number) {
  const span = spanAt(x, z, 1.65)
  if (span) return (span.east ? x : z) < (span.start + span.end) / 2 ? span.from : span.to
}

export const houses = [
  [-20, -18], [-3, -20], [14, -18], [-20, 0], [13, 0], [-20, 18], [13, 18],
]
export const peakTrees = [
  [workshop, -20, 16, 10], [workshop, 20, -15, 12],
  [lecture, -24, -13, 14], [lecture, 24, -13, 12], [lecture, -21, 20, 10],
  [quarters, -10, 9, 10], [quarters, 22, 8, 12], [quarters, -11, -10, 9],
] as const

export function peakWall(site: Site, x: number, z: number) {
  if (site === quarters) return houses.some(([u, v]) => Math.abs(x - u) < 6.45 && Math.abs(z - v) < 4.85)
  if (site === workshop) return Math.abs(x) < 13.4 && z > -17.5 && z < .6
  return Math.abs(x) < 16 && z > -19.5 && z < -3.95
}

export function peakSurface(site: Site, x: number, z: number) {
  const u = Math.abs(x)
  if (u > site.width - .65 || Math.abs(z) > site.depth - .65) {
    const a = site.x + x, b = site.z + z
    const span = spanAt(a, b, 1.65)
    if (span) return spanHeight(span, span.east ? a : b) - site.y
    if (site !== workshop) {
      if (onLane(a, b)) return laneHeight(b) - site.y
      if (inPavilion(a,b)) return teaHouse.y + .145 - site.y
      const gate = site === lecture ? laneStart : laneEnd
      if (Math.abs(b-gate) < .66 && onLane(a,gate)) return pavingHeight
    }
    if (u > site.width || Math.abs(z) > site.depth) return null
    const gate = spans.some(s => (site === s.from || site === s.to) &&
      Math.abs((s.east ? b : a) - s.cross) <= 1.65 &&
      Math.abs((s.east ? a : b) - (site === s.from ? s.start : s.end)) < .66)
    return gate ? pavingHeight : null
  }
  if (peakWall(site, x, z)) return null
  for (const [plot, a, b] of peakTrees)
    if (plot === site && Math.max(Math.abs(a - x), Math.abs(b - z)) < 1.95) return null
  if (site === workshop) {
    if (Math.hypot(x + 11, z - 6) < 3.3 || Math.hypot(x - 12, z - 5.7) < 2.6) return null
    if (Math.abs(u - 18.3) < 2.75 && Math.abs(z + 6) < 3.25) return null
  }
  if (site === quarters) {
    if (Math.hypot(x + 3, z + 2) < 2.35) return null
    if (Math.abs(x + 20) < 5.85 && Math.abs(z - 9) < .88) return null
  }
  if (site === lecture) {
    if (Math.abs(u - 14) < .9 && Math.abs(z - 6) < .9) return null
    if (u < 17.6 && z <= 3 && z > -20.6) {
      if (z > 0 && u > 7.5) return null
      if (Math.abs(x + 2.7) < 2 && Math.abs(z + .86) < .87) return null
      if (Math.abs(u - 6) < .74 && Math.abs(z - .45) < .84) return null
      return pavingHeight + .2 * Math.min(7, 1 + Math.floor((3 - z) / .4))
    }
  }
  return pavingHeight
}

// Clearance includes the overhanging tiled eaves and courtyard maples.
export function peakClearance(site: Site, x: number, z: number) {
  const u = Math.abs(x)
  if (site === lecture && u < 21 && z < 4) return 27
  if (site === lecture && Math.abs(u - 14) < 1.6 && Math.abs(z - 6) < 2.6) return 11
  if (site === workshop && z < 3.6 && u < 22) return 20
  if (site === quarters && houses.some(([a, b]) => Math.abs(x - a) < 8.4 && Math.abs(z - b) < 6.5)) return 12
  for (const [plot, a, b, h] of peakTrees)
    if (plot === site && (x - a) ** 2 + (z - b) ** 2 < 6.5 ** 2) return h + 4
  return site === workshop ? 10 : 8
}
