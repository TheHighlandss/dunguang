import * as T from 'three'
import { ChunkStream } from '../core/chunks.ts'
import { abode, abodeRoof, cragAt, eastPeakCover, openLedge } from './sky-crags.ts'
import { sun } from './environment/sun.ts'
import { onPeak, peakClearance, peakCourts, spanAt, spanHeight, lecture, quarters, workshop,
  laneCenter, laneStart, laneEnd, laneWidth, laneHeight, onLane, teaHouse } from './peaks.ts'
import { across, bankX, bankZ, overhang, ravineFloor, ravineHeight, ravineObstacle,
  steppingStone, stream, upstream } from './ravine.ts'
import { gardenPathEnd, gardenPathRise, gardenPathWidth, gardenPathX } from './garden-path.ts'

export { sun }

export const boundary = 1220
// Four 208 m terrain tiles north. Keep the grid phase under all existing
// buildings and docks while reusing the same number of terrain samples.
export const basinZ = -832
export const ceiling = 430
export const start = new T.Vector3(0, 32, 246)
// The lip sits on a terrain grid row so the last running step meets the edge.
export const cliff = new T.Vector3(0, 40, 279.5)
export const gate = new T.Vector3(cliff.x, cliff.y, cliff.z + 13.4)
export const archZ = cliff.z + 22
export const gateTrees = [
  // x, distance inland, height, foliage
  [-11.7, 4.5, 12.2, 0xc84116], [-13.5, 2.1, 9.3, 0xf38a22],
  [9.7, 9.3, 11.8, 0xe88619], [15, 12.8, 8.9, 0xad3614],
  [-9.7, 16.6, 11.8, 0xd4661a], [-13.2, 18, 9.6, 0xa52e16],
  [-10.8, 26, 13.9, 0xffac2d], [9.8, 25, 11.8, 0xb53412],
  [-5.3, 32.4, 12.6, 0xef8b1a], [4.6, 33.1, 11.5, 0xbd431a],
]
export const trailLights = [[-2.35, 1.45], [2.35, 1.45], [7.35, 3.1], [14.6, 3.7], [-3.35, 15.4], [3.35, 15.4]]
export function underArch(x: number, z: number) {
  return Math.abs(z - archZ) < 2.9 && Math.abs(x) < 8.6
}
export function gateObstacle(x: number, z: number) {
  if (besideStele(x, z, 0.33)) return true
  if (Math.abs(z - archZ) < 0.93 && Math.min(Math.abs(Math.abs(x) - 3.36), Math.abs(Math.abs(x) - 6.8)) < 0.81)
    return true
  const back = z - cliff.z
  if (back < 1.26 && Math.abs(x) > 3.26 && Math.abs(x) < 15.65) return true
  return gateTrees.some(([u, v]) => (u - x) ** 2 + (v - back) ** 2 < 0.72 ** 2)
    || trailLights.some(([u, v]) => Math.max(Math.abs(u - x), Math.abs(v - back)) < 0.56)
}
export const stele = { x: -4.86, z: cliff.z + 4.6, angle: 0.29, height: 6.91 }
function monumentHeight(x: number, z: number, margin: number) {
  const dx = x - stele.x, dz = z - stele.z
  if (Math.abs(dx) > 3.1 + margin || Math.abs(dz) > 3.1 + margin) return 0
  const c = Math.cos(stele.angle), s = Math.sin(stele.angle)
  const xLocal = Math.abs(dx * c - dz * s), zLocal = dx * s + dz * c
  if (xLocal < 1.51 + margin && Math.abs(zLocal) < 0.69 + margin) return stele.height
  if (xLocal < 1.78 + margin && Math.abs(zLocal) < 1.69 + margin) return 1.53
  if (xLocal < 0.54 + margin && zLocal > 0 && zLocal < 2.81 + margin) return 1.73
  return 0
}
export function besideStele(x: number, z: number, margin: number) {
  return monumentHeight(x, z, margin) > 0
}

// The lip stays straight for the last few strides. The trail widens inland
// around the stone and meets the existing path to the ferry on the east.
export function atGate(x: number, z: number) {
  const back = z - cliff.z
  return back >= 0 && back <= 32 && x >= -17 && x < 19 &&
    (x + 0.7) ** 2 + (back - 13) ** 2 * 0.69 < 19 ** 2
}
export const assembly = { x: -490, z: -690, y: 132, width: 31, depth: 30, angle: 0.8 }
export type Site = typeof assembly
export const herbs = { x: -655, z: -1320, y: 18, width: 21, depth: 19, angle: 0.57 }
export const mainHall = { x: -158, z: -498, y: 110, width: 81, depth: 69, angle: 0.36 }
// The approach is on the open, eastern side of the tree. The crown and
// the rim use the same centre so the whole plateau is walkable.
export const glade = { x: -92, z: -1848, y: 236, width: 155, depth: 128, angle: 0 }
export const ancientTree = { x: glade.x - 40, z: glade.z - 6, radius: 38 }
export const flowerPatch = { x: glade.x - 8, z: glade.z + 27 }
export const falls = { x: -884, z: -117, y: 128 }
export function gladeRadius(x: number, z: number) {
  const u = (x - ancientTree.x) / glade.width, v = (z - ancientTree.z) / glade.depth
  const r = Math.hypot(u + 0.21 * v + 0.105 * Math.sin(v * 4), v + 0.106 * Math.sin(u * 5.5))
  return r + 0.094 * noise(x * 0.016, z * 0.016) + 0.027 * noise(x * 0.048, z * 0.048)
}
// The grassy reception area is contiguous with the starting cliff.
export const meadow = { x: 53, y: cliff.y, z: 302, width: 38, depth: 34, angle: 0 }
const terraces = [meadow, assembly, herbs, mainHall, glade, ...peakCourts.map(c => c.site)]
export function fieldPoint(x: number, z: number, out: T.Vector3, site = meadow) {
  out.x = site.x + x
  out.z = site.z + z
  out.y = ground(out.x, out.z)
  return out
}

export const bridge = { west: 72, east: 158, z: 8, y: 64 }

