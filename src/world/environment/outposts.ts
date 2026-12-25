import * as T from 'three'
import type { WorldUniforms } from '../scenery.ts'

export function river(d: number) {
  return 37 * Math.sin(d * 0.022 + 0.4) + 18 * Math.cos(d * 0.033)
}

type Point = [u: number, height: number, depth: number]
export type DistantGrove = (anchors: number[], tints: number[]) => void
type Site = 'market' | 'village' | 'pass'

// Each vista has one opaque batch and one translucent batch. Neither is
// streamed in flight. Positions and light values are baked in world space.
export function makeOutposts(
  scene: T.Scene,
  uniforms: WorldUniforms,
  common: string,
  site: Site,
  plant: DistantGrove,
  world: (u: number, d: number, y: number) => T.Vector3,
  ground: (u: number, d: number) => number
) {
  const town = site === 'market'
  let seed = 871
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const positions: number[] = [],
    colors: number[] = [],
    indices: number[] = []
  const effects: number[] = [],
    coords: number[] = [],
    sprites: number[] = []
  const torch = 0xffac45,
    stream = 0x568f94
  function face(color: number, a: Point, b: Point, c: Point, e?: Point) {
    const i = positions.length / 3
    for (const [u, y, d] of e ? [a, b, c, e] : [a, b, c]) {
      const p = world(u, d, y)
      positions.push(p.x, p.y, p.z)
      colors.push(color >> 16, (color >> 8) & 255, color & 255, color === torch ? 255 : color === stream ? 128 : 0)
    }
    indices.push(i, i + 1, i + 2)
    if (e) indices.push(i, i + 2, i + 3)
  }
  function glow(u: number, y: number, d: number, w: number, h: number, kind: number) {
    const i = effects.length / 3
    for (const side of [-1, 1])
      for (const top of [0, 1]) {
        const p = world(u + w * side, d, y + h * top)
        effects.push(p.x, p.y, p.z)
        coords.push(side, top, kind)
      }
    sprites.push(i, i + 1, i + 2, i + 2, i + 1, i + 3)
  }
  function house(u: number, d: number, size: number, floors: number, angle: number) {
    const base = ground(u, d)
    const w = size,
      depth = size * (floors > 2 ? 0.88 : 0.63)
    const sn = Math.sin(angle),
      cs = Math.cos(angle)
    const point = (x: number, y: number, z: number): Point => [u + x * cs - z * sn, base + y, d + z * cs + x * sn]
    const wall = town ? (rand() < 0.32 ? 0xbc9261 : 0x893d23) : rand() < 0.6 ? 0xe6d3ac : 0xb79a71
    const roof = town ? 0x24313a : 0x384046
    let y = 0
    for (let j = 0; j < floors; j++) {
      const a = w * (1 - j * 0.085),
        b = depth * (1 - j * 0.085)
      const h = y + (j ? 0.56 : 0.77) * w
      for (const k of [-1, 1]) {
        const z = k * b * 0.83,
          x = k * a * 0.83,
          bottom = j ? y - w * 0.43 : -7
        face(wall, point(-a * 0.83, bottom, z), point(a * 0.83, bottom, z), point(a * 0.83, h, z), point(-a * 0.83, h, z))
        face(
          town ? 0x532c26 : 0x907662,
          point(x, bottom, -b * 0.83),
          point(x, bottom, b * 0.83),
          point(x, h, b * 0.83),
          point(x, h, -b * 0.83)
        )
        for (let l = -2; l <= 2; l++) {
          const l0 = (l * 0.29 - 0.096) * a,
            l1 = l0 + 0.19 * a,
            front = k * b * 0.844
          face(
            rand() > (town ? 0.21 : 0.54) ? torch : 0x40271c,
            point(l0, h - 0.46 * w, front),
            point(l1, h - 0.46 * w, front),
            point(l1, h - 0.18 * w, front),
            point(l0, h - 0.18 * w, front)
          )
        }
        // Raised corners, a shallow roll at the eaves, and a narrower ridge.
        const peak = h + (town ? 0.66 : 0.49) * b
        const ridge = floors > 2 ? 0.21 : 0.67
        for (let l = -2; l < 2; l++) {
          const edge = (i: number) => point(i * 0.59 * a, h + (Math.abs(i) === 2 ? 0.14 : 0) * b, k * b * 1.17)
          const crown = (i: number) => point(i * ridge * a * 0.5, peak, 0)
          face(k === 1 ? roof : 0x253035, edge(l), edge(l + 1), crown(l + 1), crown(l))
          const rim = (i: number) => point(i * 0.59 * a, edge(i)[1] - base - 0.069 * w, k * b * 1.17)
          face(town ? 0xd48b45 : 0x442d20, edge(l), edge(l + 1), rim(l + 1), rim(l))
        }
        face(
          0x414b52,
          point(k * a * 1.18, h + 0.14 * b, -1.17 * b),
          point(k * a * 1.18, h + 0.14 * b, 1.17 * b),
          point(k * a * ridge, peak, 0)
        )
      }
      if (town || rand() < 0.65) glow(u, base + h - 0.8 * w, d - b * 0.96, w * 1.48, 1.09 * w, 0)
      y = h + 0.13 * b
    }
    if (floors >= 4) face(0xc28b44, point(-0.095 * w, y, 0), point(0.095 * w, y, 0), point(0, y + w, 0))
  }
  const anchors: number[] = [],
    tints: number[] = []
  function grove(u: number, d: number, h: number) {
    const p = world(u, d, ground(u, d) - 2.5)
    const palette = [0x34442e, 0x54552a, 0x9f3614, 0xd86314, 0xf1ab25, 0x8f962f]
    const fall = rand() + 0.19 * Math.sin(u * 0.043) > 0.47
    const foliage = palette[Math.floor(rand() * (fall ? 4 : 2)) + (fall ? 2 : 0)]
    anchors.push(p.x, p.y, p.z, (fall ? 0 : 2) + Math.floor(rand() * 2))
    tints.push((foliage >> 16) / 255, ((foliage >> 8) & 255) / 255, (foliage & 255) / 255, h)
  }
  if (site === 'village') {
    for (let d = 98; d < 352; d += 4) {
      const bank = (v: number, s: number): Point => [river(v) + s * 31, 134, v]
      face(stream, bank(d, -1), bank(d, 1), bank(d + 4, 1), bank(d + 4, -1))
    }
    // A tiled arch bridge across the narrow reach of the river.
    const crossing = 198,
      center = river(crossing)
    for (let i = -10; i < 10; i++) {
      const arch = (j: number, top: boolean, side: number): Point => [
        center + j * 4.1,
        top ? 151 - 0.116 * j * j : 148 - 0.27 * j * j,
        crossing + side * 4.4,
      ]
      for (const k of [-1, 1]) face(0xae9670, arch(i, true, k), arch(i + 1, true, k), arch(i + 1, false, k), arch(i, false, k))
      face(0xddd0ad, arch(i, true, -1), arch(i + 1, true, -1), arch(i + 1, true, 1), arch(i, true, 1))
    }
    for (const k of [-1, 1]) {
      for (let j = -8; j <= 8; j += 2) {
        const x = center + j * 4.1,
          y = 151 - 0.116 * j * j,
          z = crossing + k * 4.4
        face(0xdec39c, [x - 0.54, y - 0.4, z], [x + 0.54, y - 0.4, z], [x + 0.54, y + 2, z], [x - 0.54, y + 2, z])
        if (j < 8) {
          const end = 151 - 0.116 * (j + 2) ** 2
          face(0xbe996f, [x, y + 1, z], [x + 8.2, end + 1, z], [x + 8.2, end + 1.65, z], [x, y + 1.65, z])
        }
      }
    }
    // Moored skiff under the stone arch.
    const dock = river(165) + 8
    face(0x4c3324, [dock - 10, 135, 164], [dock + 9, 135, 164], [dock + 7, 134, 169], [dock - 6, 134, 169])
    face(0x39241b, [dock - 10, 135, 164], [dock + 9, 135, 164], [dock + 7, 134, 164], [dock - 6, 134, 164])
    face(0xcfaf75, [dock - 3, 135, 166], [dock + 5, 135, 166], [dock + 4, 138, 167], [dock - 3, 138, 167])
    for (const [u, d] of [
      [-85, 156],
      [87, 247],
      [-106, 292],
      [99, 146],
    ]) {
      for (let j = 0; j < 9; j++) {
        const a = u + (j % 3) * 24 - 25 + rand() * 7,
          b = d + Math.floor(j / 3) * 21 - 23 + rand() * 8
        if (Math.abs(a - river(b)) < 40) continue
        house(a, b, 7.5 + rand() * 3.7, rand() < 0.3 ? 2 : 1, rand() * 0.67 - 0.34)
        if (j === 4) glow(a, ground(a, b) + 11, b, 34, 42 + rand() * 37, 1)
      }
    }
  } else if (town) {
    // Staggered shopfronts follow the bend of a rising market street.
    const lane = (d: number) => 19 * Math.sin(0.03 * d + 0.66)
    const road = (d: number, k: number): Point => {
      const u = lane(d) + k * 12
      return [u, ground(u, d) + 1.6, d]
    }
    for (let d = 109; d < 265; d += 6) {
      face(0xa38664, road(d, 1), road(d, -1), road(d + 6, -1), road(d + 6, 1))
      if (d % 12 === 1)
        for (const k of [-1, 1]) {
          const u = lane(d) + k * 12,
            y = ground(u, d) + 4
          face(torch, [u - 1, y, d], [u + 1, y, d], [u + 1, y + 2.4, d], [u - 1, y + 2.4, d])
          glow(u, y - 8, d, 10, 18, 0)
        }
    }
    for (const k of [-1, 1]) {
      for (let j = 0; j < 5; j++) {
        const stop = j === 0 ? 244 : 332 - j * 12
        for (let d = 109 + 12 * rand() + j * 4; d < stop; d += 19 + rand() * 13) {
          if (rand() < 0.19 && j !== 0) continue
          const u = k * (27 + j * 31 + rand() * 7) + lane(d) * (1 - j * 0.25)
          const levels = rand() < 0.11 ? 3 : rand() < 0.51 ? 2 : 1
          house(u, d, 8 + rand() * 5, levels, Math.atan(0.39 * Math.cos(d * 0.03 + 0.66)) + 0.5 * rand() - 0.25)
        }
      }
    }
    house(lane(282), 282, 23, 5, 0)
    house(-82, 325, 16, 3, 0.31)
    // The gate straddles the street, leaving the road clear below it.
    const entrance = lane(110),
      bottom = ground(entrance, 110)
    for (const k of [-1, 1]) {
      const x = entrance + 12 * k
      face(
        0x7e2617,
        [x - 1.4, bottom - 3, 110],
        [x + 1.4, bottom - 3, 110],
        [x + 1.4, bottom + 17, 110],
        [x - 1.4, bottom + 17, 110]
      )
      glow(x, bottom + 3, 108, 10, 17, 0)
    }
    face(
      0x8a3920,
      [entrance - 14, bottom + 12, 110],
      [entrance + 14, bottom + 12, 110],
      [entrance + 14, bottom + 17, 110],
      [entrance - 14, bottom + 17, 110]
    )
    face(
      0x202d32,
      [entrance - 21, bottom + 17, 106],
      [entrance + 21, bottom + 17, 106],
      [entrance + 15, bottom + 22, 110],
      [entrance - 15, bottom + 22, 110]
    )
  } else {
    // A barren scree slope. The taller split rocks frame the hidden wind seal.
    for (let i = 0; i < 316; i++) {
      const u = (rand() - 0.5) * 345,
        d = 109 + rand() * 232
      const y = ground(u, d),
        r = 2 + rand() ** 3 * 10
      const h = Math.abs(u) > 80 && d > 211 && rand() < 0.23 ? r * 6 + 16 : r * (0.55 + rand())
      const top: Point = [u - r * 0.5, y + h, d]
      for (let j = 0; j < 5; j++) {
        const corner = (k: number, high: boolean): Point => [
          u + r * Math.cos(k * 1.25664) - (high ? r * 0.31 : 0),
          y + (high ? h * (0.67 + 0.19 * Math.sin(k * 1.25664 + i)) : -10),
          d + r * Math.sin(k * 1.25664),
        ]
        const a = corner(j, true),
          b = corner(j + 1, true)
        face(j < 2 ? 0x665443 : 0x896d51, a, b, corner(j + 1, false), corner(j, false))
        face(0xbba17c, a, b, top)
      }
    }
    glow(-8, 291, 273, 210, 168, 2)
  }
  if (site !== 'pass') {
    for (let i = 0; i < 360; i++) {
      const a = (rand() - 0.5) * 591,
        b = 54 + rand() * 291
      const populated = b > 105 && b < 316 && Math.abs(a) < 160
      if (populated && (rand() < 0.63 || Math.abs(a - (town ? 0 : river(b))) < 34)) continue
      const size = populated ? (town ? 15 : 10) : 21
      for (let j = 0; j < 7; j++) grove(a + rand() * 21 - 10, b + rand() * 16 - 8, 7 + rand() * size)
    }
    plant(anchors, tints)
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geo.setAttribute('tint', new T.Uint8BufferAttribute(colors, 4, true))
  geo.setIndex(indices)
  const material = new T.ShaderMaterial({
    uniforms,
    side: T.DoubleSide,
    vertexShader: `
      attribute vec4 tint;
      varying vec4 tone;
      varying vec3 p;
      void main(){
        tone=tint; p=position;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader:
      common +
      `
      varying vec4 tone;
      void main(){
        float grain=fbm(p.xz*.025+p.y*.017);
        vec3 base=tone.rgb*(.61+.57*grain);
        vec3 c=lighting(base);
        float dusk=.55*weather.y+weather.z;
        if(tone.a>.9) c+=vec3(1.49,.72,.143)*(.045+dusk);
        else if(tone.a>.4) {
          float wave=fbm(p.xz*vec2(.012,.093)+time*.013);
          float ripple=texture2D(noiseMap,p.xz*vec2(.007,.04)+time*.017).b;
          c=lighting(mix(vec3(.056,.232,.233),vec3(.46,.66,.68),wave));
          c+=smoothstep(.55,.73,wave+.33*(ripple-.5))*vec3(.72,.54,.31)*(1.-weather.z);
          c=mix(c,air(normalize(p-cameraPosition))*.86,.22);
          c*=.9+.1*sin(.43*p.x+wave*3.);
        }
        gl_FragColor=vec4(aerialPerspective(c,p),1.);
      }`,
  })
  geo.computeBoundingSphere()
  const mesh = new T.Mesh(geo, material)
  mesh.name = site
  scene.add(mesh)
  const veil = new T.BufferGeometry()
  veil.setAttribute('position', new T.Float32BufferAttribute(effects, 3))
  veil.setAttribute('coord', new T.Float32BufferAttribute(coords, 3))
  veil.setIndex(sprites)
  veil.computeBoundingSphere()
  scene.add(
    new T.Mesh(
      veil,
      new T.ShaderMaterial({
        uniforms,
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        forceSinglePass: true,
        vertexShader: `
      attribute vec3 coord;
      varying vec3 p, v;
      void main(){
        p=position; v=coord;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
        fragmentShader:
          common +
          `
      varying vec3 v;
      void main(){
        float x=v.x, t=v.y;
        float a=(1.-smoothstep(.67,1.,abs(x)))*smoothstep(0.,.14,t)*(1.-smoothstep(.52,1.,t));
        vec3 c;
        if(v.z<.5){
          c=vec3(1.6,.68,.13);
          a=exp(-4.*x*x-13.*(t-.5)*(t-.5))*(weather.y*.43+weather.z)*.66;
        }else if(v.z<1.5){
          float wind=fbm(vec2(.24*x,.37*t-time*.018));
          float bend=x+t*.54+.33*(wind-.5);
          a*=exp(-bend*bend/(.015+.19*t*t))*wind*.91;
          c=lighting(vec3(.94,.91,.84));
        }else{
          float shear=x-.42*t*t+.11*sin(t*5.+time*.37)+.051*sin(t*9.+time*.72+x*5.);
          vec2 uv=vec2(shear*1.9,(t-time*.22)*.14);
          float sweep=fbm(uv)+.12*fbm(uv*2.8)+.16*(fbm(v.xy*1.4-time*.087)-.5);
          float gust=smoothstep(.28,.86,sin(time*.31));
          a*=(.06+.46*smoothstep(.52,.78,sweep))*(.59+.41*gust);
          c=vec3(.37,1.25,1.04);
        }
        a*=1.-smoothstep(480.,1290.,length(p-cameraPosition));
        gl_FragColor=vec4(c,a);
      }`,
      })
    )
  )
}
