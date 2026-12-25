import * as T from 'three'
import { leafGeometry } from '../character/leaf.ts'
import { noviceChest, capstanX, ferryPose, foremastX, legTime, sections, stopTime } from './ferry.ts'

interface ShipTools {
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: number, angle?: number): void
  paint(geo: T.BufferGeometry, color: number, surface?: number): void
  line(points: T.Vector3[], radius: number, color: number): void
  finish(): T.Mesh
  atmosphere: T.Material['onBeforeCompile']
}

const wood = 0x643823, dark = 0x351f1b, brass = 0xbd8c47, trim = 0xe0b66a
const lacquer = 0x73261b, tile = 0xc66335
const { lerp, smoothstep } = T.MathUtils

function hull({ box, paint, line }: ShipTools) {
  // Each band joins successive frames, sharing the exact deck profile
  // used by deckHeightAt. The belly narrows to a continuous keel below.
  const belts = [
    [0, -5.55, dark], [0.26, -5.53, brass], [0.3, -5.46, wood],
    [0.54, -5.09, brass], [0.56, -5.02, wood], [0.76, -4.11, brass],
    [0.78, -4.02, wood], [0.916, -2.94, brass], [0.93, -2.83, wood],
    [0.97, -2.09, 0x603324], [1, -1.28, brass], [1.006, -1.18, wood],
    [1.012, -0.46, brass], [1.018, -0.36, dark], [1.022, -0.26, trim],
    [1.024, -0.18, brass], [1, 0, 0x9e6039], [0, 0],
  ]
  const point = ([x, w, rise]: number[], [factor, y]: number[], s: number) =>
    [x * (1 + 0.035 * y), rise + y, w * s * factor]
  for (const s of [-1, 1]) {
    for (let b = 1; b < belts.length; b++) {
      const vertices = []
      for (let i = 1; i < sections.length; i++) {
        const p = point(sections[i - 1], belts[b - 1], s), q = point(sections[i], belts[b - 1], s)
        const r = point(sections[i], belts[b], s), t = point(sections[i - 1], belts[b], s)
        vertices.push(...p, ...q, ...t, ...q, ...r, ...t)
        if (i === 1 || i === sections.length - 1) {
          const [j, k] = i === 1 ? [p, t] : [q, r]
          vertices.push(...j, ...k, j[0], j[1], 0, ...k, k[0], k[1], 0, j[0], j[1], 0)
        }
      }
      const g = new T.BufferGeometry()
      g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
      g.computeVertexNormals()
      const color = belts[b - 1][2]
      paint(g, color, color === wood || color === 0x603324 ? 8 : undefined)
    }
    for (let i = 1; i < sections.length; i++) {
      const [x, w, h] = sections[i - 1], [u, v, k] = sections[i]
      if (x === -6) continue // boarding openings on both sides
      const raised = x < -15 || x >= 12
      const rail = raised ? 0.91 : 0.65
      const n = Math.ceil((u - x) / 2)
      for (let j = 0; j <= n; j++) {
        const t = j / n, z = lerp(w, v, t) * s
        box(lerp(x, u, t), lerp(h, k, t) + rail * 0.48, z, 0.15, rail, 0.19, dark)
      }
      for (const y of [0.16, rail - 0.14, rail]) {
        line([new T.Vector3(x, h + y, w * s), new T.Vector3((x + u) / 2, (h + k) / 2 + y, (w + v) * s / 2),
          new T.Vector3(u, k + y, v * s)], y === rail ? 0.108 : 0.072, y === rail ? trim : wood)
      }
      if (raised) {
        const face = new T.BufferGeometry()
        face.setAttribute('position', new T.Float32BufferAttribute([
          x, h, w * s, u, k, v * s, x, h + rail, w * s,
          u, k, v * s, u, k + rail, v * s, x, h + rail, w * s,
        ], 3))
        face.computeVertexNormals()
        paint(face, wood, 8)
      }
    }
  }
  for (const [x, w, y] of [sections[0], sections.at(-1)!]) {
    box(x, y + 0.43, 0, 0.21, 0.91, w * 2, wood)
    box(x, y + 0.91, 0, 0.29, 0.11, w * 2 + 0.2, trim)
  }
}