// The sanctuary sits on a shoulder of the massif. A roof, when present,
// shares its summit coordinates with the rock and the flight envelope.
// x, z, radii, height, optional pavilion scale and number of eaves.
const sanctuary = [
  [-273, -632, 96, 83, 347, 1.67, 2],
  [-310, -612, 51, 52, 361, 1.03, 3],
  [-235, -631, 62, 54, 328],
  [-243, -580, 51, 46, 271],
  [-259, -556, 16, 23, 235],
  [-213, -588, 25, 32, 217],
  [-286, -555, 42, 55, 233, 0.82, 1],
  [-349, -544, 68, 60, 255, 1.24, 2],
  [-389, -506, 53, 45, 248, 0.87, 3],
  [-394, -468, 30, 31, 194],
  [-142, -647, 67, 61, 288, 1.35, 2],
  [-120, -598, 22, 19, 202],
  [-77, -634, 46, 41, 233],
  [-42, -561, 23, 21, 168],
  [-32, -602, 48, 43, 215, 0.84, 2],
  [-2, -637, 38, 33, 171],
  [-263, -467, 36, 41, 184, 0.86, 2],
  [-293, -436, 29, 30, 141],
  [-241, -389, 34, 37, 121, 1.07, 1],
  [-292, -335, 29, 24, 162, 0.7, 2],
  [-236, -319, 21, 19, 97],
  [-26, -490, 40, 38, 143, 1.08, 1],
  [18, -468, 28, 24, 129, 0.69, 2],
  [8, -417, 19, 24, 104],
  [53, -537, 30, 32, 185],
  [31, -375, 18, 17, 112],
  [-65, -432, 31, 29, 91],
  [-194, -392, 26, 31, 85],
] as const

// A zero-length ridge is an open, square lookout. The older pagodas have
// no ridge parameter and keep their enclosed, latticed upper floors.
export type HallPlot = [x: number, z: number, base: number, scale: number, levels: number, ridge?: number]
export const halls: HallPlot[] = [
  [-158, 92, 94, 0.83, 3],
  [-47, 3, 75, 0.68, 2],
  [-132, -19, 129, 0.81, 2],
  [bridge.west, bridge.z, bridge.y, 0.98, 3],
  [bridge.east, bridge.z, bridge.y, 0.84, 2],
  [129, -153, 103, 1.32, 3],
  [203, -37, 73, 0.74, 1],
  [184, -184, 91, 0.7, 2],
  [-281, -242, 119, 1.25, 5],
  [327, 245, 53, 1.06, 2],
  [-265, -1460, 115, 1.05, 2],
  [-81, -195, 154, 0.82, 3],
  [68, -227, 121, 0.77, 2],
  [-632, -367, 163, 0.96, 3],
  [42, -1173, 146, 1.06, 3],
  [942, -433, 253, 0.8, 2],
  ...sanctuary.flatMap<HallPlot>(peak => {
    if (peak.length === 5) return []
    const [x, z, , , y, s, levels] = peak
    return [[x, z, y, s, levels, s > 1.1 ? 3.5 : 0]]
  }),
]
export function nearBridge(x: number, z: number) {
  return x >= bridge.west && x <= bridge.east && Math.abs(z - bridge.z) < 4.6
}
export function deckHeight(x: number) {
  const t = T.MathUtils.clamp((x - bridge.west - 13) / (bridge.east - bridge.west - 26), 0, 1)
  return bridge.y + 0.85 - 26 * t * (1 - t)
}

// Bridges have two valid flight corridors. A terrain height alone would
// seal off the ravine below the planks.
export function bridgeDeck(x: number, z: number) {
  if (nearBridge(x, z)) return deckHeight(x)
  const overhead = overhang(x, z)
  if (overhead !== undefined) return overhead
  const span = spanAt(x, z, 3.25)
  return span && spanHeight(span, span.east ? x : z)
}

function terraceEdge(site: Site, x: number, z: number) {
  const dx = x - site.x,
    dz = z - site.z,
    c = Math.cos(site.angle),
    s = Math.sin(site.angle)
  return Math.max(Math.abs(dx * c - dz * s) - site.width, Math.abs(dx * s + dz * c) - site.depth)
}

