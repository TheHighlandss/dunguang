import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { HallPlot } from './valley.ts'

// Bake each courtyard into a single static mesh, including beams and roof tiles.
export function makeHalls(scene: T.Scene, halls: HallPlot[], atmosphere: T.Material['onBeforeCompile']) {
  const cube = new T.BoxGeometry().toNonIndexed()
  const material = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
  material.onBeforeCompile = atmosphere
  const buildings = []
  for (const [cx, cz, cy, scale, levels, roofRidge] of halls) {
    const lookout = roofRidge !== undefined
    const ridge = roofRidge ?? 0
    const pieces: T.BufferGeometry[] = []
    function paint(geometry: T.BufferGeometry, color: number) {
      const count = geometry.attributes.position.count,
        c = new T.Color(color)
      const colors = new Float32Array(count * 3)
      for (let i = 0; i < count; i++) c.toArray(colors, i * 3)
      geometry.setAttribute('color', new T.BufferAttribute(colors, 3))
      geometry.deleteAttribute('uv')
      pieces.push(geometry)
    }
    function box(x: number, y: number, z: number, w: number, h: number, l: number, color: number) {
      paint(cube.clone().scale(w, h, l).translate(x, y, z), color)
    }
    const wood = 0x532a22,
      tile = 0x293635,
      stone = 0x888374,
      trim = 0xb58b4d
    box(0, -1, 0, 20, 2, 20, stone)
    for (let i = 0; i < 4; i++) box(0, 0.11 + i * 0.22, 0, 18 - i, 0.22, 18 - i, 0xada897)
    for (const s of [-1, 1]) {
      for (let i = -9; i <= 9; i += 1.5) {
        box(s * 9.6, 0.42, i, 0.18, 0.98, 0.18, stone)
        if (Math.abs(i) > 2.5) box(i, 0.42, s * 9.6, 0.18, 0.98, 0.18, stone)
      }
      box(s * 9.6, 0.77, 0, 0.15, 0.16, 18.4, stone)
    }
    for (let level = 0; level < levels; level++) {
      const y = 0.89 + level * 4.58,
        r = (ridge ? 4.3 : 6) - level * 0.63
      const last = level === levels - 1
      const width = r + ridge
      // Open watchtowers read against the sky. The broader summit halls
      // have a limewashed lower storey and a continuous tiled ridge.
      if (!lookout || !last || ridge)
        box(0, y + 1.8, 0, width * 1.64, 3.65, r * 1.64, lookout ? 0xddc6a3 : wood)
      box(0, y + 0.14, 0, width * 2.14, 0.28, r * 2.14, 0x41392d)
      for (const side of [-1, 1]) {
        if (lookout) {
          for (const k of [-1, 0, 1]) {
            box(side * width, y + 1.84, k * r, 0.43, 3.68, 0.43, wood)
            if (k !== 0) box(k * width * 0.4, y + 1.84, side * r, 0.34, 3.68, 0.34, wood)
          }
          for (const h of [1.02, 3.31]) {
            box(0, y + h, side * r, 2.26 * width, 0.26, 0.32, wood)
            box(side * width, y + h, 0, 0.32, 0.26, 2.26 * r, wood)
          }
          if (ridge || !last) box(0, y + 2.1, side * r * 0.83, width * 1.55, 1.55, 0.18, 0x5e4232)
          continue
        }
        for (let j = -3; j <= 3; j++) {
          const x = j * r * 0.315
          box(x, y + 1.88, side * r, 0.21, 3.76, 0.21, wood)
          box(side * r, y + 1.88, x, 0.21, 3.76, 0.21, wood)
          if (Math.abs(j) < 3) {
            box(x, y + 1.9, side * r * 0.829, r * 0.239, 1.97, 0.09, 0xffb866)
            box(side * r * 0.829, y + 1.9, x, 0.09, 1.97, r * 0.239, 0xffb866)
            for (let k = -1; k <= 1; k++) {
              box(x + k * r * 0.063, y + 1.9, side * r * 0.849, 0.064, 2, 0.064, wood)
              box(side * r * 0.849, y + 1.9, x + k * r * 0.063, 0.064, 2, 0.064, wood)
            }
          }
        }
        for (const h of [3.08, 3.36]) {
          box(0, y + h, side * r, 2.23 * r, 0.14, 0.24, wood)
          box(side * r, y + h, 0, 0.24, 0.14, 2.23 * r, wood)
        }
      }
      const cols = lookout ? 16 : 48, rows = lookout ? 5 : 10
      for (let side = 0; side < 4; side++) {
        const roof = new T.PlaneGeometry(1, 1, cols, rows)
        const pos = roof.attributes.position
        for (let i = 0; i < pos.count; i++) {
          const u = (i % (cols + 1)) * 2 / cols - 1,
            v = Math.floor(i / (cols + 1)) / rows
          const a = 1.4 * r * (1 - v * (last ? 0.989 : 0.52))
          pos.setXYZ(
            i,
            u * (a + (side % 2 ? 0 : ridge)),
            y +
              3.37 +
              v ** 2 * (last ? 3.45 : 1.62) +
              Math.abs(u) ** 5 * (1 - v) * 1.3 +
              ((i % (cols + 1)) % 2) * 0.048,
            a + (side % 2 ? ridge : 0)
          )
        }
        roof.rotateY((side * Math.PI) / 2)
        roof.computeVertexNormals()
        paint(roof.toNonIndexed(), tile)
        const points = []
        for (let i = 0; i <= cols; i += 2) points.push(new T.Vector3().fromBufferAttribute(pos, i))
        paint(new T.TubeGeometry(new T.CatmullRomCurve3(points), cols / 2, 0.105, 4, false).toNonIndexed(), 0x624634)
        const ribs = []
        for (let i = 0; i <= rows; i++) ribs.push(new T.Vector3().fromBufferAttribute(pos, i * (cols + 1)))
        paint(new T.TubeGeometry(new T.CatmullRomCurve3(ribs), rows, 0.107, 4, false).toNonIndexed(), trim)
      }
      if (last && ridge) {
        box(0, y + 6.85, 0, 2 * ridge + 0.8, 0.32, 0.32, tile)
        for (const side of [-1, 1]) box(side * ridge, y + 7.1, 0, 0.33, 0.9, 0.37, trim)
      } else if (last) {
        box(0, y + 7.3, 0, 0.17, 2.85, 0.17, trim)
        for (let i = 0; i < 6; i++) box(0, y + 6.86 + i * 0.24, 0, 0.86 - i * 0.11, 0.13, 0.86 - i * 0.11, trim)
      }
    }
    const mesh = new T.Mesh(mergeGeometries(pieces), material)
    mesh.position.set(cx, cy, cz)
    mesh.scale.setScalar(scale)
    scene.add(mesh)
    buildings.push(mesh)
    for (const p of pieces) p.dispose()
  }
  return buildings
}