function pavilion({ box, paint, line }: ShipTools) {
  const center = -15.3
  // The upper roof has a long gable above a flared skirt. Bake the
  // corrugation into the slopes, keeping both roofs in the hull batch.
  function roof(y: number, half: number, depth: number, height: number, upper: boolean) {
    const columns = 104, rows = 10
    for (const side of [-1, 1]) {
      const plane = new T.PlaneGeometry(1, 1, columns, rows)
      const pos = plane.attributes.position
      const lip = []
      for (let i = 0; i < pos.count; i++) {
        const j = i % (columns + 1), u = 2 * j / columns - 1, v = Math.floor(i / (columns + 1)) / rows
        const end = upper ? smoothstep(v, 0, 0.49) * 2.15 : 1.52 * v
        const x = center + (half - end) * u
        const arch = (upper ? 0.86 : 0.54) * Math.abs(u) ** 6 * (1 - v)
        const top = y + arch + height * (0.34 * v + 0.66 * v * v)
        pos.setXYZ(i, x, top + 0.093 * (j % 2), side * depth * (1 - v))
        if (v === 0 && !(j % 4)) lip.push(new T.Vector3(x, top - 0.065, side * depth))
      }
      plane.computeVertexNormals()
      paint(plane.toNonIndexed(), tile, 2)
      line(lip, 0.1, 0x93411e)
      for (const end of [-1, 1]) {
        const hip = []
        const gable = []
        // Close the gable along the same curved edge as the tiles. In
        // particular the stepped ends should not show through from below.
        const x = center + end * (half - (upper ? 2.28 : 1.69))
        for (let j = 0; j <= rows; j++) {
          const p = new T.Vector3().fromBufferAttribute(pos, j * (columns + 1) + (end < 0 ? 0 : columns))
          hip.push(p)
          if (!j) continue
          const q = hip[j - 1]
          gable.push(x, y, q.z, x, q.y, q.z, x, p.y, p.z, x, y, q.z, x, p.y, p.z, x, y, p.z)
        }
        const panel = new T.BufferGeometry()
        panel.setAttribute('position', new T.Float32BufferAttribute(gable, 3))
        panel.computeVertexNormals()
        paint(panel, dark, 8)
        line(hip, 0.135, 0x89371e)
      }
      plane.dispose()
    }
    box(center, y + height, 0, 2 * (half - 2), 0.29, 0.36, 0xa84623)
    if (!upper) return
    for (const s of [-1, 1]) {
      const x = center + (half - 2.15) * s, top = y + height
      // Dark ceramic ridge ornaments curl inwards at the two ends.
      line([new T.Vector3(x, top, 0), new T.Vector3(x + s * 0.05, top + 0.48, 0),
        new T.Vector3(x - s * 0.32, top + 0.83, 0), new T.Vector3(x - s * 0.68, top + 0.89, 0)], 0.15, 0x383635)
      box(x, top + 0.25, 0, 0.47, 0.55, 0.44, 0x453c34)
      box(x, top - 1.26, 0, 0.16, 2.47, 0.22, lacquer)
      box(x, y + 0.18, 0, 0.17, 0.19, depth * 1.85, wood)
    }
  }
  for (const [y, half, depth, h] of [[0.05, 6.69, 3.09, 3.27], [3.78, 6.16, 2.88, 2.68]]) {
    box(center, y + h / 2, 0, half * 2, h, depth * 2, dark)
    box(center, y + 0.12, 0, half * 2 + 0.63, 0.37, depth * 2 + 0.62, wood)
    box(center, y + h - 0.17, 0, 2 * half + 1.8, 0.36, 2 * depth + 1.55, wood)
    for (const s of [-1, 1]) {
      for (let i = 0; i <= 7; i++) {
        const x = center + half * (i / 3.5 - 1)
        box(x, y + h / 2, s * (depth + 0.08), 0.16, h, 0.16, lacquer)
        if (i === 7) continue
        const middle = x + half / 7
        box(middle, y + h * 0.52, s * (depth + 0.02), half / 3.5 - 0.24, h * 0.53, 0.03, y < 1 ? 0xc1a182 : 0x7c4b35)
        for (let k = -3; k <= 3; k++)
          box(middle + k * 0.2, y + h * 0.52, s * (depth + 0.06), 0.091, h * 0.54, 0.08, wood)
      }
      for (let i = -2; i <= 2; i++) {
        const z = i * 1.16, x = center + (half + 0.06) * s
        box(x, y + h * 0.47, z, 0.12, h * 0.91, 1.07, lacquer)
        box(x + s * 0.07, y + h * 0.58, z, 0.05, h * 0.49, 0.88, 0x9d7150)
        for (let j = -2; j <= 2; j++) box(x + s * 0.12, y + h * 0.58, z + j * 0.16, 0.07, h * 0.51, 0.064, dark)
      }
    }
  }
  for (const s of [-1, 1]) {
    for (let j = 0; j < 8; j++) {
      const x = center + (j - 3.5) * 1.92, z = s * 3.72
      box(x, 1.63, z, 0.18, 3.26, 0.18, wood)
      box(x, 3.03, z, 0.68, 0.22, 0.49, dark)
      box(x, 6, z, 0.045, 0.62, 0.045, dark)
      paint(new T.SphereGeometry(1, 10, 8).scale(0.255, 0.39, 0.255).translate(x, 5.48, z).toNonIndexed(), 0xb51b12, -2)
      for (const y of [5.11, 5.85]) box(x, y, z, 0.26, 0.09, 0.26, brass)
      box(x, 4.97, z, 0.036, 0.24, 0.036, lacquer)
    }
    for (let i = -16; i <= 16; i++) {
      box(center + i * 0.46, 3.13, s * 4.12, 0.13, 0.12, 2.26, dark)
      box(center + i * 0.46, 6.14, s * 4.06, 0.13, 0.12, 2.5, dark)
    }
  }
  roof(3.21, 8.63, 5.33, 1.81, false)
  roof(6.22, 8.97, 5.58, 2.46, true)
  // A small red seal on the forward face, below the eave.
  box(-8.31, 2.59, 0, 0.12, 1.04, 1.03, dark)
  box(-8.23, 2.59, 0, 0.055, 0.94, 0.93, 0x9f301c)
  const stroke = (points: number[][]) =>
    line(points.map(([u, v]) => new T.Vector3(-8.19, 2.59 - v, -u)), 0.022, trim)
  stroke([[-0.37,-0.15],[-0.24,-0.15],[-0.12,-0.15]])
  stroke([[-0.24,-0.34],[-0.24,0],[-0.24,0.36]])
  stroke([[-0.38,0.15],[-0.24,-0.09],[-0.14,0.035]])
  stroke([[-0.16,0.33],[-0.08,0.11],[-0.07,-0.28],[0.28,-0.3],[0.31,0.18],[0.36,0.31],[0.4,0.19]])
  stroke([[-0.025,-0.14],[0.094,-0.17],[0.2,-0.21]])
  stroke([[0.09,-0.16],[0.09,0.08],[0.09,0.26]])
  stroke([[0,0.085],[0,-0.045],[0.185,-0.045],[0.185,0.086],[0,0.085]])
  stroke([[-0.05,0.29],[0.2,0.22],[0.235,0.29]])
}