export function courtyard(x: number, z: number, margin = 0) {
  if (onLane(x, z, margin + 2.6) || Math.max(Math.abs(x - teaHouse.x), Math.abs(z - teaHouse.z)) < 6 + margin) return true
  // Low shrubs at the rim would obscure the entire sea at walking height.
  const east = x - ancientTree.x
  if (east > 74 && east < 240 && Math.abs(z - ancientTree.z + .24 * east) < 86) return true
  if (x >= -6 && x < 24 && z > 277 && z < 294) return true
  if (x > 14 && x < 83 && z > 247 && z < 270) return true
  const dx = x - mainHall.x,
    dz = z - mainHall.z
  const u = dx * Math.cos(mainHall.angle) - dz * Math.sin(mainHall.angle)
  const v = dx * Math.sin(mainHall.angle) + dz * Math.cos(mainHall.angle)
  if (Math.abs(u) < 36 && v > 65 && v < 96) return true
  // Allow small stands of maple behind and beside the receiving pier.
  if (
    x > 17 &&
    x < 94 &&
    z > 273 &&
    z < 342 &&
    (x > 83 || (x > 68 && z < 283) || z > 331 || (x < 37 && z > 303))
  )
    return false
  if (x < falls.x && x > falls.x - 162 && Math.abs(z - falls.z) < 23) return true
  return terraces.some((site) => site === glade
    ? Math.abs(x - ancientTree.x) < 236 && Math.abs(z - ancientTree.z) < 200 &&
      gladeRadius(x, z) < 0.995 + margin / glade.depth
    : terraceEdge(site, x, z) < margin)
}
let seed = 137
export function random() {
  seed = (seed * 16807) % 2147483647
  return seed / 2147483647
}
const noiseTable = Float32Array.from({ length: 65536 }, () => random() * 2 - 1)
const value = (x: number, z: number) => noiseTable[(x & 255) + ((z & 255) << 8)]
const smooth = (x: number) => x * x * (3 - 2 * x)
const mix = (a: number, b: number, f: number) => a + (b - a) * f
export function noise(x: number, z: number) {
  const i = Math.floor(x),
    j = Math.floor(z),
    u = smooth(x - i),
    v = smooth(z - j)
  return mix(mix(value(i, j), value(i + 1, j), u), mix(value(i, j + 1), value(i + 1, j + 1), u), v)
}
const falloff = (x: number, z: number) => Math.max(0, 1 - x * x - z * z)
const crags = [
  [-185, 12, 136, 157, 163],
  [-270, -96, 129, 147, 228],
  [-346, 128, 153, 217, 204],
  [-92, -214, 81, 113, 169],
  [-152, -249, 95, 98, 214],
  [-227, -308, 121, 161, 101],
  [230, 35, 97, 133, 163],
  [321, -56, 136, 206, 247],
  [122, -182, 84, 147, 117],
  [106, 138, 62, 60, 43],
  [135, 191, 73, 75, 69],
  [-90, 206, 64, 85, 48],
  [-54, 110, 50, 73, 22],
  [-110, 84, 65, 66, 56],
  [49, -83, 36, 52, 19],
  [64, 359, 104, 88, 86],
  [224, 387, 172, 149, 160],
  [-69, 511, 120, 118, 142],
  [-324, 377, 137, 145, 174],
  [471, 202, 127, 158, 186],
  [478, -255, 113, 161, 201],
  [26, -471, 140, 146, 125],
]
// Narrow, stepped outcrops break up the rounder slopes of the basin.
const needles = [
  // Split the tributaries at the entrance to the eastern pass.
  [-151, 149, 35, 27, 113],
  [197, 169, 27, 24, 99],
  [247, 221, 31, 24, 91],
  [415, -6, 32, 42, 146],
  [487, 45, 58, 42, 178],
  [473, -140, 48, 49, 275],
  [436, -304, 38, 46, 297],
  [-172, 45, 33, 29, 176],
  [-144, 28, 20, 25, 155],
  [-113, -51, 28, 31, 151],
  [-72, -90, 23, 28, 115],
  [-53, -12, 19, 23, 99],
  [-71, -15, 16, 21, 84],
  [-40, -23, 13, 17, 57],
  [-45, 17, 18, 19, 44],
  [-178, 107, 25, 26, 123],
  [-92, -221, 26, 37, 207],
  [-144, -263, 23, 32, 234],
  [-49, -308, 19, 27, 138],
  [64, -239, 22, 23, 139],
  [109, -187, 32, 31, 162],
  [86, -178, 20, 21, 116],
  [149, -191, 25, 24, 144],
  [188, -116, 27, 25, 163],
  [213, -38, 27, 31, 175],
  [182, 38, 21, 30, 121],
  [261, 53, 41, 33, 204],
  [73, 6, 23, 23, 69],
  [159, 9, 24, 22, 68],
  [92, 51, 18, 23, 43],
  [57, 23, 14, 15, 32],
  [142, 31, 21, 21, 41],
  [63, -6, 23, 16, 39],
  [109, 67, 24, 30, 41],
  [127, 143, 22, 32, 53],
  [125, 47, 13, 15, 39],
  [-120, 183, 20, 21, 65],
  [355, -225, 31, 27, 187],
  [-350, -66, 28, 32, 245],
  [-270, 134, 24, 26, 188],
  [-290, 310, 28, 27, 133],
  [105, 306, 21, 32, 76],
  [24, 347, 31, 33, 81],
  [210, 381, 25, 31, 141],
  [-98, 478, 36, 32, 167],
]
const gladeSpurs = [
  [211, -1602, 114, 116, 376],
  [272, -1610, 94, 108, 355],
  [315, -1667, 99, 113, 388],
  [369, -1698, 84, 91, 359],
  [411, -1744, 62, 74, 345],
] as const
// Beyond the inhabited valley, the silhouette and the low flight paths
// change together. Water is always at sea level except above the falls.
function outerRange(x: number, z: number, h: number, u: number, v: number, a: number, b: number, c: number) {
  const { smoothstep } = T.MathUtils
  if (z < -570) {
    const spine = Math.abs(v + 937 + 74 * Math.sin(u * 0.006) + 37 * b)
    const crest = Math.max(0, 1 - spine / 336)
    const flutes = 1 - Math.abs(noise(u * 0.012 + v * 0.004, v * 0.003))
    const crags = Math.abs(noise(x * 0.04 + z * 0.024, z * 0.017))
    const snow = 72 + crest * (186 + 96 * flutes + 58 * a - 27 * crags) + 25 * c + 43 * b
    h = mix(h, snow, smoothstep(-z, 570, 825))
    if (z < -1050) {
      // Beyond the first saddle, follow a braided meltwater gorge between
      // pine terraces. A second corrugated ridge closes the northern rim.
      const pass = u - 83 * Math.sin(v * .012) - 118
      const bend = v + 1490 - 116 * Math.sin(u * .005) + 24 * a
      const ravine = Math.min(Math.abs(bend), Math.abs(pass) + .43 * Math.max(0, -v - 1420))
      const bank = smoothstep(ravine + 9 * c, 22, 119)
      const rim = smoothstep(-v + 47 * b, 1585, 1960)
      const spur = 102 + 67 * flutes + 55 * a + 35 * b + 14 * c
      const valley = -11 + 5 * b + bank * (spur + 52 * smoothstep(ravine, 150, 252))
      const back = 189 + 117 * flutes + 39 * a + 38 * b + 25 * c - 38 * crags
      h = mix(h, mix(valley, back, rim), smoothstep(-z, 1050, 1260))
    }
  }
  if (x < -365) {
    // A long, partly flooded gorge with stepped sandstone walls.
    const bend = -694 + 111 * Math.sin(v * 0.006) + 27 * b
    const channel = Math.abs(u - bend)
    const pool = Math.hypot((x + 788) * 0.61, z - falls.z)
    const d = Math.min(channel, pool - 23) + 7 * c
    const rock = 18 + 67 * smoothstep(d, 49, 72) + 93 * smoothstep(d, 95, 124)
      + 38 * a + 21 * b + 8 * c + 63 * smoothstep(d, 150, 205)
    const gorge = mix(-14, rock, smoothstep(d, 27, 58))
    h = mix(h, gorge, (1 - smoothstep(d, 172, 270)) * (1 - smoothstep(Math.abs(z), 500, 772)))
    const dx = x - falls.x, dz = Math.abs(z - falls.z)
    const lip = 1 - smoothstep(dx + smoothstep(dz, 11, 25) * (8 * b + 11 * c), 0, 6.5)
    const shelf = falls.y - 2 + 28 * smoothstep(dz + 4 * c, 12, 28) + 16 * smoothstep(-dx, 116, 158)
    h = mix(h, mix(-11, shelf, lip), (1 - smoothstep(Math.abs(dx + 42), 95, 139)) * (1 - smoothstep(dz, 31, 70)))
  }
  if (z > 336) h = Math.max(h, -8 + smoothstep(z, 336, 461) * (119 + 64 * a + 46 * b + 8 * c))
  if (x > 464) {
    // Isolated pillars break through a broad sea of clouds east of the rim.
    const density = noise(u * 0.008, v * 0.007)
    const pillars = 26 + 39 * b + 16 * c + 236 * smoothstep(density + 0.14 * b, 0.21, 0.62)
    const east = smoothstep(x, 464, 630) * (1 - smoothstep(Math.abs(z + 197), 408, 603))
    h = mix(h, pillars, east)
  }
  if (z < -555) {
    // The pass winds around the high ridge. Two side valleys descend to the
    // council terrace and the sheltered herb beds on the far side.
    const pass = Math.abs(x + 203 + 78 * Math.sin((z + 1000) * .009) + 13 * b)
    const notch = smoothstep(-z, 691, 804) * (1 - smoothstep(-z, 1155, 1285))
    h = mix(h, Math.min(h, 108 + 18 * b + 9 * c + 34 * a), notch * (1 - smoothstep(pass, 29, 125)))
    const council = Math.hypot((x - assembly.x) / 158, (z - assembly.z) / 132)
    const knob = smoothstep(council + .09 * b, .25, .77)
    h = mix(h, assembly.y - knob * (72 + 23 * a + 24 * b + 11 * c), 1 - smoothstep(council, .6, 1))
    const garden = Math.hypot((x - herbs.x) / 165, (z - herbs.z) / 145)
    const foothills = smoothstep(garden, .22, .86)
    h = mix(h, herbs.y + foothills * (38 + 26 * a + 18 * b + 6 * c), 1 - smoothstep(garden, .54, 1.15))
  }
  if (z < -1420) {
    const dx = x - ancientTree.x, dz = z - ancientTree.z
    // A horseshoe cirque. The long southern lip blocks the line of sight
    // from the school. The opening fans out towards the uninhabited NE.
    const back = smoothstep(-dx + .22 * dz, -20, 135)
    const north = smoothstep(-dz - .33 * dx, 44, 114)
    const bank = smoothstep(dz - .14 * dx - 16 * a, 54, 174)
    const wall = Math.max(back, north, bank)
    const shoulder = Math.hypot((dx - 36) / 468, dz / 332)
    const rise = 288 + 26 * a + 24 * b + 14 * c + 25 * bank
    const shelf = mix(44 + 26 * a + 12 * b, Math.max(h, rise), wall)
    const mouth = smoothstep(dx, 80, 219) * (1 - smoothstep(dx, 496, 755)) *
      (1 - smoothstep(Math.abs(dz + .24 * dx), 152, 262))
    h = mix(h, 47 + 24 * b + 18 * a + 15 * c, mouth)
    h = mix(h, shelf, 1 - smoothstep(shoulder, .72, 1.05))
    if (Math.abs(dx) < 535 && dz > 58 && dz < 325) {
      const cut = dz - 207 - .16 * dx - 18 * a - 11 * c
      const ridge = Math.hypot((dx - 54) / 445, cut / 90)
      const fold = Math.abs(noise(u * .032, v * .008))
      h = Math.max(h, mix(361 + 38 * b - 49 * fold + 14 * c, -16, smoothstep(ridge, .4, 1)))
    }
    // Turn the southern ridge up towards the hanging islands. The high
    // path to the nursery passes behind it, leaving the NE cloud sea open.
    if (x > 80 && x < 525 && dz > -30 && dz < 440) {
      const cut = Math.abs(noise(u * .031, v * .014))
      const rough = 15 * b + 16 * c - 26 * cut
      for (const [px, pz, w, d, height] of gladeSpurs) {
        const r = Math.hypot((x - px + 14 * a + 7 * c) / w, (z - pz + 9 * b + 6 * c) / d)
        if (r < 1) h = Math.max(h, mix(height + rough - 88 * r, -12, smoothstep(r, .26, 1)))
      }
    }
    // Sparse pinnacles show through the far side of the cloud bank.
    if (dx > 260 && dx < 801 && dz < 144) {
      const split = Math.abs(noise(u * .014, v * .009))
      const spur = smoothstep(split + .21 * a, .47, .71)
      const tips = smoothstep(dx, 260, 340) * (1 - smoothstep(dz, 70, 144))
      h = Math.max(h, mix(-20, 34 + spur * (206 + 46 * b + 18 * c), tips * mouth))
    }
  }
  return h
}

