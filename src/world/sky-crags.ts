import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// x, crown height, z, two horizontal radii, length below the crown.
// A broad hanging grove above the western gorge and an uneven flight of
// smaller pinnacles over the meltwater. Each cluster is one static mesh.
export const skyCrags = [
  [-727,273,-495,52,36,127],
  [-763,270,-511,23,21,79],
  [-689,279,-485,17,19,87],
  [-793,228,-435,16,14,57],
  [-662,315,-565,23,21,74],
  [-812,312,-539,12,15,49],
  [-808,310,-546,6,9,29],
  [651,293,-1518,35,31,122],
  [683,302,-1523,17,19,87],
  [598,234,-1485,15,12,68],
  [688,207,-1464,12,12,44],
  [749,272,-1563,27,24,93],
  [576,332,-1577,21,18,63],
  [715,326,-1614,10,12,44],
  [624,287,-1530,10,13,59],
  [655,283,-1498,11,17,70],
  [755,280,-1579,11,12,43],
  [557,322,-1572,10,9,31],
  [562,266,-1568,4,5,15],
  [697,181,-1484,4,4,12],
] as const

const [summitX, summitY, summitZ] = skyCrags[0]
export const lookout = { x: summitX, y: summitY+3.6, z: summitZ+2, width: 9, depth: 11, angle: 0 }

export function aboveLookout(x: number, z: number) {
  return Math.abs(x-lookout.x) < 5.5 && z > lookout.z+5.6 && z < lookout.z+10.35
}
const { cos, sin, atan2, hypot } = Math
// The doorways face south. Both caves share a floor plan, with the old
// furnace cut into a smaller crown. Furniture coordinates are in metres.
function summit([x, top, z]: readonly number[], scale: number, name: string) {
  return { x, y: top + 4.4, z, angle: 0, width: 16 * scale, depth: 20 * scale, scale, name }
}
export const abode = { x: 915, y: 259, z: -780, angle: 0, width: 28, depth: 40, scale: 1, name: '韩立洞府' }
export const eastPeak = { x: abode.x, z: abode.z - 32, rx: 238, rz: 229 }
export function eastPeakCover(x: number, z: number) {
  const u = (x - eastPeak.x) / eastPeak.rx, v = (z - eastPeak.z) / eastPeak.rz
  return 1 - T.MathUtils.smoothstep(u * u + v * v, .34, 1)
}
// The chamber floor occupies the terrain grid. A second surface carries the
// trees over the room and provides the same clearance for flying above it.
export function abodeRoof(x: number, z: number) {
  const { smoothstep } = T.MathUtils
  const fold = 1.6 * sin(.31 * x + .13 * z) + 1.1 * cos(.58 * x - .23 * z) + .53 * sin(.82 * x + z)
  const flank = Math.abs(x + .11 * z + fold)
  const ledge = 13 + 8 * smoothstep(-z, 0, 22) + 16 * smoothstep(-z, 22, 36)
  // Bury the lower lip inside the gate stones, behind the lintel.
  const brow = smoothstep(z, -1, 4) * (6.7 + fold + 11 * smoothstep(Math.abs(x), 6, 14))
  return ledge + fold - brow - 60 * smoothstep(flank, 12, 31) - 44 * smoothstep(-z, 34, 40)
}
export const chess = summit(skyCrags[7], 1, '松弈台')
export const kiln = summit(skyCrags[11], 0.76, '残丹室')
export const nursery = summit(skyCrags[12], 0.61, '栖露台')
export const retreats = [chess, kiln, nursery]
export type Retreat = typeof abode
export function isRetreat(site: unknown): site is Retreat {
  return site === abode || site === chess || site === kiln || site === nursery
}
export const pool = { x: -2.35, z: -12.85, rx: 1.35, rz: 1.08 }
export const herb = { x: 0, z: -3.7 }
export const furnace = { x: 0, z: -4.5 }