export function paintedSilk() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const ink = canvas.getContext('2d')!
  ink.fillStyle = '#eadabe'
  ink.fillRect(0, 0, 512, 512)
  let seed = 574
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < 4200; i++) {
    ink.fillStyle = rand() > 0.48 ? '#6c3d2413' : '#fffcee38'
    const n = rand() * 41
    ink.fillRect(rand() * 512, rand() * 512, i % 2 ? 1 : n, i % 2 ? n : 1)
  }
  for (let i = 0; i <= 8; i++) {
    ink.fillStyle = '#77533836'
    ink.fillRect(i * 64, 0, 1.7, 512)
    const y = i * 64, shade = ink.createLinearGradient(0, y - 6, 0, y + 8)
    shade.addColorStop(0, '#743d1a00')
    shade.addColorStop(0.48, '#47291685')
    shade.addColorStop(1, '#743d1a00')
    ink.fillStyle = shade
    ink.fillRect(0, y - 6, 512, 14)
  }
  ink.strokeStyle = '#886e51'
  ink.lineWidth = 4
  ink.strokeRect(0, 0, 512, 512)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  return map
}

function rigging({ box, paint, line, atmosphere }: ShipTools, time: T.IUniform<number>, silkMap: T.Texture) {
  const positions = [], uv = [], indices = []
  // Both ends of every batten meet the same row of sail vertices.
  // The mast is off centre and the luff and leech taper at different rates.
  for (const [x, height, bottom, width, angle] of [
    [-26.5, 24.5, 7.46, 15.3, 0.69],
    [foremastX, 26.6, 6.91, 16.3, 0.79],
  ]) {
    const mast = new T.CylinderGeometry(0.147, 0.254, height, 12).translate(x, height / 2, 0)
    paint(mast.toNonIndexed(), dark)
    box(x, 0.93, 0, 0.74, 0.7, 0.74, wood)
    for (const y of [1.26, 1.45, height - 0.3]) box(x, y, 0, 0.48, 0.086, 0.48, brass)
    const sin = Math.sin(angle), cos = Math.cos(angle)
    const battens = [0.92, 0.96, 0.988, 1, 1, 0.969, 0.931, 0.89, 0.85]
    const columns = 20, rows = 48
    for (let j = 0; j <= rows; j++) {
      const t = j / rows, strip = Math.min(7, Math.floor(j / 6))
      const span = lerp(battens[strip], battens[strip + 1], j / 6 - strip)
      const beam = []
      for (let i = 0; i <= columns; i++) {
        const u = i / columns, along = (u - 0.61) * width * span
        const belly = 0.31 + 0.53 * Math.sin(Math.PI * u) * Math.sin(Math.PI * t)
        const px = x + along * sin + belly * cos, pz = along * cos - belly * sin
        const y = lerp(bottom, height - 1.48, t) + 0.82 * (u - 0.6)
        const n = positions.length / 3
        positions.push(px, y, pz)
        uv.push(u, t)
        if (i && j) indices.push(n - columns - 2, n - columns - 1, n, n - columns - 2, n, n - 1)
        if (j % 6 || i % 5) continue
        const p = new T.Vector3(px, y, pz)
        if (j === rows && (i === 0 || i === columns)) {
          const head = new T.Vector3(x, height, 0)
          const mid = head.clone().lerp(p, 0.5)
          mid.y -= 0.11
          line([head, mid, p], 0.028, dark)
        }
        beam.push(p)
      }
      if (beam.length) line(beam, j === 0 || j === rows ? 0.092 : 0.067, dark)
    }
  }
  const cloth = new T.BufferGeometry()
  cloth.setIndex(indices)
  cloth.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  cloth.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  cloth.computeVertexNormals()
  const material = new T.MeshLambertMaterial({ map: silkMap ?? null, side: T.DoubleSide, emissive: 0x423829 })
  material.onBeforeCompile = (shader, renderer) => {
    atmosphere(shader, renderer)
    shader.uniforms.time = time
    shader.vertexShader = 'uniform float time;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      float pocket=sin(uv.y*25.132741);
      float gust=sin(time*2.17-uv.x*5.1+position.x*.2+uv.y*7.);
      float bow=pocket*pocket*(.166+.072*gust+.024*sin(uv.x*102.+gust));
      transformed+=vec3(.74,0.,-.67)*bow;
    `).replace('#include <beginnormal_vertex>', `
      #include <beginnormal_vertex>
      objectNormal.y+=.27*sin(uv.y*50.26548);
      objectNormal.x+=.038*sin(uv.x*102.+time*1.4);
    `)
  }
  return new T.Mesh(cloth, material)
}


// One shared paddle, tapered from a round shaft to a flattened hardwood blade.
function paddle() {
  const positions = [], colors = [], indices = []
  const rings = [
    [-0.36, 0.12, 0.12, wood], [0.5, 0.146, 0.146, wood], [3.82, 0.114, 0.114, 0x81382a],
    [3.9, 0.132, 0.132, brass], [4.06, 0.132, 0.132, brass], [4.12, 0.121, 0.121, 0x713326],
    [6.76, 0.116, 0.114, 0x793727], [7.38, 0.41, 0.098, 0x873e2d],
    [8.32, 0.47, 0.091, 0x8d422f], [11.6, 0.522, 0.064, 0x763529], [11.67, 0.48, 0.01, 0x613023],
  ]
  for (const [z, w, h, paint] of rings) {
    const color = new T.Color(paint)
    for (let i = 0; i < 10; i++) {
      const angle = i * Math.PI / 5
      const j = positions.length / 3, k = i === 9 ? j - 9 : j + 1
      positions.push(w * Math.cos(angle), h * Math.sin(angle), z)
      const grain = i % 2 ? 0.79 : 1
      colors.push(color.r * grain, color.g * grain, color.b * grain)
      if (j >= 10) indices.push(j - 10, k - 10, k, j - 10, k, j)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setIndex(indices)
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.computeVertexNormals()
  return geo
}

function sweeps({ box, atmosphere }: ShipTools) {
  const ports: T.Vector3[] = []
  const count = 9
  for (let i = 0; i < count; i++) {
    const x = -17.4 + 3.87 * i
    const j = sections.findIndex(([end]) => end >= x)
    const [a, w, low] = sections[j - 1], [b, v, high] = sections[j]
    const t = (x - a) / (b - a), width = lerp(w, v, t)
    const u = x * (1 - 0.035 * 1.94), y = lerp(low, high, t) - 1.94
    for (const s of [-1, 1]) {
      const z = (width * 0.978 + 0.145) * s
      ports.push(new T.Vector3(u, y, z))
      box(u, y, z, 1.21, 1.19, 0.29, 0x1e1514)
      for (const edge of [-1, 1]) {
        box(u + 0.597 * edge, y, z, 0.106, 1.24, 0.43, brass)
        box(u, y + 0.578 * edge, z, 1.29, 0.106, 0.43, brass)
      }
    }
  }
  const material = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
  const stowed = { value: 0 }
  material.onBeforeCompile = (shader, renderer) => {
    atmosphere(shader, renderer)
    shader.uniforms.stowed = stowed
    shader.vertexShader = 'uniform float stowed;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      transformed.z=max(-.24,position.z-stowed);
    `)
  }
  const oars = new T.InstancedMesh(paddle(), material, ports.length)
  oars.instanceMatrix.setUsage(T.DynamicDrawUsage)
  oars.boundingSphere = new T.Sphere(new T.Vector3(0, -3.4, 0), 33)
  const pivot = new T.Object3D()
  function row(time: number) {
    const t = T.MathUtils.euclideanModulo(time, legTime)
    // Pull the blades through their sockets before the turn into either pier.
    const reach = smoothstep(t, stopTime + 1.9, stopTime + 5.2) * (1 - smoothstep(t, legTime - 5.2, legTime - 1.9))
    oars.visible = reach > 0
    if (!oars.visible) return
    stowed.value = 11.86 * (1 - reach)
    for (let i = 0; i < count; i++) {
      const phase = time * 1.68 - i * 0.092
      const sweep = -0.27 + 0.431 * Math.cos(phase)
      const dip = 0.198 + 0.19 * Math.sin(phase)
      const feather = 0.25 + 0.66 * Math.sin(phase)
      for (let j = 0; j < 2; j++) {
        const k = 2 * i + j
        pivot.position.copy(ports[k])
        pivot.rotation.set(dip, j ? sweep : Math.PI - sweep, j ? feather : -feather, 'YXZ')
        pivot.updateMatrix()
        oars.setMatrixAt(k, pivot.matrix)
      }
    }
    oars.instanceMatrix.needsUpdate = true
  }
  return { oars, row }
}