function elevation(x: number, z: number) {
  const distance = Math.hypot(x, z)
  const a = noise(x * 0.008, z * 0.008),
    b = noise(x * 0.014 + 33, z * 0.014)
  const c = noise(x * 0.046, z * 0.046),
    f = noise(x * 0.112, z * 0.112)
  const u = x + a * 23 + c * 4 + f * 1.8,
    v = z + b * 25 + noise(x * 0.04 + 9, z * 0.037) * 5
  let h = 0
  if (distance < 722) for (const [px, pz, rx, rz, height] of crags) {
    if (Math.abs(u - px) > rx) continue
    const d = falloff((u - px) / rx, (v - pz) / rz)
    h = Math.max(h, height * Math.pow(d, 0.82))
  }
  const ridge = T.MathUtils.smoothstep(distance, 305, 812)
  const roughness = 1 - Math.abs(noise(u * 0.012, v * 0.008))
  h += ridge * (59 + 100 * roughness + 64 * a + 59 * b)
  const erosion = noise(u * 0.029, v * 0.024)
  h =
    h * (0.78 + 0.14 * a + 0.21 * roughness + 0.15 * erosion) +
    Math.min(1, h / 54) * (10 * c + 6 * f + 3 * noise(x * 0.226, z * 0.226))
  h += 10 * a + 7 * b + 2 * c + 0.95 * f - 12
  if (distance > 365) h = outerRange(x, z, h, u, v, a, b, c)
  if (distance < 752) for (const [px, pz, rx, rz, top] of needles) {
    if (Math.abs(x - px) > rx * 1.11 + 7 || Math.abs(z - pz) > rz * 1.11 + 8) continue
    const dx = (x - px + 5 * c + 2 * f) / rx,
      dz = (z - pz + 4 * b + 4 * f) / rz
    const shoulder = T.MathUtils.smoothstep(dx * dx + dz * dz, 0.12, 1.22)
    // Let the foot of the rock continue below the lake surface.
    if (shoulder < 1) h = Math.max(h, mix(top + 12 * c + 8 * f, -12, shoulder ** 1.4))
  }
  if (x > -510 && x < 150 && z > -780 && z < -270) {
    // Open a saddle between the northern snow line and the temple. Broken
    // shelves leave room for trees above the long, fluted cliff faces.
    const basin = Math.max(Math.abs(x + 180) / 330, Math.abs(z + 525) / 255, (z + 495) / 120)
    const foot = 28 + 19 * a + 15 * b + 6 * c + 74 * T.MathUtils.smoothstep(-z, 515, 701)
    h = mix(Math.min(h, foot), h, T.MathUtils.smoothstep(basin, 0.59, 1))
    const u = x + c * 8 + 3.1 * f, v = z + 5 * b + 4 * f
    const fissure = Math.abs(noise(x * 0.082 + z * 0.03, z * 0.042))
    for (const [px, pz, rx, rz, top] of sanctuary) {
      if (Math.abs(u - px) > rx * 1.5 || Math.abs(v - pz) > rz * 1.5) continue
      const r = Math.hypot((u - px) / rx, (v - pz) / rz) * (0.94 + 0.22 * fissure)
      const drop = 0.18 * T.MathUtils.smoothstep(r, 0.32, 0.57)
        + 0.59 * T.MathUtils.smoothstep(r, 0.6, 0.89)
        + 0.23 * T.MathUtils.smoothstep(r, 0.87, 1.4)
      h = Math.max(h, mix(top + 11 * c + 6 * f, -12, drop))
    }
  }
  // Build the long southern shoulder before carving the stream below it.
  // Only the room and the walkable lawn are level. Outside them the rock
  // folds run down past both sides of the door and on into the foothills.
  const cover = eastPeakCover(x, z)
  if (cover > 0) {
    const { smoothstep } = T.MathUtils
    const dx = x - abode.x, dz = z - abode.z
    const side = dx + 11 * b + .25 * dz
    const spine = Math.hypot((side - 12) / 168, (dz + 84 + 9 * a) / 119)
    const crown = 392 - 101 * spine + 16 * c + 6 * f + 14 * b
    const bend = smoothstep(Math.abs(dx), 12, 70) * (14 * b + 18 * Math.sin(side * .061))
    const rise = smoothstep(-dz + .14 * dx + 6 * c + bend, 1, 61)
    const rib = 29 * Math.cos(.048 * side + a) + 18 * b + 9 * c + 4 * f
    const shoulder = abode.y + 12 + rib - .0029 * side * side - 164 * smoothstep(dz + 10 * b, 10, 153)
    const ledge = 16 * Math.sin(.071 * dx + .035 * dz) + 11 * b
    const slope = mix(shoulder, crown, rise)
      + smoothstep(Math.abs(dz - 5), 34, 72) * 5.2 * Math.sin(.156 * dz + .074 * ledge)
    const room = Math.max(Math.abs(dx) - 14, Math.abs(dz + 7) - 14)
    const lawn = Math.hypot(dx, (dz - 23) * 1.38) - 28
    const grade = smoothstep(Math.min(room, lawn), 0, 40 + 10 * b + 5 * c)
    const back = smoothstep(-dz, 21, 43 + 3 * b)
    h = mix(h, mix(abode.y - .05, slope, Math.max(grade, back)), cover)
  }
  if (x > 0 && x < 1040 && z > -910 && z < 200) h = ravineHeight(x, z, h, a, b, c)
  // Fractured crags under the three eastern courts. Keep the saddle
  // below each span open, blending the talus into the existing hillside.
  if (x > workshop.x - 168 && x < lecture.x + 168 && z > lecture.z - 164 && z < quarters.z + 164) {
    const side = Math.max(workshop.x - x, x - lecture.x, lecture.z - z, z - quarters.z)
    const trough = 33 + 27 * a + 21 * b + 12 * c
    h = mix(Math.min(h, trough), h, T.MathUtils.smoothstep(side, 40, 162))
    for (const { site } of peakCourts) {
      const dx = Math.abs(x - site.x + 6 * c + 2 * f)
      const dz = Math.abs(z - site.z + 5 * b + 3 * f)
      const r = Math.hypot(dx / site.width, dz / site.depth)
      if (r >= 2.75) continue
      const shoulder = T.MathUtils.smoothstep(r, .99, 1.46)
      const drop = T.MathUtils.smoothstep(r + .17 * f + .14 * c, 1.33, 2.37)
      const top = site.y - 3 + 9 * c + 6 * f
      h = Math.max(h, top - shoulder * 24 - drop * (top - 64) - 62 * T.MathUtils.smoothstep(r, 1.95, 2.75))
    }
  }
  for (const [px, pz, y, s] of halls) {
    if (Math.abs(x - px) > s * 38) continue
    const q = Math.max(Math.abs(x - px), Math.abs(z - pz)) / s
    if (q < 38) {
      const radius = Math.hypot(x - px, z - pz) / s
      const edge = mix(q, radius, T.MathUtils.smoothstep(q, 11, 21) * 0.76)
      h = mix(h, y, 1 - T.MathUtils.smoothstep(edge, 11, 31 + 5 * c + 4 * f))
    }
  }
  const back = z - cliff.z
  if (back > -6 && back < 100 && Math.abs(x) < 70) {
    // Widen the spur into the ridge behind it. Keep a level strip for the run.
    const rim = Math.abs(x) - 0.36 * back + 3.1 * c + 1.2 * f
    const width = 1 - T.MathUtils.smoothstep(rim, 5, 25)
    const rise = T.MathUtils.smoothstep(back, -6, 0) * (1 - T.MathUtils.smoothstep(back, 43, 100))
    const rough = T.MathUtils.smoothstep(Math.max(Math.abs(x), back - 8), 3.25, 14)
    h = mix(h, cliff.y + rough * (9 * c + 4 * f + Math.max(0, back - 14) * 0.76), width * rise)
  }
  for (const site of terraces) {
    if (site === glade) {
      const dx = x - ancientTree.x, dz = z - ancientTree.z
      if (Math.abs(dx) > 350 || Math.abs(dz) > 288) continue
      const r = gladeRadius(x, z)
      if (r < 1.76) {
        const inland = T.MathUtils.smoothstep(Math.max(-dx + .22 * dz, -dz - .81 * dx, dz - .14 * dx), 37, 103)
        const rise = inland * T.MathUtils.smoothstep(r, 0.63, 1.36)
        const top = site.y + 1.97 * a + 0.32 * c + 1.14 * b - 0.012 * dx +
          2.45 * (1 - r * r) + rise * (13 + 6 * a + 3 * c)
        const drop = T.MathUtils.smoothstep(r, 1.022, 1.33 + 0.32 * inland + 0.079 * b)
        const rock = (11 * f + 17 * c) * (1 - T.MathUtils.smoothstep(r, 1.27, 1.73))
        h = mix(top, h + rock * (1 - 0.8 * inland), drop)
      }
      continue
    }
    let edge = terraceEdge(site, x, z)
    if (edge >= 28) continue
    let top = site.y
    if (site === mainHall) {
      const dx = x - site.x, dz = z - site.z
      const u = Math.abs(dx * Math.cos(site.angle) - dz * Math.sin(site.angle))
      const v = dx * Math.sin(site.angle) + dz * Math.cos(site.angle)
      // Expose the timberwork below the landing without cutting back the
      // stone stair foundations. The two planted shoulders taper separately.
      const shoulder = T.MathUtils.smoothstep(u, 41, 69)
      const front = v - 50 - 14 * shoulder + 6 * c + 3 * f
      edge = Math.max(edge, Math.min(front, 8))
      top += T.MathUtils.smoothstep(v, 46, 55) * T.MathUtils.smoothstep(u, 58, 72) * (8 * c + 5 * f)
      top -= 12 * T.MathUtils.smoothstep(front, -2, 14)
    }
    if (site === herbs) {
      // Bank the high end of the terraces into the mountain, leaving the
      // lower approach open.
      const v = (x - site.x) * Math.sin(site.angle) + (z - site.z) * Math.cos(site.angle)
      top += T.MathUtils.smoothstep(-v, 1, 18) * T.MathUtils.smoothstep(edge, -3, 6) * (6 + 2 * c)
    }
    if (site === meadow) {
      const u = x - site.x,
        v = z - site.z
      const rolls =
        T.MathUtils.smoothstep(Math.hypot(u, v - 16), 6, 15) *
        T.MathUtils.smoothstep(u, -32, -20) *
        T.MathUtils.smoothstep(v, -28, -16)
      top += rolls * (0.87 * c + 0.28 * f + 0.45 * Math.cos(u * 0.25 + v * 0.17))
    }
    h = mix(h, top, 1 - T.MathUtils.smoothstep(edge, 3, site === meadow ? 10.5 : 19 + c * 5 + f * 4))
  }
  // Cut the winding approach into the slope itself. Keep the full width
  // of the last bend level enough for a turnaround on foot or on a sword.
  if (x > herbs.x - 50 && x < herbs.x + 110 && z > herbs.z && z < herbs.z + 140) {
    const { smoothstep } = T.MathUtils
    const dx = x - herbs.x, dz = z - herbs.z
    const v = dx * Math.sin(herbs.angle) + dz * Math.cos(herbs.angle)
    if (v > 19 && v < gardenPathEnd + 24) {
      const u = dx * Math.cos(herbs.angle) - dz * Math.sin(herbs.angle) - gardenPathX(v)
      const edge = Math.max(Math.abs(u) - gardenPathWidth(v), v - gardenPathEnd)
      const rise = gardenPathRise(v) + (.62 * c + .37 * f) * smoothstep(Math.abs(u), 2, 13)
      h = mix(h, herbs.y + rise, smoothstep(v, 19, 31) * (1 - smoothstep(edge, 5, 24)))
    }
  }
  // The west bank rolls down from the school. Cut the narrow east bank
  // short of the ropes, leaving the full lower bridge passage open.
  if (z > laneStart - 21 && z < laneEnd + 21 && x > 255 && x < 525) {
    const { smoothstep, clamp } = T.MathUtils
    const v = clamp(z, laneStart, laneEnd)
    const dx = x - laneCenter(v)
    const dist = Math.abs(dx)
    const spread = dx < 0 ? 136 + 21*a + 17*b : 18 + .48*(505-laneCenter(v)) + 5*c
    const shoulder = smoothstep(dist, laneWidth(v) + 2, spread*.81)
    const hill = dx < 0 ? 34 + 26*a + 16*b + 9*c : -9 + 10*b + 6*c
    const height = laneHeight(v) - .32 + hill * shoulder + (1.7*c + .7*f)*smoothstep(dist, 6, 14)
    const end = smoothstep(Math.abs(z-v), 0, 20)
    const edge = Math.max(smoothstep(dist, spread*.47, spread), end, smoothstep(x,510,523))
    h = mix(height, h, edge)
    const base = Math.max(Math.abs(x - teaHouse.x), Math.abs(z - teaHouse.z))
    h = mix(teaHouse.y - .36, h, smoothstep(base, 5.6, 8.5))
  }
  // Cut the bridge sockets after levelling the courts. The clearance
  // includes interpolation between the 3.25 m terrain samples.
  const span = spanAt(x, z, 6)
  if (span) h = Math.min(h, spanHeight(span, span.east ? x : z) - 3)
  if (x > -40 && x < 32 && back >= -9 && back < 64) {
    const edge = Math.max(-back * 1.9, -x - 18, x - 21, back - 32,
      Math.hypot(x, (back - 13) * 0.83) - 21)
    const outer = T.MathUtils.smoothstep(Math.max(Math.abs(x) - 9, back - 22), 0, 12)
    const rise = outer * (1.8 * c + 0.67 * f + Math.max(0, back - 28) * 0.28)
    const weight = 1 - T.MathUtils.smoothstep(edge, 0, 11 + 3 * f)
    h = mix(h, cliff.y + rise * (1 - T.MathUtils.smoothstep(x, 10, 18)), weight)
  }
  // Leave room for the flared stern and the outer oar ports under the pier.
  if (x > 11 && x < 85 && z > 239 && z < 272) {
    const edge = Math.max(Math.abs(x - 48) - 30, Math.abs(z - 258) - 7)
    h = Math.min(h, cliff.y - 9 + 20 * T.MathUtils.smoothstep(edge, 0, 6))
  }
  // Round off the exposed corner below the pier. An oblique jump from
  // the right side of the path passes here before the sword catches up.
  if (back < 0 && back > -30 && x > 0 && x < 34) {
    const corner = T.MathUtils.smoothstep(Math.max(16.2 - x, -back - 9.7), 0, 3.2)
    const notch = T.MathUtils.smoothstep(-back, 0, 6) * (1 - T.MathUtils.smoothstep(x, 23, 34))
    h = Math.min(h, cliff.y - (15 + 2 * f) * corner * notch)
  }
  const dx = x - mainHall.x,
    dz = z - mainHall.z
  const dockX = dx * Math.cos(mainHall.angle) - dz * Math.sin(mainHall.angle)
  const dockZ = dx * Math.sin(mainHall.angle) + dz * Math.cos(mainHall.angle)
  const berth = Math.max(Math.abs(dockX) - 30, Math.abs(dockZ - 79) - 7)
  if (berth < 5) h = Math.min(h, mainHall.y - 12 + 24 * T.MathUtils.smoothstep(berth, 0, 4))
  return Math.min(395, h)
}

