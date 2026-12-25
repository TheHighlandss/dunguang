import { MathUtils } from 'three'
import { ground, herbs } from './valley.ts'
import { gardenPathStart, gardenPathEnd, gardenPathWidth, gardenPathX } from './garden-path.ts'
export { gardenPathStart, gardenPathEnd, gardenPathWidth, gardenPathX }

// All dimensions are local to 百药园. The clear strip at z=9.98 is also
// used by visiting disciples to land, walk in from the sides and depart.
export const courses = [9.32, 2.82, -3.68]
export const tread = .39, riser = .17, steps = 8, lane = 1.54
export const terrace = (level: number) => .115 + level * steps * riser
export const porch = { x: -5, z: -13.1, halfWidth: 6.7, halfDepth: 3.2 }
export const arch = 6.48
export const pond = { x: 11.6, z: .75, rx: 5.85, rz: 7.28 }
export const maple = { x: 5.7, z: -11.92 }
export const rack = { x: -7.71, z: -8.77 }
export const pots = [[-3.11,-9.19,.37],[-3.88,-9.22,.27],[.6,-9.16,.32],
  [2.78,1.28,.37],[3.46,1.46,.22],[-5.36,7.28,.41]]
export const bamboo = Array.from({length:16},(_,i)=>({
  x:4.51+.74*Math.sin(3.47*i), z:-1.69+1.76*Math.cos(i*2.31),
  height:3.3+1.53*(1+Math.sin(i*1.9)), lean:.33*Math.sin(i*2.4),
}))

export const beds = [
  ...[-16.34,-10.03,-3.715,3.715,10.03,16.34].map((x,i) => ({x,z:13.3,level:0,kind:[2,1,0,0,3,4][i]})),
  ...[-16,-9.86].map((x,i) => ({x,z:6.08,level:1,kind:i+1})),
  ...[-16.37,-10.1,-4.29].map((x,i) => ({x,z:-.43,level:2,kind:[0,3,4][i]})),
  {x:-16.44,z:-7.1,level:3,kind:1},
  {x:-16.44,z:-13.47,level:3,kind:4},
]

export function gardenWall(x: number, z: number) {
  return Math.abs(x - porch.x) < porch.halfWidth + .28 && Math.abs(z - porch.z) < porch.halfDepth + .38
}

const cos = Math.cos(herbs.angle), sin = Math.sin(herbs.angle)

// Sample the actual terrain triangles under both the grass and the paving.
// The first few metres meet the raised last course of the garden steps.
export function gardenPathGround(x: number, z: number) {
  return ground(herbs.x + x * cos + z * sin, herbs.z - x * sin + z * cos) - herbs.y
}

export function gardenPathLevel(x: number, z: number) {
  const { smoothstep } = MathUtils
  const side = Math.abs(x - gardenPathX(z))
  const lane = 1 - smoothstep(side, 1.21, 1.94)
  const lift = .095 + .211 * (1 - smoothstep(z, gardenPathStart, 22))
  return gardenPathGround(x, z) + lift * lane * (1 - smoothstep(z, 81, 89))
}

export function gardenSurface(x: number, z: number) {
  if (z >= gardenPathStart && z <= gardenPathEnd && Math.abs(x - gardenPathX(z)) < gardenPathWidth(z)) {
    const y = gardenPathLevel(x, z)
    return z < 18.3 ? Math.max(terrace(0), y) : y
  }
  const u = Math.abs(x)
  if (u > 19.68 || Math.abs(z) > 17.72 || gardenWall(x,z)) return null
  if (x > 5.35 && z > -9.16 && z < courses[0]) return null
  if ((x > 11.4 && z <= -9.16) || Math.hypot(x-maple.x,z-maple.z) < 1.1) return null
  if (Math.abs(x-rack.x) < 2.07 && Math.abs(z-rack.z)<.81) return null
  if (x>3.47 && z<.7 && z>-3.68) return null
  if ((x < -18.99 && z<9.32) || z < -16.94 || Math.hypot(x+5.65,z-5.8)<1.83) return null
  if ((Math.abs(u-2.04)<.46 && Math.abs(z-8.69)<.47) || Math.hypot(x+2.3,z+7.34)<.5) return null
  for (const [u,v,r] of pots) if ((x-u)**2+(z-v)**2 < (r+.25)**2) return null
  if (u < 4.35 && u > 1.77 && Math.abs(z - arch) < .55) return null
  for (const bed of beds) {
    if (Math.abs(x-bed.x) < 2.99 && Math.abs(z-bed.z) < (bed.level ? 2.84 : 3.03)) return null
  }
  let y = terrace(0)
  for (const front of courses) {
    if (z > front) break
    // The treads and the retaining walls meet at the same upper landing.
    if (u < lane) y += riser * Math.min(steps, 1 + Math.floor((front-z)/tread))
    else y += steps * riser
  }
  return y + (u < lane ? .191 : 0)
}

export function gardenSky(x: number, z: number) {
  return !(Math.abs(z - arch) < 1.93 && Math.abs(x) < 4.95 ||
    Math.abs(x - porch.x) < 8.22 && z < -8.18 ||
    Math.hypot(x - maple.x, z - maple.z) < 4.76 ||
    x > 3 && z > -4 && z < .76)
}
