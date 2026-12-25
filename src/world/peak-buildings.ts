import * as T from 'three'
import type { Site } from './valley.ts'
import { workshop, lecture, quarters, houses, peakTrees, spans, spanHeight, pavingHeight,
  laneStart, laneEnd, laneHeight, laneWidth, laneCenter, teaHouse } from './peaks.ts'

interface Tools {
  paint(geometry: T.BufferGeometry, color: number, surface?: number): void
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: number, angle?: number): void
  roof(x: number, y: number, z: number, width: number, depth: number, height: number): void
  line(points: T.Vector3[], radius: number, color: number): void
  finish(site?: Site): T.Mesh<T.BufferGeometry, T.MeshLambertMaterial>
}

const wood = 0x54291e, dark = 0x392321, red = 0x883925, gold = 0xbd904d
const stone = 0x978c7e, slate = 0x555353, bronze = 0x625035
const sides = [-1, 1], floor = pavingHeight

// One draw per court and per span. Lattice, torchlight and roof tiles
// share the same weather-aware material as the palace.
export function makePeakBuildings({ box, paint, roof, line, finish }: Tools) {
  const cube = new T.BoxGeometry().toNonIndexed()
  function post(x: number, y: number, z: number, h: number, r: number, color = red) {
    paint(new T.CylinderGeometry(r * .93, r, h, 10).translate(x, y + h / 2, z).toNonIndexed(), color)
    box(x, y + .17, z, r * 2.7, .34, r * 2.7, slate)
    for (const dy of [.37, h - .55]) box(x, y + dy, z, 2.14 * r, .094, 2.14 * r, gold)
    box(x, y + h - .29, z, r * 3.65, .5, r * 3.45, wood)
  }
  function lamp(x: number, y: number, z: number, r: number) {
    box(x, y + 1.72 * r, z, .047, 1.18 * r, .047, dark)
    paint(new T.SphereGeometry(1, 10, 6).scale(r, r * 1.5, r).translate(x, y, z).toNonIndexed(), 0xff9842, 12)
    for (const s of sides) box(x, y + s * 1.38 * r, z, 1.18 * r, .28 * r, 1.18 * r, bronze)
    box(x, y - 2.07 * r, z, r * .21, r * 1.12, r * .21, 0xb62812)
  }
  function ring(x: number, y: number, z: number, r: number, width: number, color: number) {
    paint(new T.RingGeometry(r - width, r, 64).rotateX(-Math.PI / 2).translate(x, y, z).toNonIndexed(), color)
  }
  function platform(site: Site) {
    const { width: w, depth: d } = site
    box(0, -2.56, 0, 2 * w - .52, 4.86, 2 * d - .52, stone)
    box(0, -.49, 0, 2 * w, .37, 2 * d, slate)
    paint(cube.clone().scale(2 * w, .42, 2 * d).translate(0, floor - .21, 0),
      site === lecture ? 0xb7a594 : site === workshop ? 0x948679 : 0xa9987f,
      site === quarters ? 16 : site === workshop ? 17 : 15)
    for (const s of sides) {
      for (const side of [false, true]) {
        const length = side ? d : w
        const fixed = s * ((side ? w : d) - .18)
        const span = spans.find(b => b.east === side && (s > 0 ? b.from : b.to) === site)
        const path = !side && ((site === lecture && s > 0) || (site === quarters && s < 0))
        const holes = []
        if (span) holes.push(span.cross - (side ? site.z : site.x))
        if (path) holes.push(laneCenter(site.z + s*d) - site.x)
        const portions = []
        let left = -length
        for (const center of holes.sort((a,b) => a-b)) {
          portions.push([left, center - 2.25])
          left = center + 2.25
        }
        portions.push([left, length])
        for (const [a, b] of portions) {
          const n = Math.ceil((b - a) / 3.4), mid = (a + b) / 2
          for (let i = 0; i <= n; i++) {
            const u = a + (b - a) * i / n
            box(side ? fixed : u, .92, side ? u : fixed, .24, 1.28, .24, wood)
            box(side ? fixed : u, 1.57, side ? u : fixed, .29, .1, .29, bronze)
          }
          for (const h of [.7, 1.32]) box(side ? fixed : mid, h, side ? mid : fixed, b - a, .13, .16, wood, side ? Math.PI / 2 : 0)
        }
      }
    }
    for (const [plot, x, z] of peakTrees) {
      if (plot !== site) continue
      box(x, .54, z, 3.2, .56, 3.2, slate)
      box(x, .87, z, 3.45, .14, 3.45, stone)
      box(x, .96, z, 3.02, .08, 3.02, 0x534b2e)
    }
  }

  function pavilion(x: number, y: number, z: number, width: number, depth: number, h: number, cap: number, bays: number) {
    const small = bays === 3, front = z + depth / 2, pitch = width / bays
    const color = small ? 0xdbbf94 : wood
    box(x, y + h / 2, z, width, h, depth, color)
    box(x, y + .43, z, width + .35, .86, depth + .4, small ? slate : dark)
    for (const s of sides) {
      for (let i = 0; i < bays; i++) {
        const u = x + (i - (bays - 1) / 2) * pitch
        const v = z + s * (depth / 2 + .09)
        if (s > 0 && i === (bays - 1) / 2 && y < 10) {
          for (const sign of sides) {
            const dx = u + sign * pitch * .219
            box(dx, y + .38 * h, v + .16, pitch * .425, .76 * h, .23, small ? wood : red)
            for (const k of [.15, .62]) box(dx, y + h * k, v + .284, pitch * .41, .16, .082, bronze)
            paint(new T.TorusGeometry(small ? .102 : .157, .039, 5, 12)
              .translate(u + .28 * sign, y + .34 * h, v + .357).toNonIndexed(), gold)
          }
        } else {
          box(u, y + h * .5, v, pitch * .84, h * .55, .2, dark)
          paint(cube.clone().scale(pitch * .74, h * .48, .06).translate(u, y + h * .5, v + s * .12), 0xe2ba79, 11)
          box(u, y + h * .49, v + s * .18, .11, h * .5, .08, wood)
        }
      }
      for (let j = 0; j <= bays; j++) {
        const u = x + (j - bays / 2) * pitch
        box(u, y + h * .5, z + s * (depth / 2 + .24), .27, h, .28, wood)
        if (s > 0) post(u, y, front + (small ? .94 : 1.27), h, small ? .14 : .3, small ? wood : red)
      }
      for (let j = -1; j <= 1; j++)
        box(x + s * width / 2, y + .5 * h, z + j * depth * .44, .28, h, .31, wood)
    }
    box(x, y + h - .18, z, width + 1.95, .51, depth + 2.98, dark)
    box(x, y + h + .08, z, width + 2.41, .12, depth + 3.23, wood)
    for (const s of sides) {
      lamp(x + pitch * s * (small ? .86 : 1.27), y + h - (small ? 1.05 : 1.65), front + 1.36, small ? .32 : .59)
      if (small) {
        box(x + s * width / 2, y + 2.5, z, .24, 1.86, 2.37, wood)
        paint(cube.clone().scale(.07, 1.55, 2.05).translate(x + s * (width / 2 + .14), y + 2.5, z), 0xc29656, 11)
      }
    }
    roof(x, y + h + .19, z, width + 3.8, depth + 4.2, cap)
  }

  // Bronze armillary on a stepped plinth opposite the casting furnace.
  platform(workshop)
  pavilion(0, floor, -9, 25, 15, 7.34, 5.3, 5)
  box(0, 6.44, -.04, 7.49, 2.13, .45, dark)
  box(0, 7.5, 0, 7.8, .17, .64, gold)
  for (const s of sides) {
    const x = s * 18.3
    box(x, 1.2, -6, 4.6, 2, 5.24, stone)
    paint(new T.CylinderGeometry(1.37, 2.26, 10.4, 8).translate(x, 7.4, -6).toNonIndexed(), slate)
    for (let i = 0; i < 4; i++) {
      const w = 4.88 - .46 * i
      box(x, 2.2 + i * 3.37, -6, w, .34, w, bronze)
      box(x, 2.36 + i * 3.37, -6, w + .09, .088, w + .09, gold)
    }
    box(x, 12.91, -6, 2.82, .7, 2.82, 0xff7d20)
    roof(x, 13.63, -6, 4.85, 4.85, 1.8)
    for (let i = 0; i < 3; i++) box(17 * s, floor + .016, 12.25 + .63 * i, 17, .033, .057, gold)
  }
  const orb = new T.Vector3(-11, 4.56, 6)
  for (let i = 0; i < 3; i++) {
    const r = 3.06 - i * .45
    paint(new T.CylinderGeometry(r, r + .14, .34, 12).translate(-11, .45 + i * .34, 6).toNonIndexed(), i === 1 ? bronze : slate)
  }
  for (const s of sides)
    line([new T.Vector3(-11 + 1.22 * s, 1.17, 6), new T.Vector3(-11 + 3.26 * s, 4.56, 6)], .15, bronze)
  paint(new T.TorusGeometry(3.32, .135, 6, 52).translate(orb.x, orb.y, orb.z).toNonIndexed(), bronze)
  for (let i = 0; i < 12; i++) {
    const a = Math.PI * i / 6
    paint(cube.clone().scale(.28, .52, .39).translate(0, 3.24, 0).rotateZ(a).translate(-11, 4.56, 6), gold)
  }
  const profile = [[1.96,0],[1.96,.36],[1.45,.41],[1.37,.88],[1.89,1.34],[2.05,2.2],[1.87,2.69],
    [1.35,3.15],[1.75,3.24],[1.78,3.5],[1.19,3.63],[.78,4.25],[.57,4.31],[.41,4.79]]
  paint(new T.LatheGeometry(profile.map(([r,h]) => new T.Vector2(r,h)), 20).translate(12, floor, 5.7).toNonIndexed(), bronze)
  for (const s of sides)
    paint(new T.TorusGeometry(.66,.112,6,20).rotateY(s * .45).translate(12 + s * 1.85, 3.06, 5.7).toNonIndexed(), gold)
  for (let i = 0; i < 12; i++)
    paint(cube.clone().scale(.38,.61,.14).translate(0, 2.27, 2.01).rotateY(Math.PI * i / 6).translate(12,0,5.7), 0xfe7018, 12)
  const forge = finish(workshop)
  // Only the inner rings move. Their pivot is the centre of the bronze frame.
  for (const tilt of [.86, 1.62, 2.4]) {
    const r = 3.32 - tilt * .39
    paint(new T.TorusGeometry(r, .103, 6, 52).rotateX(tilt).rotateY(tilt * .84).toNonIndexed(), gold)
  }
  paint(new T.SphereGeometry(.69, 18, 12).toNonIndexed(), 0xdd7b21, 12)
  const armillary = finish()
  armillary.position.copy(orb)
  forge.add(armillary)

  // The lecture court has a shallow stone rostrum and a clear centre lane.
  platform(lecture)
  box(0, .94, -10.2, 35, 1.32, 20.8, stone)
  box(0, 1.6, -10.2, 35.35, .16, 20.8, 0xb7a891)
  for (let j = 0; j < 7; j++)
    box(0, floor + (j + 1) * .1, 2.8 - j * .4, 15.8, (j + 1) * .2, .4, 0x9b8a70)
  pavilion(0, 1.68, -12.2, 30, 14, 8.1, 4.83, 7)
  pavilion(0, 12.14, -12.2, 20, 10, 5.25, 5.3, 5)
  box(0, 12.24, -12.2, 22.7, .52, 13.22, dark)
  for (let i = -7; i <= 7; i++) box(i * 1.6, 13, -5.72, .18, 1.33, .18, red)
  for (const h of [12.77, 13.52]) box(0, h, -5.72, 22.6, .16, .17, wood)
  box(-2.7, 2.4, -.86, 3.34, .15, 1.16, wood)
  box(-2.7, 2.51, -.86, 1.29, .07, .75, 0xd9b882, .08)
  for (const s of sides) box(-2.7 + s * 1.39, 2, -.86, .18, .72, .91, dark)
  box(0, 8.35, -3.7, 8.13, 2.32, .49, dark)
  box(0, 9.55, -3.7, 8.44, .15, .69, gold)
  for (const s of sides) {
    const x = 14 * s
    post(x, floor, 6, 8.5, .19, dark)
    box(x, 8.37, 6, 2.85, .17, .22, gold)
    box(x, 5.69, 6, 2.13, 5.22, .09, 0xac561f)
    for (const t of sides) box(x + t * .94, 5.69, 6, .067, 5.2, .13, gold)
    for (const r of [.58, .74])
      paint(new T.TorusGeometry(r, .044, 4, 32).translate(x, 6.36, 6.065).toNonIndexed(), 0xf4d486)
    for (const t of [-1, 0, 1]) box(x + .53 * t, 2.54, 6, .27, t ? 1.12 : 1.55, .086, 0xb0471b)
    for (let i = 0; i < 4; i++) {
      const u = (3.8 + 2.15 * i) * s
      for (const z of [6.1, 9.4]) {
        paint(new T.CylinderGeometry(.56, .6, .072, 16).translate(u, .318, z).toNonIndexed(), 0xb58a55, 13)
        ring(u, .356, z, .53, .052, 0x6a4332)
      }
    }
    post(s * 6, 1.68, .45, 1.23, .26, bronze)
    lamp(s * 6, 3.25, .45, .32)
    box(s * 6, 4.04, .45, 1.02, .15, 1.02, bronze)
  }
  for (const r of [3.56, 3.82, 4.26]) ring(0, floor + .024, 17, r, .103, r < 4 ? gold : slate)
  for (let i = 0; i < 8; i++) {
    const angle = Math.PI * i / 4
    for (let j = 0; j < 3; j++) {
      const broken = i & (1 << j)
      for (const sign of broken ? sides : [0]) {
        paint(cube.clone().scale(broken ? .65 : 1.56, .024, .155).translate(sign * .455, 0, 2.29 + j * .39)
          .rotateY(angle).translate(0, floor + .014, 17), bronze)
      }
    }
  }
  const school = finish(lecture)

  platform(quarters)
  for (const [x, z] of houses) {
    pavilion(x, floor, z, 11.75, 7.1, 4.36, 3.18, 3)
    box(x, .39, z + 4.19, 12.42, .22, 1.47, 0x795636)
    box(x, 4.38, z + 4.79, 12.62, .25, .25, wood)
    for (const s of sides) {
      const u = x + s * 4.2
      box(u, .89, z + 4.77, 3.7, .13, .16, wood)
      for (const t of sides) box(u + t * 1.68, .76, z + 4.77, .12, .74, .13, dark)
    }
  }
  // A pulley, rope, bucket and a line of robes mark the shared wash yard.
  paint(new T.CylinderGeometry(1.73, 1.8, .92, 16).translate(-3, .74, -2).toNonIndexed(), stone)
  paint(new T.CylinderGeometry(1.34, 1.34, .04, 24).translate(-3, 1.2, -2).toNonIndexed(), 0x21393b)
  ring(-3, 1.23, -2, 1.86, .5, 0xbaaa8e)
  for (const s of sides) {
    post(-3 + 1.54 * s, 1.13, -2, 2.3, .14, wood)
    post(-20 + 5.36 * s, floor, 9, 2.96, .11, wood)
  }
  box(-3, 3, -2, 3.87, .19, .22, wood)
  box(-2.8, 2.08, -2, .04, 1.89, .04, bronze)
  paint(new T.CylinderGeometry(.39, .31, .63, 10).translate(-2.8, 1.65, -2).toNonIndexed(), wood)
  roof(-3, 3.52, -2, 4.34, 3.03, 1.32)
  line([new T.Vector3(-25.4, 3.16, 9), new T.Vector3(-20, 2.81, 9), new T.Vector3(-14.6, 3.16, 9)], .043, dark)
  for (let i = -2; i <= 2; i++) {
    const x = -20 + 1.77 * i, y = 2.04 + Math.abs(i) * .115
    const tint = [0xa39374, 0xc38d28, 0xcbb886, 0x577474, 0x9b671a][i + 2]
    box(x, y, 9, 1.06, 1.64, .055, tint)
    for (const s of sides) box(x + .618 * s, y + .48, 9, .31, .52, .068, tint)
    box(x, y - .67, 9, 1.07, .074, .061, dark)
  }
  const homes = finish(quarters)

  const bridges = spans.map(span => {
    const { east, start, end, cross } = span
    const length = end - start, count = Math.ceil(length / .62)
    const center = (end + start) / 2
    const origin = new T.Vector3(east ? center : cross, (span.from.y + span.to.y) / 2, east ? cross : center)
    const point = (u: number, v: number, h: number) => new T.Vector3(
      east ? u : v, spanHeight(span, center + u) - origin.y + h, east ? v : u)
    // Tilt each plank to its two walking heights. End planks meet the paving
    // without a vertical lip, even on the steep side of the lower bridge.
    for (let i = 0; i < count; i++) {
      const run = length / count, a = start + run * i
      const rise = spanHeight(span, a + run) - spanHeight(span, a)
      const p = point(a + run * .5 - center, 0, -.123)
      paint(cube.clone().scale(Math.hypot(run, rise) - .017, .24, 4.43)
        .rotateZ(Math.atan2(rise, run)).rotateY(east ? 0 : -Math.PI / 2).translate(p.x, p.y, p.z),
        i % 3 ? 0x80482a : 0x915c36, 8)
    }
    const bays = Math.ceil(length / 3.3)
    for (const s of sides) {
      const rope = [], support = [], chain = []
      for (let j = 0; j <= bays; j++) {
        const t = j / bays, u = length * (t - .5)
        const crown = 1.66 + 1.88 * (2 * t - 1) ** 2
        const p = point(u, s * 2.05, 0)
        support.push(point(u, s * 1.6, -.31))
        rope.push(point(u, s * 2.05, 1.06))
        chain.push(point(u, s * 2.05, crown))
        const terminal = !j || j === bays
        if (terminal || j % 6 === 0) {
          const h = terminal ? 3.73 : 2.21
          post(p.x, p.y - .39, p.z, h + .39, terminal ? .24 : .14, wood)
          box(p.x, p.y + h, p.z, .74, .22, .74, bronze)
          lamp(p.x + (east ? 0 : s * .51), p.y + h - .72, p.z + (east ? s * .51 : 0), .274)
        } else {
          box(p.x, p.y + (crown - .39) / 2, p.z, .092, crown + .39, .092, bronze)
        }
        if (s === 1) box(east ? u : 0, p.y - .42, east ? 0 : u, .28, .31, 5.03, dark, east ? 0 : Math.PI / 2)
      }
      line(rope, .085, 0xae8556)
      line(chain, .126, bronze)
      line(support, .19, dark)
    }
    const bridge = finish()
    bridge.position.copy(origin)
    return bridge
  })
  // Flagstones follow the actual cross-sections, including the transverse
  // joints around bends. The entire path and its furnishings batch together.
  const origin = new T.Vector3(teaHouse.x, teaHouse.y, teaHouse.z)
  function edge(z: number, side: number, h = 0) {
    return new T.Vector3(laneCenter(z) + side * laneWidth(z), laneHeight(z) + h, z).sub(origin)
  }
  const n = 248
  const stones = [0xb6a994,0x9f9786,0xaba18d,0xafa692,0x968f80]
  const joint = (i: number) => laneStart + (laneEnd-laneStart)*i/n
  for (let j = 0; j < n; j++) {
    const split = .24 * Math.sin(17*j)
    for (const [a,b] of [[-1,-.86],[-.86,split-.28],[split-.28,split+.28],[split+.28,.86],[.86,1]]) {
      const border = (a === -1 && Math.abs(joint(j)-teaHouse.z)>2.1) || b === 1
      const geo = cube.clone()
      const p = geo.attributes.position
      for (let i = 0; i < p.count; i++) {
        const z = joint(j + (p.getZ(i) > 0 ? .991 : .009))
        const side = p.getX(i) > 0 ? b-.003 : a+.003
        const q = edge(z, side, p.getY(i) < 0 ? -.75 : border ? .075 : 0)
        p.setXYZ(i,q.x,q.y,q.z)
      }
      geo.computeVertexNormals()
      paint(geo, border ? 0x786e60 : stones[(j*3 + Math.round(3+2*a))%stones.length])
    }
    if (j % 19 === 4 || j === n-4) {
      for (const s of sides) {
        const p = edge(joint(j), s*1.045)
        box(p.x,p.y+.25,p.z,.51,1.52,.51,slate)
        box(p.x,p.y+1,p.z,.79,.16,.79,stone)
        box(p.x,p.y+1.32,p.z,.47,.58,.47,0xffcb71)
        for (const sign of sides) for (const k of sides)
          box(p.x+.23*sign,p.y+1.34,p.z+.23*k,.052,.6,.052,dark)
        paint(new T.CylinderGeometry(.21,.69,.34,4).rotateY(Math.PI/4)
          .translate(p.x,p.y+1.76,p.z).toNonIndexed(),0x3f4a49)
        box(p.x,p.y+1.98,p.z,.165,.18,.165,gold)
      }
    }
    if (j%4 === 0 && (j>8 && j<91 || j>133 && j<236)) {
      const p = edge(joint(j),1.02)
      box(p.x,p.y+.27,p.z,.17,1.72,.17,wood)
      box(p.x,p.y+1.14,p.z,.22,.12,.22,bronze)
      for(const h of [.47,1.01]) line([edge(joint(j),1.02,h),edge(joint(j+4),1.02,h)],.066,wood)
    }
  }
  // An open tea pavilion halfway down the slope with stone stools and a
  // low table. Leave the downhill side open towards the suspension bridge.
  box(0,-.83,0,8.2,1.59,7.5,stone)
  box(0,.04,0,8.48,.21,7.72,slate)
  box(7,-.335,0,5.84,.78,3.65,stone)
  for (const s of sides) {
    for (const k of sides) post(s*3.49,.14,k*3.2,4.1,.18)
    for (const x of [-2.57,2.57]) lamp(x,3.34,s*3.2,.35)
    box(0,4.12,3.2*s,8.08,.34,.36,dark)
    box(3.49*s,4.12,0,.36,.34,7.37,dark)
    box(0,.64,3.12*s,6.52,.2,.56,wood)
    for (const x of [-2.6,2.6]) box(x,.37,3.12*s,.41,.42,.37,wood)
    paint(new T.CylinderGeometry(.41,.34,.61,10).translate(0,.45,s*1.61).toNonIndexed(),stone)
  }
  roof(0,4.35,0,10.35,9.7,2.57)
  paint(new T.CylinderGeometry(.72,.89,.81,10).translate(0,.53,0).toNonIndexed(),slate)
  paint(new T.CylinderGeometry(1.17,1.17,.15,16).translate(0,1,0).toNonIndexed(),stone)
  // Glazed cups, a clay kettle and a stack of books.
  for (const s of sides) {
    paint(new T.CylinderGeometry(.116,.072,.125,10).translate(.26,1.14,s*.49).toNonIndexed(),0xcbe1c1)
    paint(new T.CircleGeometry(.099,10).rotateX(-Math.PI/2).translate(.26,1.204,s*.49).toNonIndexed(),0x754018)
  }
  paint(new T.SphereGeometry(.245,12,8).scale(1,.74,1).translate(.1,1.235,0).toNonIndexed(),0x924120)
  paint(new T.CylinderGeometry(.073,.155,.07,12).translate(.1,1.408,0).toNonIndexed(),0xb75c2d)
  paint(new T.SphereGeometry(.042,8,5).translate(.1,1.47,0).toNonIndexed(),0x824328)
  paint(new T.TorusGeometry(.164,.027,6,16).translate(-.1,1.27,0).toNonIndexed(),0x71331c)
  paint(new T.CylinderGeometry(.043,.086,.27,8).rotateZ(-.91).translate(.37,1.31,0).toNonIndexed(),0x924120)
  for (let i=0;i<3;i++) box(-.54,1.115+i*.072,.29,.46,.064,.29,i%2 ? 0xc5ac7f : 0x435864,i*.143)
  const lane = finish()
  lane.position.copy(origin)
  cube.dispose()
  return { forge, armillary, school, homes, bridges, lane }
}