export function makeAirship(tools: ShipTools, time: T.IUniform<number>, silkMap: T.Texture) {
  const { box, finish, paint } = tools
  hull(tools)
  pavilion(tools)
  const sails = rigging(tools, time, silkMap)
  const { oars, row } = sweeps(tools)
  for (const side of [-1, 1]) {
    for (const [x, y, z] of [[7.1, 0.08, 4.3], [19.1, 1.13, 2.7]]) {
      box(x, y + 0.54, z * side, 0.34, 1.18, 0.34, wood)
      box(x, y + 1.12, z * side, 0.51, 0.15, 0.51, brass)
    }
  }
  for (const [y, r, h, color] of [[0.48, 0.35, 0.96, wood], [0.17, 0.44, 0.15, dark],
    [0.84, 0.44, 0.16, brass], [1, 0.25, 0.2, dark]]) {
    paint(new T.CylinderGeometry(r, r, h, 14).translate(capstanX, y, 0).toNonIndexed(), color)
  }
  // A box of entry gifts beside the boarding lane. Keep the floor, lid,
  // hinges and the folded yellow robes in the hull's static batch.
  const { x, z } = noviceChest
  box(x,.31,z,1.68,.57,.88,wood)
  box(x,.63,z+.42,1.7,.18,.09,dark)
  box(x,1.07,z+.42,1.72,.78,.085,lacquer)
  box(x,1.06,z+.355,1.5,.58,.045,wood)
  box(x,.603,z-.03,1.59,.04,.71,0x1f473e)
  for (const y of [.065,.56,1.44]) box(x,y,z+(y>1?.42:0),1.75,.066,y>1?.13:.95,brass)
  for (const side of [-1,1]) {
    box(x+side*.75,.32,z,.085,.61,.93,brass)
    box(x+side*.77,1.04,z+.35,.08,.8,.065,trim)
    box(x+side*.64,.68,z+.34,.18,.16,.1,brass)
    for(let i=0;i<3;i++) box(x+side*.4,.624+.044*i,z,.76,.044,.63,i%2 ? 0xad661e : 0xe8aa46)
  }
  box(x,.48,z-.49,.19,.27,.07,trim)
  box(x,.46,z-.53,.09,.105,.04,dark)
  const ship = finish()
  const gift = new T.Mesh(leafGeometry(true), new T.MeshLambertMaterial({vertexColors:true,emissive:0x153712}))
  gift.position.set(x,.929,z-.07)
  gift.rotation.set(-.53,Math.PI/2,.09)
  gift.scale.setScalar(.365)
  ship.add(gift)
  ship.castShadow = false
  ship.add(sails, oars)
  function update(t: number) {
    ferryPose(t, ship)
    row(t)
    gift.position.y = .929 + .032*Math.sin(2*t)
    return ship
  }
  update(0)
  return update
}