const step = 3.25,
  count = 832,
  edge = (count * step) / 2,
  northEdge = basinZ - edge
const heights = new Float32Array((count + 1) ** 2)
const clearance = new Float32Array(heights.length)
const at = (i: number, j: number) => i + j * (count + 1)
const index = (x: number) => T.MathUtils.clamp((x + edge) / step, 0, count)

// Sample the same two triangles as the terrain, including the steep edges.
export function ground(x: number, z: number, field = heights) {
  const a = index(x),
    b = index(z - basinZ),
    i = Math.min(count - 1, Math.floor(a)),
    j = Math.min(count - 1, Math.floor(b))
  const u = a - i,
    v = b - j,
    k = at(i, j)
  const h00 = field[k],
    h10 = field[k + 1],
    h01 = field[k + count + 1],
    h11 = field[k + count + 2]
  return u + v < 1 ? h00 * (1 - u - v) + h10 * u + h01 * v : h11 * (u + v - 1) + h10 * (1 - v) + h01 * (1 - u)
}

// Use the rendered triangles rather than a flat platform. Reject the water
// and steep scree independently of the frame rate or the rider's pace.
export function ravineSurface(s: number, v: number) {
  if (s < -180 || s > 240) return null
  const stone = steppingStone(s, v)
  if (stone !== undefined) return stone
  const offset = v - stream(s)
  if (s > 185 && offset < 0) return null
  const d = Math.abs(offset)
  if (d < 10 || d > 55 + 4 * Math.sin(s * .079) + 17 * T.MathUtils.smoothstep(s, 185, 228)) return null
  if (ravineObstacle(s, v)) return null
  const x = bankX(s, v), z = bankZ(s, v)
  const y = ground(x, z)
  if (y < .48) return null
  const dx = ground(x + .5, z) - ground(x - .5, z)
  const dz = ground(x, z + .5) - ground(x, z - .5)
  return dx * dx + dz * dz <= .8 ** 2 ? y : null
}

