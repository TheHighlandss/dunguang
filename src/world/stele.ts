import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { WorldUniforms } from './scenery.ts'
import { entrance } from './inscriptions.ts'
import { cliff, noise, stele } from './valley.ts'

// Stroke centre lines traced from the entrance shot. The canvas is just a
// cutting pattern at load time, never an image placed on the monument.
function carvings(crown: boolean, cols: number, rows: number) {
  const canvas = document.createElement('canvas')
  canvas.width = cols + 1
  canvas.height = rows + 1
  const ctx = canvas.getContext('2d')!
  ctx.lineJoin = ctx.lineCap = 'round'
  ctx.scale(cols / 240, rows / (crown ? 144 : 390))
  function draw(path: string, thickness: number, color = '#f00') {
    ctx.strokeStyle = color
    ctx.lineWidth = thickness
    ctx.stroke(new Path2D(path))
  }
  if (crown) {
    // Two opposed scroll dragons. Keep the narrow middle cartouche unlettered.
    for (const side of [-1, 1]) {
      ctx.save()
      ctx.translate(120, 0)
      ctx.scale(side, 1)
      draw('M12 128 V53 Q12 44 0 44 M15 124 H0 M3 37 Q15 30 5 21 L0 15', 2.6)
      draw('M26 47 Q27 34 41 37 Q54 39 63 30 Q66 43 52 46 Q78 43 87 58 C100 86 46 78 59 97 C65 109 90 93 104 108 Q92 108 95 125', 5)
      draw('M21 46 Q16 51 23 56 L39 57 Q50 56 53 48 M20 60 C20 77 47 71 39 64 Q35 61 31 66 M29 51 Q31 45 37 46', 3)
      draw('M42 51 Q57 58 73 57 C96 57 79 73 61 69 Q40 67 46 90 Q41 104 29 99 Q22 96 31 88 Q17 84 19 98 Q21 106 34 107 Q42 109 34 121', 3.3)
      draw('M43 39 Q31 17 69 20 Q93 20 94 35 Q98 47 87 46 Q79 42 88 37 M60 25 Q65 18 82 28 M49 36 L36 30 M40 85 Q56 75 62 85 L74 92 L78 86 L90 90 L99 80', 2.7)
      draw('M103 49 Q112 66 100 71 Q91 75 95 64 M83 123 Q81 109 69 118 C51 135 36 106 53 107 L58 114 M24 111 Q17 117 22 126', 3.5)
      ctx.restore()
    }
  } else {
    draw(entrance.黃, 6.3)
    draw(entrance.楓, 6.4)
    draw('M95 267 Q115 276 107 289 Q101 296 78 302 M145 267 Q126 274 132 287 Q136 295 162 303 M87 363 V335 Q87 304 120 304 T153 335 V363 M106 320 V332 Q106 346 120 346 T134 332 V320 M107 327 H134', 6.8)
    draw('M240 44 L228 51 223 62 198 70 187 80 162 77 146 88 M185 79 L194 92 189 114 M202 68 L211 55 M0 184 L26 185 44 174 57 178 71 166 M26 185 L33 198 46 202 51 216 M43 175 L53 156 M240 277 L218 289 209 283 195 294 M218 289 L229 306 M0 354 L22 348 40 351 54 342 72 350', 1.55, '#0f0')
  }
  return ctx.getImageData(0, 0, cols + 1, rows + 1).data
}

