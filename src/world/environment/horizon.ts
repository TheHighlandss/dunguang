import * as T from 'three'
import { basinZ, ground, noise, type Terrain } from '../valley.ts'
import type { WorldUniforms } from '../scenery.ts'
import { makeOutposts, river, type DistantGrove } from './outposts.ts'

const { smoothstep, lerp } = T.MathUtils
const spacing = 16,
  nearRows = 23,
  distantRows = 13

// Looking out from each side of the terrain grid, u runs to the right
// and d measures depth beyond the last playable terrain tile.
const faces = [
  { x: 0, z: 1, site: 'village', offset: -82 },
  { x: 1, z: 0, site: 'market', offset: -738 },
  { x: 0, z: -1, site: 'pass', offset: -946 },
  { x: -1, z: 0, site: null, offset: 0 },
] as const

function foothill(x: number, z: number) {
  const r = Math.hypot(x, z),
    east = x / r,
    south = z / r
  const a = noise(x * 0.0041, z * 0.0035)
  const b = noise(x * 0.011, z * 0.009)
  const fault = Math.abs(noise(x * 0.019 + b * 0.36, z * 0.017))
  const spine = 1 - Math.abs(noise(x * 0.006 + 0.42 * b, z * 0.006))
  const height = 72 + 112 * smoothstep(r, 1660, 2310)
  // Broad foothills in the south, narrow karst spires across the eastern sea,
  // and broken steps of red sandstone at the western end of the canyon.
  let relief = 66 * a + 59 * b + 156 * spine - 51 * fault
  relief = lerp(relief, 90 * a + 34 * b + 38 * spine - 9 * fault, smoothstep(south, 0.42, 0.88))
  const tower = smoothstep(a + b * 0.45, 0.01, 0.5) * (88 + 132 * spine)
  relief = lerp(relief, tower + 51 * b - 53 * fault - 24, smoothstep(east, 0.43, 0.82))
  const mesa = smoothstep(a + b * 0.34, -0.28, -0.08) + smoothstep(a + b * 0.34, 0.11, 0.24)
  relief = lerp(relief, 106 * mesa + 54 * b - 35 * fault - 46, smoothstep(-east, 0.46, 0.87))
  const far = smoothstep(r + 75 * a, 1850, 2320)
  const crest = far * (100 + 73 * a + b * 37 + 61 * noise(x * 0.036, z * 0.033))
  // Keep the opening in the cirque above the north-eastern cloud sea.
  const open = smoothstep(-south, 0.18, 0.68) * smoothstep(east, -0.25, 0.09)
  const back = smoothstep(r, 1930, 2380)
  const rough = 1 - 0.62 * smoothstep(south, 0.36, 0.86)
  const summit = rough * (41 * noise(x * 0.021, z * 0.032) + 17 * noise(x * 0.083, z * 0.066))
  const gap = smoothstep(east, 0.24, 0.87) * (1 - smoothstep(0.07, 0.44, Math.abs(south + 0.08)))
  const saddle = 1 - 0.41 * gap - 0.32 * smoothstep(south, 0.6, 0.97)
  return Math.max(12, (height * saddle + relief * (1 - 0.35 * back) + crest * saddle + summit) * (1 - 0.49 * open))
}

