import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const { sin, cos, PI, abs } = Math
const { smoothstep } = T.MathUtils

// Feet straddle the midrib at the origin. The tip points down local -Z,
// and the end of the stalk is the attachment point during summoning.
export const flyingLeaf = { build: makeLeaf, grip: 1.69 }

export function leafGeometry(compact = false) {
  const parts: T.BufferGeometry[] = []
  const rows = compact ? 36 : 72, cols = compact ? 8 : 18
  const positions: number[] = [], colors: number[] = [], indices: number[] = []
  const base = new T.Color(0x146135), green = new T.Color(0x62b447), edge = new T.Color(0xbde775)
  const shade = new T.Color()

  // The same surface parametrisation places the underside, veins and margin.
  function point(t: number, u: number, below = false) {
    const span = Math.max(.001, sin(PI * t)) ** .72
    const tip = 1 - smoothstep(t, 0, .49)
    const heel = smoothstep(t, .73, 1)
    const v = abs(u)
    const teeth = 2 * PI * 12 * t + .21 * u
    const serration = (.85 * sin(teeth) - .34 * sin(2 * teeth)) * v ** 5
    const w = .676 * span * (.57 + .86 * t + .054 * serration + .034 * u * sin(14 * t))
    const fold = .027 * sin(49 * t + 7 * v) + .017 * sin(17 * t + 3 * u)
    const x = w * u + .078 * tip - .04 * heel
    const y = -.014 + .263 * tip + .115 * heel
      + span * (.116 * v * v - .056 * v + fold * v + .023 * u * sin(11 * t))
      - (below ? .009 + .058 * span * (1 - v ** 2) : 0)
    return new T.Vector3(x, y, -2.31 + t * 3.57 - .039 * span * serration)
  }
  const stride = cols + 1
  const offset = stride * (rows + 1)
  for (const lower of [false, true]) {
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
      const t = j / rows, u = 2 * i / cols - 1
      const p = point(t, u, lower)
      positions.push(p.x, p.y, p.z)
      const ripple = sin(49 * t + 7 * abs(u)) + .6 * sin(13 * u - 35 * t)
      const tone = .29 + .22 * abs(u) + .12 * ripple + .13 * cos(19 * t + u)
      shade.copy(base).lerp(green, tone).lerp(edge, .41 * abs(u) ** 8)
      if (lower) shade.multiplyScalar(.75)
      colors.push(shade.r, shade.g, shade.b)
      if (i === cols || j === rows) continue
      const a = j * stride + i + (lower ? offset : 0), b = a + stride
      if (lower) indices.push(a, a + 1, b, b, a + 1, b + 1)
      else indices.push(a, b, a + 1, b, b + 1, a + 1)
    }
  }
  function rim(a: number, b: number) {
    indices.push(a, a + offset, b, b, a + offset, b + offset)
  }
  for (let j = 0; j < rows; j++) {
    rim(j * stride, (j + 1) * stride)
    rim((j + 1) * stride + cols, j * stride + cols)
  }
  for (let i = 0; i < cols; i++) {
    rim(i + 1, i)
    rim(rows * stride + i, rows * stride + i + 1)
  }
  const blade = new T.BufferGeometry()
  blade.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  blade.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  blade.setIndex(indices)
  blade.computeVertexNormals()
  parts.push(blade)

  function stem(path: T.Vector3[], radius: number, end: number, tint: number) {
    // Sample exactly at the authored points so the gold wire follows
    // every notch in the leaf, including on the low-poly crowd version.
    const sides = compact ? 4 : 6
    const p: number[] = [], n: number[] = [], c: number[] = [], triangles: number[] = []
    const tangent = new T.Vector3(), across = new T.Vector3(), up = new T.Vector3()
    const v = new T.Vector3(), normal = new T.Vector3()
    for (let i = 0; i < path.length; i++) {
      tangent.subVectors(path[Math.min(i + 1, path.length - 1)], path[Math.max(i - 1, 0)]).normalize()
      across.set(tangent.z, 0, -tangent.x).normalize()
      up.crossVectors(tangent, across)
      const r = radius + (end - radius) * i / (path.length - 1)
      for (let j = 0; j < sides; j++) {
        const a = 2 * PI * j / sides
        normal.copy(up).multiplyScalar(cos(a)).addScaledVector(across, sin(a))
        v.copy(path[i]).addScaledVector(normal, r)
        p.push(v.x, v.y, v.z)
        n.push(normal.x, normal.y, normal.z)
        shade.setHex(tint).multiplyScalar(.76 + .24 * normal.y)
        c.push(shade.r, shade.g, shade.b)
        if (i === 0) continue
        const left = (i - 1) * sides + j, right = (i - 1) * sides + (j + 1) % sides
        triangles.push(left, left + sides, right, right, left + sides, right + sides)
      }
    }
    const tube = new T.BufferGeometry()
    tube.setAttribute('position', new T.Float32BufferAttribute(p, 3))
    tube.setAttribute('normal', new T.Float32BufferAttribute(n, 3))
    tube.setAttribute('color', new T.Float32BufferAttribute(c, 3))
    tube.setIndex(triangles)
    parts.push(tube)
  }
  const mid = Array.from({length: rows / 2}, (_, i) => point(1 - i * 2 / rows, 0))
  stem(mid, .034, .004, 0xb3df68)
  stem([point(.97, 0), point(1, 0), new T.Vector3(-.049, .086, 1.43),
    new T.Vector3(-.02, .04, 1.57), new T.Vector3(0, 0, 1.64),
    new T.Vector3(0, 0, flyingLeaf.grip)], .039, .026, 0xadca50)
  const count = compact ? 7 : 10
  for (const side of [-1, 1]) {
    const margin = Array.from({length: rows + 1}, (_, i) => point(i / rows, side))
    stem(margin, .004, .008, 0xffdb79)
    for (let i = 0; i < count; i++) {
      const start = .2 + i / count * .79 + .008 * side
      const segments = compact ? 6 : 16
      const vein = Array.from({length: segments + 1}, (_, j) => {
        const v = j / segments
        return point(start - .078 * v - .073 * v ** 2, side * v * .973)
      })
      stem(vein, compact ? .017 : .012, .002, 0x99d759)
      if (!compact) {
        const branch = Array.from({length: 7}, (_, j) => {
          const v = j / 6
          return point(start - .035 - .12 * v, side * (.34 + .36 * v))
        })
        stem(branch, .005, .001, 0x80b957)
      }
    }
  }
  return mergeGeometries(parts)
}

function makeLeaf(group: T.Group, environment?: T.Texture) {
  const clock = { value: 0 }, wind = { value: 0 }, bank = { value: 0 }
  const material = new T.MeshStandardMaterial({
    vertexColors: true, roughness: .43, metalness: .08, emissive: 0x031a05,
    envMap: environment ?? null, envMapIntensity: .51,
  })
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { clock, wind, bank })
    shader.vertexShader = 'uniform float clock,wind,bank;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      float t=smoothstep(.4,2.25,abs(position.z));
      float ripple=sin(clock*2.6+position.z*4.1+position.x*2.);
      transformed.y+=(t+position.x*position.x)*(.014+.031*wind)*ripple+.066*position.x*bank;
    `)
  }
  const leaf = new T.Mesh(leafGeometry(), material)
  leaf.name = 'qingye'
  group.add(leaf)
  return (_t: number, turn: number, power: number, dt: number, reset: boolean) => {
    if (reset) clock.value = 0
    clock.value += dt * (1 + power)
    wind.value = power
    bank.value = turn
  }
}