// A finely cut front with a simple closed perimeter and back. Only the
// front spends vertices on chisel marks. Both LODs use the same pattern.
function slab(crown: boolean, coarse: boolean, pattern: Uint8ClampedArray) {
  const w = crown ? 1.35 : 1.22, depth = crown ? 0.62 : 0.53
  const low = crown ? 5.28 : 1.24, high = crown ? stele.height : 5.32
  const step = coarse ? 3 : 1, cols = 144 / step, rows = (crown ? 87 : 234) / step
  const positions: number[] = [], indices: number[] = [], cuts: number[] = []
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= cols; i++) {
      const x = (i / cols * 2 - 1) * w
      const r = Math.max(0, Math.abs(x) - w + 0.28)
      const curve = crown ? 0.28 - Math.sqrt(Math.max(0, 0.28 ** 2 - r * r)) : 0
      const y = T.MathUtils.lerp(high - curve, low, j / rows)
      const edge = Math.min(w - Math.abs(x), high - y - curve, y - low)
      const k = 4 * step * (j * 145 + i)
      const mark = pattern[k] / 255, fissure = pattern[k + 1] / 255
      const stone = noise(4 * x, 3 * y) * 0.009 + noise(x * 22, y * 18) * 0.004
      const relief = crown ? 0.028 * mark + 0.064 * (1 - T.MathUtils.smoothstep(edge, 0.065, 0.099))
        : -0.046 * mark - 0.021 * fissure
      const bevel = (1 - T.MathUtils.smoothstep(edge, 0, 0.045)) * (0.052 + stone * 2)
      const v = cuts.length
      positions.push(x + stone, y, depth + stone + relief - bevel)
      cuts.push(crown ? 0 : mark - 0.49 * fissure)
      if (i && j) indices.push(v - cols - 2, v - 1, v, v - cols - 2, v, v - cols - 1)
    }
  }
  const rim = []
  for (let x = 0; x < cols; x++) rim.push(x)
  for (let y = 0; y < rows; y++) rim.push(y * (cols + 1) + cols)
  for (let x = cols; x > 0; x--) rim.push(rows * (cols + 1) + x)
  for (let y = rows; y > 0; y--) rim.push(y * (cols + 1))
  const side = cuts.length, back = side + rim.length, rear = back + rim.length
  for (const front of [true, false, false]) for (const i of rim) {
    positions.push(positions[i * 3], positions[i * 3 + 1], front ? positions[i * 3 + 2] : -depth)
    cuts.push(0)
  }
  const center = cuts.length
  positions.push(0, (low + high) / 2, -depth)
  cuts.push(0)
  for (let i = 0; i < rim.length; i++) {
    const j = (i + 1) % rim.length
    indices.push(side + i, side + j, back + i, side + j, back + j, back + i, rear + i, rear + j, center)
  }
  const g = new T.BufferGeometry()
  g.setIndex(indices)
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  g.setAttribute('cut', new T.Float32BufferAttribute(cuts, 1))
  g.computeVertexNormals()
  return g
}


function pedestal(coarse: boolean) {
  const pieces: T.BufferGeometry[] = []
  function stone(g: T.BufferGeometry, shade = 0) {
    g.deleteAttribute('uv')
    g.setAttribute('cut', new T.BufferAttribute(new Float32Array(g.attributes.position.count).fill(shade), 1))
    pieces.push(g)
  }
  function oval(x: number, y: number, z: number, a: number, b: number, c: number, angle = 0, shade = 0) {
    const small = a < 0.5
    stone(new T.SphereGeometry(1, coarse ? 10 : small ? 12 : 24, coarse ? 6 : small ? 7 : 14)
      .scale(a, b, c).rotateX(angle).translate(x, y, z), shade)
  }
  function rib(points: number[][], r: number, shade = 0) {
    const path = new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)))
    stone(new T.TubeGeometry(path, coarse ? 6 : points.length * 3, r, 6, false), shade)
  }
  stone(new T.CylinderGeometry(0.13, 0.13, 3.02, 16).rotateZ(Math.PI / 2).translate(0, 4.9, 0))
  stone(new T.CylinderGeometry(0.13, 0.13, 3.02, 16).rotateZ(Math.PI / 2).translate(0, 2.47, 0))
  stone(new T.BoxGeometry(2.7, 0.14, 1.27).translate(0, 1.35, 0), -0.15)
  stone(new T.BoxGeometry(2.75, 0.073, 1.34).translate(0, 5.28, 0), -0.16)
  // Domed shell, raised scutes, plinth and four weight-bearing feet.
  oval(0, 0.51, 0, 1.72, 0.99, 1.64)
  oval(0, 0.24, 0, 1.64, 0.51, 1.59, 0, -0.23)
  stone(new T.CylinderGeometry(1.72, 1.78, 0.18, 44).scale(1, 1, 0.95).translate(0, 0.51, 0), -0.13)
  if (!coarse) {
    for (const y of [0.41, 0.62])
      stone(new T.TorusGeometry(1.74, 0.032, 6, 56).rotateX(Math.PI / 2).scale(1, 1, 0.95).translate(0, y, 0))
    for (let i = 0; i < 18; i++) {
      const a = i * Math.PI / 9
      const arc = []
      for (let k = 1; k <= 7; k++) {
        const v = 0.106 + k * 0.158
        arc.push([1.72 * Math.cos(v) * Math.cos(a), 0.51 + 0.99 * Math.sin(v), 1.64 * Math.cos(v) * Math.sin(a)])
      }
      rib(arc, 0.025, -0.2)
    }
  }
  oval(0, 0.8, 1.48, 0.54, 0.49, 0.98, -0.52)
  oval(0, 1.19, 2.01, 0.52, 0.47, 0.59, -0.38)
  oval(0, 1.29, 2.41, 0.42, 0.27, 0.39, -0.22)
  oval(0, 1.07, 2.3, 0.4, 0.2, 0.44, -0.29, -0.14)
  for (const s of [-1, 1]) {
    for (const end of [-1, 1]) {
      oval(s * 1.19, 0.19, end * 0.88, 0.49, 0.39, 0.58)
      if (!coarse) for (let i = -1; i <= 1; i++)
        oval(s * (1.21 + 0.2 * i), 0.11, end * 1.29, 0.115, 0.16, 0.23)
    }
    if (coarse) continue
    rib([[0, 1.23, 2.785], [s * 0.25, 1.2, 2.715], [s * 0.37, 1.22, 2.55],
      [s * 0.42, 1.15, 2.32], [s * 0.48, 1.17, 2.13]], 0.017, -0.44)
    oval(s * 0.423, 1.35, 2.22, 0.067, 0.056, 0.082, 0, -0.56)
    oval(s * 0.165, 1.48, 2.61, 0.103, 0.074, 0.129, -0.38)
    oval(s * 0.18, 1.505, 2.69, 0.043, 0.034, 0.042, 0, -0.47)
    rib([[0, 1.61, 2.19], [s * 0.21, 1.61, 2.12], [s * 0.32, 1.52, 2.01],
      [s * 0.38, 1.41, 1.9]], 0.05)
    rib([[s * 0.24, 1.49, 2.37], [s * 0.37, 1.39, 2.35], [s * 0.46, 1.28, 2.24],
      [s * 0.49, 1.29, 2.02]], 0.044)
    stone(new T.ConeGeometry(0.054, 0.112, 8).rotateX(Math.PI).translate(s * 0.225, 1.17, 2.7))
    rib([[s * 0.25, 1.44, 2.44], [s * 0.4, 1.46, 2.23], [s * 0.42, 1.48, 2.04],
      [s * 0.38, 1.56, 1.79], [s * 0.33, 1.64, 1.61]], 0.077)
    for (let i = 0; i < 3; i++)
      rib([[s * 0.45, 1.31 - 0.11 * i, 2.14], [s * 0.525, 1.2 - 0.12 * i, 1.91],
        [s * 0.5, 1.22 - 0.13 * i, 1.68], [s * 0.39, 1.18 - 0.15 * i, 1.43]], 0.038)
  }
  return pieces
}