export function makeHorizon(
  scene: T.Scene,
  land: Terrain,
  uniforms: WorldUniforms,
  common: string,
  rock: T.ShaderMaterial,
  plant: DistantGrove
) {
  const edge = land.width / 2,
    count = land.map.image.width - 1
  const half = count / 2,
    stride = half + 1
  // All sides have the same topology. Fans join the fine inner rim to
  // the lower density strips without T-junctions along the streamed tiles.
  const indices: number[] = []
  for (let j = 1; j <= nearRows + distantRows; j++) {
    for (let i = 1; i <= half; i++) {
      const k = count + 1 + (j - 1) * stride + i
      if (j === 1) indices.push(2 * i - 2, 2 * i - 1, k - 1, 2 * i - 1, k, k - 1, 2 * i - 1, 2 * i, k)
      else indices.push(k - stride - 1, k - stride, k - 1, k - stride, k, k - 1)
    }
  }
  const index = new T.Uint16BufferAttribute(indices, 1)
  const material = new T.ShaderMaterial({
    uniforms,
    side: T.DoubleSide,
    defines: { OUTER_RANGE: 1 },
    vertexShader: `
      varying vec3 p, norm;
      varying vec2 soil;
      varying float shadow, hollow;
      attribute float lit;
      void main(){
        p=position;
        norm=normal;
        soil=uv;
        shadow=lit;
        hollow=0.;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader: rock.fragmentShader,
  })
  for (const { x, z, site, offset } of faces) {
    const world = (u: number, d: number, y: number) =>
      new T.Vector3(x * (edge + d) - z * (u + offset), y, basinZ + z * (edge + d) + x * (u + offset))
    // The flank rises past both ends of the valley. Let the ridge continue
    // across the back of the settlement instead of leaving it on a pedestal.
    function surface(u: number, d: number, h: number) {
      if (!site) return h
      const a = noise(u * 0.012, d * 0.018)
      const b = noise(u * 0.041, d * 0.035)
      const rise = smoothstep(Math.abs(u) + a * 31, 109, 294)
      const ridge = Math.max(rise, smoothstep(d, 296, 493))
      const flank = ridge * (94 + 63 * a + 22 * b)
      const taper = smoothstep(Math.abs(u) + 26 * a, 240, 489)
      if (site === 'village') {
        const bank = Math.abs(u - river(d))
        const fold = Math.max(0, bank - 64 + a * 12 + d * 0.05)
        const field = 141 + Math.floor(fold / 22) * 3.7 + a * 2 + b + flank
        const stream = smoothstep(d, 90, 128) * (1 - smoothstep(d, 308, 362))
        return lerp(field - 16 * (1 - smoothstep(bank, 7, 28)) * stream, h, taper)
      }
      if (site === 'market') {
        const hill = 78 + 0.39 * d + 0.00091 * u * u + a * 4 + b
        return lerp(hill + flank, h, taper)
      }
      const cleft = Math.abs(u + 31 * Math.sin(d * 0.015) + 31 * a)
      const bluff = smoothstep(cleft + 16 * b, 133, 249)
      const cut = 275 + 0.145 * d + 12 * a + 5 * b + bluff * (101 + 46 * a + 16 * b)
      return lerp(cut + 65 * smoothstep(d, 313, 440), h, smoothstep(cleft, 263, 506))
    }
    // Match each 3.25 m edge vertex, then use half the angular samples.
    // The last rows fan out to a round skyline instead of four square corners.
    const positions: number[] = [],
      soils: number[] = [],
      light: number[] = []
    for (let j = 0; j <= nearRows + distantRows; j++) {
      const n = j === 0 ? count : half
      for (let i = 0; i <= n; i++) {
        const t = (i * 2) / n - 1
        const end = 2480 / Math.sqrt(1 + t * t) - edge
        const d = j <= nearRows ? j * spacing : lerp(nearRows * spacing, end, ((j - nearRows) / distantRows) ** 1.29)
        const u = (edge + d) * t - offset
        const p = world(u, d, 0)
        const rim = j === 0 ? ground(p.x, p.z) : positions[6 * i + 1]
        const base = foothill(p.x, p.z - basinZ)
        const fade = (1 - smoothstep(d, 373, 708)) * (1 - smoothstep(Math.abs(t), 0.82, 1))
        const blend = smoothstep(d, 0, 98 + 23 * noise(p.x * 0.008, p.z * 0.007))
        p.y = lerp(rim, lerp(base, surface(u, d, base), fade), blend)
        p.y += blend * (1 - blend) * 35 * noise(p.x * 0.032, p.z * 0.028)
        light.push(lerp(j === 0 ? land.lightAt(p.x, p.z) : light[2 * i], 0.68 + 0.19 * noise(p.x * 0.01, p.z * 0.012), blend))
        positions.push(p.x, p.y, p.z)
        const weight = fade * blend * (1 - smoothstep(Math.abs(u), 160, 307))
        soils.push(site === 'pass' ? weight : 0, site === 'market' ? weight : 0)
      }
    }
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
    geo.setAttribute('uv', new T.Float32BufferAttribute(soils, 2))
    geo.setAttribute('lit', new T.Float32BufferAttribute(light, 1))
    geo.setIndex(index)
    geo.computeVertexNormals()
    geo.computeBoundingSphere()
    const mesh = new T.Mesh(geo, material)
    mesh.name = 'outer-range'
    scene.add(mesh)
    if (site) {
      // Interpolate the two actual triangles beneath each building and grove.
      // The first strip is the only one with a different stride.
      function sample(u: number, d: number) {
        const across = (((u + offset) / (edge + d) + 1) * half) / 2
        const i = Math.floor(across),
          j = Math.floor(d / spacing)
        const g = d / spacing - j
        // The grid widens outwards, so the horizontal unit changes with d.
        const f = ((across - i) * (edge + d)) / (edge + j * spacing)
        const k = count + 1 + stride * (j - 1) + i
        const height = (v: number) => positions[v * 3 + 1]
        if (f + g < 1) return height(k) * (1 - f - g) + height(k + 1) * f + height(k + stride) * g
        const right = ((i + 1 - across) * (edge + d)) / (edge + (j + 1) * spacing)
        return height(k + stride + 1) * (g - right) + height(k + 1) * (1 - g) + height(k + stride) * right
      }
      makeOutposts(scene, uniforms, common, site, plant, world, sample)
    }
  }
}