export function retreatAt(x: number, z: number) {
  if (Math.abs(x - abode.x) < abode.width && z > abode.z - 19 && z < abode.z + abode.depth) return abode
  if (x < 550 || x > 775 || z > -1490 || z < -1605) return
  return retreats.find((s) => hypot((x - s.x) / s.width, (z - s.z) / s.depth) < 1)
}
export function openLedge(site: Retreat, x: number, z: number) {
  if (summitFloor(site, x, z) === null) return false
  if (site === abode) return hypot(x / 21, (z - 23.8) / 14.4) < 1
  if (site === chess) return hypot(x / 11, (z - 5) / 11.4) < 1 && hypot(x, z + 4) > 3.3
  if (site === nursery) return hypot(x / 7, (z - 3) / 6.55) < 1 && hypot(x, z - herb.z) > 2.4
  return hypot(x / (10.2 * site.scale), (z / site.scale - 12.7) / 5.7) < 1
}
function nearBanner(x: number, z: number) {
  return (
    hypot(Math.abs(x) - 8.22, z - 11.24) < 0.56 ||
    hypot(Math.abs(x) - 13.75, z - 14.31) < 0.56 ||
    hypot(x - 18, z - 22) < 0.56
  )
}
export function cavernWall(site: Retreat, x: number, z: number) {
  if (site === abode && Math.abs(z + 8.8) < 0.74 && (x < -5.1 || x > -2.1)) return true
  if (site === abode && z > 6.25) return z < 9 ? Math.abs(x) > 2.15 : hypot(x / 24.8, (z - 23) / 16.5) > 1
  if (site === chess) return hypot(x / 12.3, z / 17.2) > 1
  if (site === nursery) return hypot(x / 8, z / 10) > 1
  const u = Math.abs(x) / site.scale,
    v = z / site.scale
  if (v > 6.25) return hypot(u / 11.4, (v - 11.6) / 7.6) > 1
  if (v > 1.25) return u > 2.15
  return hypot(u / 9.6, (v + 7.6) / 9.3) > 1
}
export function summitFloor(site: Retreat, x: number, z: number) {
  if (cavernWall(site, x, z)) return null
  if (site === chess) return hypot(x, z + 4) < 2.6 || hypot(Math.abs(x) - 4.3, z + 5.4) < 0.76 ? null : 0
  if (site === nursery) return hypot(x, z - herb.z) < 1.65 || hypot(Math.abs(x) - 4, z + 5.3) < 0.8 ? null : 0
  if (site === kiln) return hypot(x, z - furnace.z) < 1.86 || hypot(x + 2.53, z + 6.4) < 1.34 ? null : 0
  if (nearBanner(x, z)) return null
  if (x > -1.71 && x < 3.96 && Math.abs(z + 7.81) < 0.75) return null
  if (
    hypot((x - pool.x) / (pool.rx + 0.55), (z - pool.z) / (pool.rz + 0.55)) < 1 ||
    (x > 4.35 && z < -5 && z > -9.35) ||
    (x < -6 && z < -1.7 && z > -5.8)
  )
    return null
  return 0
}

function rim(angle: number, phase: number) {
  return 1 + .084*sin(angle*5+phase) + .066*cos(angle*9) + .035*sin(angle*17-phase)
}
// Normalised cross sections are used in both directions. The tip is
// narrow enough that a rider can bank underneath the sloping rock.
function radius(t: number, x: number) {
  const terrace = .09*sin(14*t+x) + .046*cos(31*t) + .044*sin(7*t)
  return t ** (.64 + .22*sin(x)) * (1 + terrace - .09*t**6)
}
function drift(t: number, phase: number) {
  return (1-t) * (.31*cos(phase) + .11*sin(6*t+phase))
}