export function valleyStele(scene: T.Scene, uniforms: WorldUniforms, common: string) {
  const material = new T.ShaderMaterial({
    uniforms,
    vertexShader: `
      attribute float cut;
      varying vec3 p,n,v;
      varying float depth;
      void main(){
        v=position;
        p=(modelMatrix*vec4(position,1.)).xyz;
        n=mat3(modelMatrix)*normal;
        depth=cut;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader: common + `
      uniform sampler2D stone,crevices;
      varying vec3 n,v;
      varying float depth;
      void main(){
        vec2 uv=vec2(v.x+.72*v.z,v.y+.21*v.x-.25*v.z);
        vec3 grain=texture2D(stone,uv*.31).rgb;
        float chip=texture2D(stone,uv*2.7).g;
        vec2 bevel=texture2D(crevices,uv*.59).rg-.5;
        vec3 face=normalize(n+vec3(bevel,.0)*.49);
        float up=max(face.y,0.);
        float shade=max(0.,dot(face,normalize(vec3(.8,.83,.45))));
        vec3 granite=mix(vec3(.335,.303,.262),vec3(.86,.82,.76),grain.r);
        float moss=(1.-smoothstep(.18,1.35,v.y))*smoothstep(.34,.76,grain.g*.64+.62*chip+.14*up);
        granite=mix(granite,vec3(.19,.21,.098),moss);
        float dapple=fbm(uv*.115+vec2(.018*sin(time*.83),.007*sin(time*1.62)));
        float leaves=smoothstep(.44,.56,dapple)*smoothstep(.05,1.7,.92-v.x-.31*v.y);
        float groove=smoothstep(.05,.82,depth);
        vec3 color=mix(granite,vec3(.315,.144,.087),groove);
        color*=1.-.39*smoothstep(.01,.45,depth)*(1.-groove);
        color*=1.+.86*min(0.,depth);
        color*=.42+.79*grain.g+.54*chip;
        color*=vec3(.63,.67,.76)+vec3(.73,.61,.43)*(shade+.48*up+.74*max(dot(face,sun),0.));
        color*=mix(vec3(1.),vec3(.45,.5,.62),leaves*(1.-weather.w));
        color*=.44+.56*smoothstep(.04,1.06,v.y);
        gl_FragColor=vec4(haze(color,p),1.);
      }`,
  })
  const body = carvings(false, 144, 234), crest = carvings(true, 144, 87)
  const marker = new T.LOD()
  for (const coarse of [false, true]) {
    const parts = [slab(false, coarse, body), slab(true, coarse, crest), ...pedestal(coarse)]
    const mesh = new T.Mesh(mergeGeometries(parts), material)
    for (const g of parts) g.dispose()
    mesh.castShadow = true
    marker.addLevel(mesh, coarse ? 43 : 0, 0.14)
  }
  marker.position.set(stele.x, cliff.y, stele.z)
  marker.rotation.y = stele.angle
  scene.add(marker)
}
