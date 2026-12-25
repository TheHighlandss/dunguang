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
  [675,302,-1523,17,19,87],
  [598,234,-1485,15,12,68],
  [688,207,-1464,12,12,44],
  [749,272,-1563,27,24,93],
  [576,332,-1577,21,18,63],
  [715,326,-1614,10,12,44],
  [624,287,-1530,10,13,59],
  [655,283,-1498,11,17,70],
  [752,280,-1555,11,12,43],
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