export function hitsRavineTree(x: number, y: number, z: number) {
  if (x < 285 || x > 790 || z > -110 || z < -640) return false
  return ravineObstacle(upstream(x, z), across(x, z), y - ground(x, z))
}

export function floorAt(x: number, z: number) {
  let floor = ground(x, z) + 2
  const u = x - abode.x, v = z - abode.z
  if (Math.abs(u) < 34 && v > -40 && v < 10 && !openLedge(abode, u, v)) {
    floor = Math.max(floor, abode.y + abodeRoof(u, v) + 2)
    if (Math.abs(u) < 18 && v > -21) floor = Math.max(floor, abode.y + 18)
  }
  if (Math.max(Math.abs(x - teaHouse.x), Math.abs(z - teaHouse.z)) < 5.8) floor = Math.max(floor, teaHouse.y + 8.5)
  if (x > 280 && x < 850 && z < -50 && z > -830) floor = Math.max(floor, ravineFloor(x, z))
  if (Math.abs(x - ancientTree.x) < 43) {
    const r = Math.hypot(x - ancientTree.x, z - ancientTree.z)
    if (r < ancientTree.radius) floor = Math.max(floor, glade.y + 66 - 0.019 * r * r)
  }
  if (x > falls.x - 157 && x < falls.x + 24 && Math.abs(z - falls.z) < 20) {
    const t = Math.max(0, (x - falls.x - 2) / 22)
    floor = Math.max(floor, falls.y * (1 - t * t) + 2)
  }
  for (const [cx, cz, base, scale, levels] of halls) {
    if (Math.abs(x - cx) >= 15 * scale) continue
    const d = Math.max(Math.abs(x - cx), Math.abs(z - cz)) / scale
    if (d < 15)
      floor = Math.max(floor, base + (levels * 4.7 + 7) * scale * (1 - T.MathUtils.smoothstep(d, 10, 15)) + 2)
  }
  for (const site of terraces) {
    const edge = terraceEdge(site, x, z)
    if (edge >= 5) continue
    if (site === meadow || site === glade) continue
    const dx = x - site.x,
      dz = z - site.z
    const u = Math.abs(dx * Math.cos(site.angle) - dz * Math.sin(site.angle))
    const v = dx * Math.sin(site.angle) + dz * Math.cos(site.angle)
    if (onPeak(site)) {
      const high = peakClearance(site, dx, dz)
      floor = Math.max(floor, site.y + high * (1 - T.MathUtils.smoothstep(edge, 0, 5)))
      continue
    }
    if (site === mainHall) {
      // Keep the approach low over the open square, clear the gate and
      // maple crowns, then the two ridges behind the inner court.
      const height = v < -8 ? 47 : v < 20 ? 33 : v < 31 || (u > 23 && v < 52) ? 23 : 11
      floor = Math.max(floor, site.y + height * (1 - T.MathUtils.smoothstep(edge, 0, 5)))
      continue
    }
    if (site === herbs) {
      const east = dx * Math.cos(site.angle) - dz * Math.sin(site.angle)
      const ridge = Math.max(
        1 - T.MathUtils.smoothstep(v, -8, -3),
        T.MathUtils.smoothstep(east, 6, 12) * (1 - T.MathUtils.smoothstep(v, 1, 8))
      )
      floor = Math.max(floor, site.y + (9.5 + 8 * ridge) * (1 - T.MathUtils.smoothstep(edge, 0, 5)))
      continue
    }
    const high = 14 + 21 * (1 - T.MathUtils.smoothstep(Math.max(u - 22, v - 2), 0, 9))
    floor = Math.max(floor, site.y + 2 + high * (1 - T.MathUtils.smoothstep(edge, 0, 5)))
  }
  const monument = monumentHeight(x, z, 0.32)
  if (monument) floor = Math.max(floor, cliff.y + monument + 0.45)
  if (underArch(x, z)) floor = Math.max(floor, cliff.y + (Math.abs(x) < 5.5 ? 9.7 : 7.5))
  return Math.max(1.05, floor)
}