export function cragAt(x: number, y: number, z: number, margin = 1.7) {
  if ((x > -615 && x < 525) || z > -390 || y < 122) return
  if (y >= lookout.y && aboveLookout(x,z)) return
  const site=x>525 && retreatAt(x,z)
  if (site && y>=site.y && openLedge(site,x-site.x,z-site.z)) return
  for (const rock of skyCrags) {
    const [cx,top,cz,w,d,h] = rock
    if (Math.abs(x-cx)>1.5*w+margin || Math.abs(z-cz)>1.5*d+margin || y<top-h-margin-2 || y>top+16) continue
    // Check the rider's head, feet and the ledges between them. The upper
    // section can be narrower than the next one down on a broken face.
    for (let i=1; i>=-1; i--) {
      const t = Math.min(1, Math.max(0, 1 + (y+i*(margin+2)-top)/h))
      const u = (x-cx)/w - drift(t,cx), v = (z-cz)/d - drift(t,cz)
      const limit = radius(t,cx) * rim(atan2(v,u),cx)
      if (hypot(u,v) <= limit * (1+.07*sin(t*Math.PI)) + (margin+1)/Math.min(w,d)) return rock
    }
  }
}

function crown(x: number, z: number, u: number, v: number) {
  const r = hypot(u,v)
  return (2.3*sin(9*u + x) + 2.1*cos(7*v + z) + 2.42*sin(5*(u+v))) * r + 1.6 - 3.6*r*r
}

// Reuse the valley's wind-driven tree models, impostors and spatial chunks.
export function cragTrees(plant: (x:number,z:number,h:number,tint:number,species:number,base:number)=>void, pine: number) {
  for (const [cx,y,cz,w,d] of skyCrags) {
    const count = Math.round(w*d*.046)
    for (let i=0;i<count;i++) {
      const a=i*2.4, r=.86*Math.sqrt((i+.3)/count)*rim(a,cx)*radius(1,cx)
      const u=cos(a)*r, v=sin(a)*r
      if (Math.abs(cx+u*w-lookout.x)<13 && Math.abs(cz+v*d-lookout.z)<15) continue
      if (cx>0 && retreats.some(s=>hypot((cx+u*w-s.x)/(s.width+2.5),(cz+v*d-s.z)/(s.depth+3))<1.05)) continue
      const h=5.4+4.5*(.5+.5*sin(i*367+cx))
      const maple=cx<0 && i%4===1
      plant(cx+u*w,cz+v*d,h,maple ? 0xd75b17 : [0x254036,0x4b6336,0x244937][i%3],
        maple ? 0 : i%3 ? pine : 2, y+crown(cx,cz,u,v)-.2)
    }
  }
}


export function makeSkyCrags(scene: T.Scene, material: T.Material) {
  for (const west of [true,false]) {
    const batch = []
    for (const [x,y,z,w,d,h] of skyCrags) {
      if (west !== (x < 0)) continue
      const segments = w>25 ? 76 : w>10 ? 48 : 24
      const rows = w>12 ? 24 : 12, cap = w>12 ? 9 : 5
      const geo = new T.PlaneGeometry(1,1,segments,rows+cap)
      const p = geo.attributes.position
      const lit = new Float32Array(p.count)
      for (let i=0;i<p.count;i++) {
        const j = Math.floor(i/(segments+1))
        const a = 2*Math.PI*(i%(segments+1))/segments
        const t = Math.min(1,j/rows)
        const u = cos(a), v = sin(a)
        const r = radius(t,x)*rim(a,x)*(j>rows ? 1-(j-rows)/cap : 1)
        const fold = (.06*sin(5*j+4*a)*sin(a*13+x) + .058*sin(7*a+8*t+x))*sin(t*Math.PI)
        const dx = u*r*(1+fold), dz = v*r*(1+fold)
        const dy = -(1-t)*h + crown(x,z,dx,dz)*t + 2.1*sin(t*Math.PI)*sin(3*j+6*a)
        p.setXYZ(i,x+w*(dx+drift(t,x)),y+dy,z+d*(dz+drift(t,z)))
        lit[i] = .29+.68*t+.1*sin(16*a+x)*r
      }
      geo.computeVertexNormals()
      geo.deleteAttribute('uv')
      geo.setAttribute('lit',new T.BufferAttribute(lit,1))
      // Negative values distinguish overhangs from upward-facing terrain.
      geo.setAttribute('flowerCover',new T.BufferAttribute(new Float32Array(p.count).fill(-1),1))
      batch.push(geo)
    }
    scene.add(new T.Mesh(mergeGeometries(batch),material))
    for(const geo of batch) geo.dispose()
  }
}
