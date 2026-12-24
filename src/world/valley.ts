import * as T from 'three'
import { ChunkStream } from '../core/chunks.ts'
import { sun } from './environment/sun.ts'

export { sun }

export const boundary = 1220
export const ceiling = 430
export const start = new T.Vector3(0, 32, 246)
// The lip sits on a terrain grid row so the last running step meets the edge.
export const cliff = new T.Vector3(0, 40, 279.5)
export const gate = new T.Vector3(cliff.x, cliff.y, cliff.z + 13.4)
export const archZ = cliff.z + 22
export const gateTrees = [
  // x, distance inland, height, foliage
  [-8.5, 5.9, 12.7, 0xc84116], [-12.7, 3.2, 9.3, 0xf38a22],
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
export const stele = { x: -4.86, z: cliff.z + 4.6, angle: 0.21, height: 5.08 }
export function besideStele(x: number, z: number, margin: number) {
  const dx = x - stele.x, dz = z - stele.z
  if (Math.abs(dx) > 3 || Math.abs(dz) > 3) return false
  const c = Math.cos(stele.angle), s = Math.sin(stele.angle)
  return Math.abs(dx * c - dz * s) < 1.76 + margin && Math.abs(dx * s + dz * c) < 0.96 + margin
}

// The lip stays straight for the last few strides. The trail widens inland
// around the stone and meets the existing path to the ferry on the east.
export function atGate(x: number, z: number) {
  const back = z - cliff.z
  return back >= 0 && back <= 32 && x >= -17 && x < 19 &&
    (x + 0.7) ** 2 + (back - 13) ** 2 * 0.69 < 19 ** 2
}
export const assembly = { x: -253, z: 75, y: 65, width: 31, depth: 30, angle: 0.8 }
export type Site = typeof assembly
export const herbs = { x: 283, z: 157, y: 18, width: 21, depth: 19, angle: -0.76 }
export const mainHall = { x: -158, z: -498, y: 110, width: 81, depth: 69, angle: 0.36 }
// The approach is on the open, eastern side of the tree. The crown and
// the rim use the same centre so the whole plateau is walkable.
export const glade = { x: 710, z: -212, y: 236, width: 155, depth: 128, angle: 0 }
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
const terraces = [meadow, assembly, herbs, mainHall, glade]
export function fieldPoint(x: number, z: number, out: T.Vector3, site = meadow) {
  out.x = site.x + x
  out.z = site.z + z
  out.y = ground(out.x, out.z)
  return out
}

export const bridge = { west: 72, east: 158, z: 8, y: 64 }

export const halls = [
  // Position, elevation of the terrace, size and number of eaves.
  [-158, 92, 94, 0.83, 3],
  [-47, 3, 75, 0.68, 2],
  [-132, -19, 129, 0.81, 2],
  [bridge.west, bridge.z, bridge.y, 0.98, 3],
  [bridge.east, bridge.z, bridge.y, 0.84, 2],
  [152, -112, 103, 1.32, 3],
  [184, -73, 73, 0.74, 1],
  [197, -147, 91, 0.7, 2],
  [-281, -242, 119, 1.25, 5],
  [327, 245, 53, 1.06, 2],
  [-199, 417, 66, 1.05, 2],
  [-81, -195, 154, 0.82, 3],
  [68, -227, 121, 0.77, 2],
  [-632, -367, 163, 0.96, 3],
  [347, 790, 46, 1.06, 3],
  [942, -433, 253, 0.8, 2],
]
export function nearBridge(x: number, z: number) {
  return x >= bridge.west && x <= bridge.east && Math.abs(z - bridge.z) < 4.6
}
export function deckHeight(x: number) {
  const t = T.MathUtils.clamp((x - bridge.west - 13) / (bridge.east - bridge.west - 26), 0, 1)
  return bridge.y + 0.85 - 26 * t * (1 - t)
}

function terraceEdge(site: Site, x: number, z: number) {
  const dx = x - site.x,
    dz = z - site.z,
    c = Math.cos(site.angle),
    s = Math.sin(site.angle)
  return Math.max(Math.abs(dx * c - dz * s) - site.width, Math.abs(dx * s + dz * c) - site.depth)
}

export function courtyard(x: number, z: number, margin = 0) {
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
  [-265, -480, 37, 53, 232],
  [-67, -558, 33, 45, 237],
  [-195, -607, 85, 53, 255],
  [-217, -379, 42, 32, 199],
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
  if (z > 415) {
    const lake = Math.hypot((u - 152) / 818, (v - 821) / 341)
    const islands = 82 * noise(u * 0.006, v * 0.008) + 24 * b + 4 * c - 25
    const shore = islands + 112 * smoothstep(lake, 0.71, 1.09)
    h = mix(h, shore, smoothstep(z, 415, 525) * (1 - smoothstep(lake, 0.9, 1.19)))
  }
  if (x > 464) {
    // Isolated pillars break through a broad sea of clouds east of the rim.
    const density = noise(u * 0.008, v * 0.007)
    const pillars = 26 + 39 * b + 16 * c + 236 * smoothstep(density + 0.14 * b, 0.21, 0.62)
    const east = smoothstep(x, 464, 630) * (1 - smoothstep(Math.abs(z + 197), 408, 603))
    const view = Math.hypot((x - ancientTree.x) / 265, (z - ancientTree.z) / 242)
    h = mix(h, mix(51 + 24 * a, pillars, smoothstep(view, 0.68, 1.18)), east)
  }
  // Continue the eastern ridge into the meadow and north towards the
  // snow line. Only the outer shoulder drops into the cloud basin.
  if (x > 327 && z < 70 && z > -763) {
    const west = Math.hypot((u - 528) / 209, (v + 215 - 35 * a) / 201)
    const north = Math.hypot((u - 638 - 38 * b) / 187, (v + 416) / 252)
    const slope = Math.min(west, north)
    const saddle = 243 + 58 * (1 - smoothstep(slope, 0.17, 0.84)) + 31 * a + 16 * b + 9 * c
    const join = smoothstep(x, 327, 418) * smoothstep(z, -763, -643)
    h = mix(h, Math.max(h, saddle), join * (1 - smoothstep(slope, 0.72, 1.28)))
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
        const inland = 1 - T.MathUtils.smoothstep(Math.min(dx + dz * 0.25, dz + 0.19 * dx), -103, -37)
        const rise = inland * T.MathUtils.smoothstep(r, 0.63, 1.36)
        const top = site.y + 1.97 * a + 0.32 * c + 1.14 * b - 0.012 * dx +
          2.45 * (1 - r * r) + rise * (13 + 6 * a + 3 * c)
        const drop = T.MathUtils.smoothstep(r, 1.022, 1.33 + 0.32 * inland + 0.079 * b)
        const rock = (11 * f + 17 * c) * (1 - T.MathUtils.smoothstep(r, 1.27, 1.73))
        h = mix(top, h + rock * (1 - 0.8 * inland), drop)
      }
      continue
    }
    const edge = terraceEdge(site, x, z)
    if (edge >= 28) continue
    let top = site.y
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
  if (x > -40 && x < 32 && back >= -9 && back < 64) {
    const edge = Math.max(-back * 1.9, -x - 18, x - 21, back - 32,
      Math.hypot(x, (back - 13) * 0.83) - 21)
    const outer = T.MathUtils.smoothstep(Math.max(Math.abs(x) - 9, back - 22), 0, 12)
    const rise = outer * (1.8 * c + 0.67 * f + Math.max(0, back - 28) * 0.28)
    const weight = 1 - T.MathUtils.smoothstep(edge, 0, 11 + 3 * f)
    h = mix(h, cliff.y + rise * (1 - T.MathUtils.smoothstep(x, 10, 18)), weight)
  }
  if (x > 13 && x < 82 && z > 239 && z < 269) {
    const edge = Math.max(Math.abs(x - 48) - 27, Math.abs(z - 256) - 5)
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
  edge = (count * step) / 2
const heights = new Float32Array((count + 1) ** 2)
const clearance = new Float32Array(heights.length)
const at = (i: number, j: number) => i + j * (count + 1)
const index = (x: number) => T.MathUtils.clamp((x + edge) / step, 0, count - 0.001)

// Sample the same two triangles as the terrain, including the steep edges.
export function ground(x: number, z: number, field = heights) {
  const a = index(x),
    b = index(z),
    i = Math.floor(a),
    j = Math.floor(b)
  const u = a - i,
    v = b - j,
    k = at(i, j)
  const h00 = field[k],
    h10 = field[k + 1],
    h01 = field[k + count + 1],
    h11 = field[k + count + 2]
  return u + v < 1 ? h00 * (1 - u - v) + h10 * u + h01 * v : h11 * (u + v - 1) + h10 * (1 - v) + h01 * (1 - u)
}

export function floorAt(x: number, z: number) {
  let floor = ground(x, z) + 2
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
    if (site === mainHall) {
      // Central roofs, the two outer towers, and the processional court.
      const height = v < 15 ? 78 : u > 53 && v < 46 ? 38 : v < 48 ? 16 : 10
      floor = Math.max(floor, site.y + height * (1 - T.MathUtils.smoothstep(edge, 0, 5)))
      continue
    }
    const high = site === assembly ? 14 + 21 * (1 - T.MathUtils.smoothstep(Math.max(u - 22, v - 2), 0, 9)) : 7.5
    floor = Math.max(floor, site.y + 2 + high * (1 - T.MathUtils.smoothstep(edge, 0, 5)))
  }
  if (besideStele(x, z, 0.32)) floor = Math.max(floor, cliff.y + stele.height + 0.45)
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
    floorAt((k % (count + 1)) * step - edge, Math.floor(k / (count + 1)) * step - edge)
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
    for (let i = 0; i <= count; i++) heights[at(i, j)] = elevation(i * step - edge, j * step - edge)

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
      position.setXYZ(v, i * step - edge, heights[k], j * step - edge)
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
  // Enclose the playable basin with three separate bands of distant ridges.
  // Spend more of the same triangle budget along the skyline.
  const sectors = 1408, rows = 12
  for (let row = 0; row < 3; row++) {
    const geo = new T.PlaneGeometry(1, 1, sectors, rows)
    const pos = geo.attributes.position
    const lightness = []
    for (let i = 0; i < pos.count; i++) {
      const a = ((i % (sectors + 1)) / sectors) * Math.PI * 2,
        t = 1 - Math.floor(i / (sectors + 1)) / rows
      const u = Math.sin(a),
        v = Math.cos(a)
      const ridge =
        112 +
        row * 113 +
        noise(u * 7 + row, v * 7) * 137 +
        noise(u * 22, v * 22 + row) * 68 +
        noise(u * 74, v * 74) * 35 +
        noise(u * 189, v * 189 + row) * 14
      const r = edge + row * 356 + t * 226 + noise(u * 29 + row, v * 32 + t) * 75
      pos.setXYZ(i, u * r, t * (ridge + 35 + noise(u * 124, v * 124 + t) * 16) - 35, v * r)
      lightness.push(0.64)
    }
    geo.setAttribute('lit', new T.Float32BufferAttribute(lightness, 1))
    geo.computeVertexNormals()
    scene.add(new T.Mesh(geo, material))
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
  return { map, width: edge * 2, lightAt: (x: number, z: number) => light[at(Math.round(index(x)), Math.round(index(z)))] }
}

export type Terrain = ReturnType<typeof terrain>