// Scripted approaches and NPC routes need room for a full turn.
export function flightFloor(x: number, z: number) {
  return Math.max(1.05, floorAt(x, z), ground(x, z, clearance))
}

// Free flight only needs room for the blade to pivot. Sample the terrain
// triangles directly so a tall cliff across a narrow gap cannot block us.
export function riderFloor(x: number, z: number) {
  const center = floorAt(x, z)
  const rim = Math.max(
    ground(x - 1.85, z), ground(x + 1.85, z), ground(x, z - 1.85), ground(x, z + 1.85),
    ground(x - 1.31, z - 1.31), ground(x - 1.31, z + 1.31),
    ground(x + 1.31, z - 1.31), ground(x + 1.31, z + 1.31)
  )
  return Math.max(center, rim + 0.45)
}

// Trace from the look target along the actual camera boom. Allow the camera
// to move closer to the rock than the sword, keeping the aiming angle stable.
export function cameraReach(x: number, y: number, z: number, yaw: number, tilt: number, radius: number) {
  const dx = -Math.sin(yaw) * Math.cos(tilt)
  const dz = Math.cos(yaw) * Math.cos(tilt)
  const dy = -Math.sin(tilt)
  const steps = Math.ceil(radius / 0.5)
  let gap = y - floorAt(x, z)
  for (let i = 1; i <= steps; i++) {
    const d = radius * i / steps
    if (cragAt(x + dx*d, y + dy*d, z + dz*d, .25) ||
        hitsRavineTree(x + dx*d, y + dy*d, z + dz*d)) return Math.max(.16,d-.6)
    const next = y + dy * d - floorAt(x + dx * d, z + dz * d)
    if (next < 0) {
      const contact = radius * (i - 1 + gap / (gap - next)) / steps
      return Math.max(0.16, contact - 0.26)
    }
    gap = next
  }
  return radius
}
function bakeClearance() {
  const offsets = []
  for (let v = -3; v <= 3; v++)
    for (let u = -3; u <= 3; u++) {
      const d = step * Math.hypot(u, v)
      if (d <= 11.8) offsets.push([u, v, d * 0.23])
    }
  const floor = heights.map((_, k) =>
    floorAt((k % (count + 1)) * step - edge, Math.floor(k / (count + 1)) * step + northEdge)
  )
  for (let j = 3; j < count - 2; j++)
    for (let i = 3; i < count - 2; i++) {
      const k = at(i, j)
      let y = floor[k]
      for (const [u, v, margin] of offsets) y = Math.max(y, floor[at(i + u, j + v)] - margin)
      clearance[k] = y
    }
}

export function terrain(scene: T.Scene, material: T.Material, chunks = new ChunkStream(scene)) {
  for (let j = 0; j <= count; j++)
    for (let i = 0; i <= count; i++) heights[at(i, j)] = elevation(i * step - edge, j * step + northEdge)

  bakeClearance()
  // Bake terrain occlusion and the directional shadow once at map load.
  const light = new Float32Array(heights.length)
  for (let j = 0; j <= count; j++)
    for (let i = 0; i <= count; i++) {
      const k = at(i, j),
        y = heights[k]
      let shade = 1
      for (let d = 2; d < Math.min(172, j); d += 1 + d * 0.065) {
        const dx = Math.round((d * sun.x) / -sun.z)
        if (i + dx > count) break
        const obstacle = heights[at(i + dx, j - Math.round(d))] - Math.max(y, 0) - (d * step * sun.y) / -sun.z
        shade = Math.min(shade, 1 - T.MathUtils.smoothstep(obstacle, -3 - d * 0.06, 3 + d * 0.06))
        if (!shade) break
      }
      light[k] = shade
    }
  // Distant patches share a coarser triangulation. Retain every boundary
  // vertex so two neighbours at different detail levels never split apart.
  const chunk = 64, coarse = []
  const vertex = (x: number, z: number) => z * (chunk + 1) + x
  for (let z = 0; z < chunk; z += 4) {
    for (let x = 0; x < chunk; x += 4) {
      const center = vertex(x + 2, z + 2)
      for (const [a, b, step, border] of [
        [x, z, 1, z === 0], [x + 4, z, chunk + 1, x + 4 === chunk],
        [x + 4, z + 4, -1, z + 4 === chunk], [x, z + 4, -chunk - 1, x === 0],
      ] as const) {
        const k = vertex(a, b)
        if (!border) coarse.push(k, center, k + step * 4)
        else for (let n = 0; n < 4; n++) coarse.push(k + step * n, center, k + step * (n + 1))
      }
    }
  }
  const vertices = [...new Set(coarse)]
  const stride = chunk + 1
  const remap = new Uint16Array(stride * stride)
  vertices.forEach((v, i) => { remap[v] = i })
  const far = new T.Uint16BufferAttribute(coarse.map(v => remap[v]), 1)
  const near = new T.PlaneGeometry(1, 1, chunk, chunk).index!.array
  const size = stride * stride
  const noFlowers = new Float32Array(size)
  function surface(x: number, z: number, geo = new T.BufferGeometry()) {
    if (!geo.index) {
      // Share immutable CPU indices only. Each streamed GPU buffer is disposable.
      geo.setIndex(new T.BufferAttribute(near, 1))
      geo.setAttribute('position', new T.BufferAttribute(new Float32Array(size * 3), 3))
      geo.setAttribute('lit', new T.BufferAttribute(new Float32Array(size), 1))
    }
    const { position, lit } = geo.attributes
    for (let v = 0; v < size; v++) {
      const i = x + v % stride, j = z + Math.floor(v / stride)
      const k = at(i, j)
      position.setXYZ(v, i * step - edge, heights[k], j * step + northEdge)
      lit.setX(v, light[k])
    }
    return geo
  }
  // Both levels use the original full-resolution normals. Bake them with the
  // lighting so a sprint never has to recompute thousands of face normals.
  const scratch = new T.BufferGeometry()
  for (let z = 0; z < count; z += chunk)
    for (let x = 0; x < count; x += chunk) {
      surface(x, z, scratch)
      scratch.computeVertexNormals()
      scratch.computeBoundingSphere()
      const { normal, position } = scratch.attributes
      const normals = normal.array.slice()
      let flowers = noFlowers
      for (let v = 0; v < size; v++) {
        const px = position.getX(v), pz = position.getZ(v)
        if (Math.abs(px - ancientTree.x) >= 240 || Math.abs(pz - ancientTree.z) >= 200) continue
        if (flowers === noFlowers) flowers = new Float32Array(size)
        flowers[v] = 1 - T.MathUtils.smoothstep(gladeRadius(px, pz), 0.84, 1.02)
      }
      scratch.setAttribute('flowerCover', new T.BufferAttribute(flowers, 1))
      const geo = new T.BufferGeometry().setIndex(far)
      for (const [name, src] of Object.entries(scratch.attributes)) {
        const dst = new T.BufferAttribute(new Float32Array(vertices.length * src.itemSize), src.itemSize)
        for (let i = 0; i < vertices.length; i++) dst.copyAt(i, src as T.BufferAttribute, vertices[i])
        geo.setAttribute(name, dst)
      }
      geo.boundingSphere = scratch.boundingSphere!.clone()
      const fallback = new T.Mesh(geo, material)
      fallback.matrixAutoUpdate = false
      scene.add(fallback)
      chunks.add(material, geo.boundingSphere.center, 590, () => {
        const detail = surface(x, z)
        detail.setAttribute('normal', new T.BufferAttribute(normals, 3))
        detail.setAttribute('flowerCover', new T.BufferAttribute(flowers, 1))
        detail.boundingSphere = geo.boundingSphere
        return detail
      }, { fallback })
    }
  // Sweep from the sun-facing edge. Carry the shadow ceiling down one row
  // at a time, so mist can catch the light even above a shaded valley floor.
  const horizon = new Float32Array(count + 1)
  const shift = sun.x / -sun.z, drop = step * sun.y / -sun.z
  const bytes = new Uint8ClampedArray(heights.length * 4)
  for (let j = 0; j <= count; j++) {
    for (let i = 0; i <= count; i++) {
      const k = at(i, j)
      // The sun lies towards +x, -z. Both samples still belong to the prior row.
      const incoming = i < count ? T.MathUtils.lerp(horizon[i], horizon[i + 1], shift) - drop : 0
      horizon[i] = Math.max(0, heights[k], incoming)
      bytes[4 * k] = light[k] * 255
      bytes[4 * k + 1] = heights[k]
      bytes[4 * k + 2] = horizon[i] * .5
      bytes[4 * k + 3] = 255
    }
  }
  const map = new T.DataTexture(new Uint8Array(bytes.buffer), count + 1, count + 1)
  map.magFilter = map.minFilter = T.LinearFilter
  map.needsUpdate = true
  return { map, width: edge * 2, lightAt: (x: number, z: number) => light[at(Math.round(index(x)), Math.round(index(z - basinZ)))] }
}

export type Terrain = ReturnType<typeof terrain>
