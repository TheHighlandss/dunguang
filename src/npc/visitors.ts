import type { WorldUniforms } from '../world/scenery.ts'
import type { TalkTarget } from '../story/tales.ts'
import { passengers, ferryPose, stopTime, travelTime, legTime } from '../ferry/ferry.ts'
import { makeDialogue } from './dialogue.ts'
import { crowdHead, crowdFeatures, eyeOpening } from './crowd-face.ts'
import { leafGeometry } from '../character/leaf.ts'
import { type Resident, type ActorState, residentPaths, shuttlePaths } from './disciples.ts'
import * as T from 'three'
import { bridgeDeck, flightFloor } from '../world/valley.ts'
import { makeSidestep } from './spacing.ts'

// World coordinates (x, altitude, z). The first two crossings are over the
// main lake, the others connect the terraces and passes farther afield.
const routes = [
  [
    [-18, 36, 203],
    [28, 32, 175],
    [52, 43, 93],
    [-36, 58, 56],
    [-120, 72, 119],
    [-84, 61, 204],
  ],
  [
    [48, 49, 132],
    [-32, 53, 113],
    [-105, 67, 81],
    [-118, 76, -48],
    [23, 71, -142],
    [141, 96, -81],
    [151, 89, 66],
  ],
  [
    [-78, 42, 125],
    [-18, 31, 12],
    [34, 29, -87],
    [-6, 60, -275],
    [-142, 108, -199],
    [-181, 99, 23],
  ],
  [
    [-96, 59, 237],
    [21, 24, 302],
    [72, 47, 341],
    [-136, 73, 325],
    [-234, 94, 298],
    [-199, 67, 215],
  ],
  [
    [79, 48, 221],
    [138, 61, 302],
    [345, 56, 239],
    [381, 108, 98],
    [283, 131, -14],
    [149, 93, 104],
  ],
  [
    [69, 89, -35],
    [157, 114, -141],
    [237, 99, -232],
    [370, 124, -146],
    [361, 98, 41],
    [192, 115, 11],
  ],
  [
    [-85, 92, -130],
    [-286, 149, -217],
    [-393, 166, -128],
    [-362, 115, 121],
    [-238, 96, 172],
    [-88, 120, 13],
  ],
  [
    [-308, 146, -297],
    [-140, 117, -429],
    [97, 142, -365],
    [229, 115, -209],
    [31, 86, -146],
    [-172, 157, -240],
  ],
]

// Bake a smooth clearance profile once. Looking in both directions lets a
// traveller start climbing well before a ridge, even on the reverse route.
export function visitorPaths(random = Math.random) {
  // Reserve the ferry lane in the baked profile. Raising the path ahead
  // of time avoids sudden changes in speed when the two flights cross.
  const ferry = new T.Object3D()
  const lane = Array.from({ length: 66 }, (_, i) =>
    ferryPose((i < 33 ? 0 : legTime) + stopTime + ((i % 33) * travelTime) / 32, ferry).position.clone()
  )
  return routes.map((route, id) => {
    const jitter = () => random() * 2 - 1
    const curve = new T.CatmullRomCurve3(
      route.map(([x, y, z]) => {
        const spread = id < 2 ? 4 : 22
        return new T.Vector3(x + spread * jitter(), y + spread * 0.55 * jitter(), z + spread * jitter())
      }),
      true
    )
    const count = Math.ceil(curve.getLength() / 3)
    const points = curve.getSpacedPoints(count)
    points.pop()
    const altitude = points.map((p) => {
      const deck = bridgeDeck(p.x, p.z)
      return Math.max(
        p.y,
        flightFloor(p.x, p.z) + 19,
        deck == null ? p.y : deck + 18,
        ...lane.map((stop) => stop.y + 31 - Math.max(0, Math.hypot(p.x - stop.x, p.z - stop.z) - 18) * 0.53)
      )
    })
    for (const sign of [-1, 1]) {
      for (let n = 0; n < 2 * count; n++) {
        const i = sign > 0 ? n % count : count - 1 - (n % count)
        altitude[i] = Math.max(altitude[i], altitude[(i + count - sign) % count] - 1.44)
      }
    }
    for (let i = 0; i < count; i++) {
      let sum = 0
      for (let j = -6; j <= 6; j++) sum += altitude[(i + j + count) % count]
      points[i].y = sum / 13 + 2
    }
    const path = new T.CatmullRomCurve3(points, true)
    path.arcLengthDivisions = count * 2
    const length = path.getLength()
    const start = id < 2 ? jitter() * (id ? 18 : 4) : length * random()
    const direction = id === 0 ? 1 : random() < 0.5 ? -1 : 1
    const speed = 15 + random() * 13,
      phase = random() * Math.PI * 2
    function sample(time: number, out: T.Vector3) {
      const distance =
        start + direction * (speed * time + 6 * (Math.sin(time * 0.69 + phase) - Math.sin(phase)))
      const p = path.getPointAt(T.MathUtils.euclideanModulo(distance, length) / length, out)
      // Vary the altitude between passes without moving the path into cliffs.
      p.y += 1.45 * Math.sin(time * 0.94 + phase) + 2.5 * Math.sin(time * 0.37 + id)
      return p
    }
    return { path, sample, speed }
  })
}

// A shared, lighter silhouette for passers-by. A ring is [height, width,
// depth, forward offset, lateral offset, wind weight] in sword space.
function travellerGeometry() {
  const parts = []
  let part = 0
  const vertices = [],
    shades = [],
    indices = [],
    motion = []
  const dark = 0x13141d,
    leather = 0x392c29,
    bronze = 0xbd985c,
    skin = 0xd29e7e
  function piece(rows: number[][], color: number, fold = 0, dyed = false, segments = 12) {
    const tint = new T.Color(color).convertLinearToSRGB()
    const first = vertices.length / 3
    for (const [j, [y, w, d, z, x = 0, loose = 0]] of rows.entries()) {
      for (let i = 0; i < segments; i++) {
        const angle = (i * 2 * Math.PI) / segments
        const pleat = 1 + fold * Math.cos(angle * 7 + y * 3)
        vertices.push(
          x + w * pleat * Math.cos(angle),
          y + loose * 0.045 * Math.cos(3 * angle),
          z + d * pleat * Math.sin(angle)
        )
        shades.push(tint.r, tint.g, tint.b)
        motion.push(loose, dyed ? 1 : 0)
        parts.push(part)
        if (j === 0) continue
        const a = first + (j - 1) * segments + i,
          b = first + (j - 1) * segments + ((i + 1) % segments)
        indices.push(a, a + segments, b, b, a + segments, b + segments)
      }
    }
  }
  function oval(x: number, y: number, z: number, w: number, h: number, d: number, c: number) {
    piece(
      [
        [-1, 0],
        [-0.69, 0.74],
        [0, 1],
        [0.69, 0.74],
        [1, 0],
      ].map(([v, r]) => [y + v * h, w * r, d * r, z, x]),
      c
    )
  }
  for (const s of [-1, 1]) {
    const x = s * 0.064,
      z = 0.162 * s
    part = s
    oval(x, 0.091, z - 0.045, 0.062, 0.083, 0.156, leather)
    piece(
      [
        [0.09, 0.065, 0.08, z, x],
        [0.46, 0.085, 0.085, z * 0.76, x],
        [0.87, 0.076, 0.08, z * 0.12, x * 0.78],
      ],
      dark
    )
    part = 2 * s
    const end = 0.472 * s
    piece(
      [
        [0.815, 0.1, 0.139, 0.117, end, 0.13],
        [0.927, 0.095, 0.122, 0.11, end, 0.1],
        [1.013, 0.081, 0.103, 0.103, end, 0.08],
        [1.045, 0.09, 0.118, 0.103, end, 0.07],
        [1.099, 0.102, 0.124, 0.087, s * 0.452, 0.05],
        [1.163, 0.086, 0.096, 0.061, s * 0.413],
        [1.249, 0.087, 0.091, 0.019, s * 0.342],
        [1.349, 0.088, 0.099, -0.034, s * 0.267],
        [1.413, 0.083, 0.096, -0.062, s * 0.204],
        [1.455, 0.04, 0.056, -0.073, s * 0.146],
      ],
      0xfff6dc,
      0.07,
      true,
      18
    )
    oval(end, 0.797, 0.092, 0.036, 0.078, 0.043, skin)
    oval(end - s * .028, .812, .062, .016, .042, .022, skin)
    for (const y of [0.82, 0.85]) {
      piece(
        [
          [y, 0.102, 0.144, 0.117, end, 0.13],
          [y + 0.012, 0.103, 0.144, 0.117, end, 0.13],
        ],
        bronze,
        0.07,
        false,
        18
      )
    }
    part = 3 * s
    piece(
      [
        [0.56, 0.018, 0.009, 1.06, s * 0.341, 1],
        [0.661, 0.043, 0.015, 0.754, s * 0.301, 0.72],
        [0.775, 0.053, 0.02, 0.415, s * 0.207, 0.4],
        [1.046, 0.041, 0.018, 0.096, s * 0.145],
      ],
      0x878b95,
      0,
      true
    )
  }
  part = 0
  piece(
    [
      [0.167, 0.152, 0.261, 0.072, 0, 0.14],
      [0.67, 0.141, 0.102, 0],
      [1.08, 0.133, 0.107, 0],
    ],
    0x42485a,
    0.09,
    true,
    24
  )
  piece(
    [
      [0.33, 0.27, 0.321, 0.442, 0, 0.8],
      [0.392, 0.288, 0.331, 0.397, 0, 0.67],
      [0.589, 0.21, 0.257, 0.189, 0, 0.39],
      [0.885, 0.186, 0.18, 0.022],
      [1.083, 0.157, 0.128, 0],
      [1.27, 0.207, 0.139, -0.039],
      [1.416, 0.242, 0.122, -0.072],
      [1.489, 0.117, 0.103, -0.098],
      [1.498, 0.07, 0.067, -0.1],
    ],
    0xf0eeeb,
    0.062,
    true,
    28
  )
  piece(
    [
      [0.335, 0.274, 0.326, 0.444, 0, 0.8],
      [0.35, 0.284, 0.33, 0.435, 0, 0.77],
    ],
    bronze,
    0.062,
    false,
    28
  )
  part = 7
  piece(
    [
      [0.962, 0.197, 0.183, 0.01],
      [1.077, 0.18, 0.15, -0.004],
    ],
    leather
  )
  part = 0
  oval(0, 1.018, -0.171, 0.044, 0.033, 0.012, bronze)
  oval(0, 1.018, -0.181, 0.026, 0.022, 0.011, 0x446859)
  piece(
    [
      [0.969, 0.201, 0.187, 0.01],
      [0.98, 0.199, 0.184, 0.01],
    ],
    bronze,
    0,
    false,
    20
  )
  piece(
    [
      [1.058, 0.19, 0.161, 0],
      [1.071, 0.187, 0.16, 0],
    ],
    bronze
  )
  part = 6
  piece(
    [
      [1.354, 0.316, 0.159, -0.056],
      [1.397, 0.309, 0.162, -0.058],
      [1.445, 0.28, 0.15, -0.071],
      [1.474, 0.21, 0.126, -0.075],
      [1.49, 0.103, 0.094, -0.094],
    ],
    0xffffff,
    0.027,
    false,
    24
  )
  part = 0
  piece(
    [
      [1.461, 0.117, 0.109, -0.098],
      [1.49, 0.092, 0.099, -0.099],
      [1.521, 0.067, 0.077, -0.094],
    ],
    0xfff4db,
    0.018,
    false,
    18
  )
  for (const s of [-1, 1]) {
    const lapel = [
      [1.291, 0.027, 0.009, -0.19, -0.034 * s],
      [1.35, 0.029, 0.013, -0.218, 0.012 * s],
      [1.421, 0.029, 0.012, -0.222, 0.064 * s],
      [1.478, 0.025, 0.012, -0.191, 0.097 * s],
      [1.513, 0.021, 0.011, -0.151, 0.074 * s],
    ]
    if (s > 0) lapel.unshift([1.068, 0.032, 0.009, -0.116, -0.125], [1.19, 0.036, 0.012, -0.154, -0.085])
    else lapel[0] = [1.328, 0.018, 0.01, -0.193, 0]
    piece(lapel, s > 0 ? 0x71462a : 0xffedc3)
    piece(
      lapel.map(([y, , d, z, x]) => [y, 0.006, 0.007, z - d, x + 0.019]),
      bronze
    )
  }
  part = 4
  for (const s of [-1, 1]) {
    oval(0.08 * s, 1.555, -0.111, 0.014, 0.026, 0.015, skin)
    oval(0.074 * s, 1.605, -0.089, 0.018, 0.067, 0.06, dark)
    piece(
      [
        [1.34, 0.002, 0.004, -0.194, 0.107 * s],
        [1.462, 0.007, 0.005, -0.167, 0.086 * s],
        [1.576, 0.009, 0.009, -0.164, 0.073 * s],
        [1.641, 0.011, 0.008, -0.164, 0.047 * s],
      ],
      dark,
      0,
      false,
      6
    )
  }
  oval(0, 1.47, -0.095, 0.064, 0.079, 0.063, skin)
  // Fold the hairline into the forehead, then sweep it back over the crown.
  piece([
    [1.537, .064, .049, -.058],
    [1.578, .087, .083, -.077],
    [1.609, .09, .105, -.085],
    [1.627, .093, .116, -.089],
    [1.648, .092, .122, -.084],
    [1.678, .076, .104, -.073],
    [1.704, .045, .069, -.058],
    [1.72, .002, .002, -.045],
  ], dark, .012, false, 24)
  oval(0, 1.738, -0.043, 0.054, 0.06, 0.064, dark)
  oval(0, 1.707, -0.043, 0.055, 0.013, 0.066, bronze)
  piece(
    [
      [1.233, 0.018, 0.023, 0.6, 0, 0.98],
      [1.35, 0.058, 0.051, 0.41, 0, 0.65],
      [1.489, 0.071, 0.059, 0.174, 0, 0.25],
      [1.604, 0.085, 0.063, 0.033, 0, 0.04],
      [1.696, 0.048, 0.046, -0.026],
    ],
    dark
  )
  // The keeper has a cropped beard following the jaw and temples. These
  // rings use the same head transform as the face in the crowd batch.
  part = 8
  piece([
    [1.423,.009,.013,-.176],
    [1.438,.04,.037,-.171],
    [1.46,.061,.049,-.161],
    [1.484,.074,.055,-.152],
    [1.501,.076,.047,-.144],
    [1.529,.078,.031,-.122],
    [1.556,.078,.025,-.112],
  ],0xe0dcd0,.048,false,22)
  for (const side of [-1,1]) {
    piece([
      [1.481,.004,.005,-.185,.054*side],
      [1.497,.014,.012,-.196,.039*side],
      [1.51,.019,.01,-.206,.021*side],
      [1.516,.011,.006,-.208,.013*side],
    ],0xe2dfd3,.045,false,9)
  }
  part = 5
  piece(
    [
      [-0.041, 0, 0, -0.76],
      [-0.026, 0.11, 1.47, -0.69],
      [0, 0.143, 1.81, -0.79],
      [0.029, 0.11, 1.47, -0.69],
      [0.041, 0, 0, -0.76],
    ],
    0xadd9db,
    0,
    false,
    8
  )
  oval(0, 0.012, 0.84, 0.263, 0.047, 0.087, bronze)
  oval(0, 0, 1.13, 0.043, 0.044, 0.319, leather)
  oval(0, 0, 1.443, 0.058, 0.057, 0.066, bronze)
  const head = crowdHead()
  const offset = parts.length
  const { position: pos, skin: tone } = head.attributes
  for (let i = 0; i < pos.count; i++) {
    vertices.push(pos.getX(i), pos.getY(i) + 1.456, pos.getZ(i) - 0.114)
    shades.push(tone.getX(i), tone.getY(i), tone.getZ(i))
    parts.push(9)
    motion.push(0, 0)
  }
  for (const i of head.index!.array) indices.push(offset + i)
  const geo = new T.BufferGeometry()
  geo.setIndex(indices)
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geo.setAttribute('part', new T.Float32BufferAttribute(parts, 1))
  geo.setAttribute('baseTint', new T.Float32BufferAttribute(shades, 3))
  geo.setAttribute('motion', new T.Float32BufferAttribute(motion, 2))
  geo.computeVertexNormals()
  return geo
}

const palette = [
  [0xeeb84b, 0x8eefff],
  [0xf7d784, 0xffd38a],
  [0xebae43, 0x9dffe1],
  [0xc88a31, 0xffb28f],
  [0xdba349, 0x9ff9d7],
  [0xc78c31, 0xd2c2ff],
  [0xffdc81, 0x9cdcff],
  [0xe2ac45, 0xffdda4],
]

type Pilot = { sample(time: number, out: T.Vector3): T.Vector3 }
type LocalActor = Pick<Resident, 'role' | 'topic' | 'apprentice'> & {
  sample(time: number, out: T.Vector3, state: ActorState): T.Vector3
}

function makeLeaves(scene: T.Scene, uniforms: WorldUniforms, common: string, count: number) {
  const geometry = leafGeometry(true)
  const coverage = new T.InstancedBufferAttribute(new Float32Array(count), 1).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('coverage', coverage)
  const material = new T.ShaderMaterial({
    uniforms, vertexColors: true,
    vertexShader: `
      attribute float coverage;
      varying float opacity;
      varying vec3 p,n,leaf;
      void main(){
        p=(instanceMatrix*vec4(position,1.)).xyz;
        n=mat3(instanceMatrix)*normal;
        leaf=sqrt(color);
        opacity=coverage;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader: common + `
      varying float opacity;
      varying vec3 n,leaf;
      void main(){
        if(opacity<1. && opacity<=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584)))))discard;
        vec3 normal=normalize(n);
        vec3 eye=normalize(cameraPosition-p);
        float rim=pow(1.-clamp(dot(normal,eye),0.,1.),3.);
        float shine=pow(max(0.,dot(normal,normalize(sun+eye))),28.);
        vec3 color=leaf*(.83+.36*max(0.,dot(normal,sun)))+vec3(.52,.91,.36)*(.27*rim+.34*shine);
        gl_FragColor=vec4(haze(color,p),1.);
      }`,
  })
  const leaves = new T.InstancedMesh(geometry, material, count)
  leaves.name = 'qingye-disciples'
  leaves.frustumCulled = false
  leaves.instanceMatrix.setUsage(T.DynamicDrawUsage)
  scene.add(leaves)
  const local = new T.Matrix4()
  return {
    reset() { leaves.count = 0 },
    add(transform: T.Matrix4, size: number, opacity: number) {
      const fold = 1 - size
      local.makeScale(size, size, size).setPosition(-.245 * fold, 1.015 * fold, .066 * fold)
      coverage.setX(leaves.count, opacity)
      leaves.setMatrixAt(leaves.count++, local.premultiply(transform))
    },
    finish() {
      leaves.visible = leaves.count > 0
      if (leaves.visible) leaves.instanceMatrix.needsUpdate = coverage.needsUpdate = true
    },
  }
}

export function makeVisitors(scene: T.Scene, uniforms: WorldUniforms, common: string) {
  const pilots = visitorPaths()
  const arrivals = shuttlePaths()
  const residents = residentPaths()
  const converse = makeDialogue(residents)
  const locals: LocalActor[] = [...arrivals, ...residents, ...passengers()]
  const total = pilots.length + locals.length
  const costumes = palette.slice()
  const colors = pilots.map(() => costumes.splice(Math.floor(Math.random() * costumes.length), 1)[0])
  for (let i = 0; i < locals.length; i++) colors.push(palette[(3 * i + 1) % palette.length])
  // Stable route identities, independent of the per-frame frustum packing.
  const onLeaf = new Set([0, 3, 6, pilots.length, pilots.length + 3, pilots.length + 5])
  for (const i of onLeaf) colors[i] = [colors[i][0], 0xb3fa73]
  const clothing = new T.ShaderMaterial({
    uniforms,
    side: T.DoubleSide,
    vertexShader: `
      uniform float time;
      attribute vec3 baseTint;
      attribute vec2 expression;
      attribute vec4 outfit;
      varying float opacity;
      varying vec4 visage;
      varying vec2 gaze;
      attribute vec2 motion;
      attribute float part;
      attribute vec4 pose;
      attribute vec4 duty;
      varying vec3 p,shade,n;
      void main(){
        vec3 pos=position;
        float costume=outfit.x;
        opacity=outfit.z;
        bool slender=costume==1. || costume==3.;
        bool bracers=abs(part)==2. && (costume==0. || costume==2. || costume==4.);
        visage=vec4(0.);
        gaze=expression;
        float phase=time*4.6+outfit.y*2.41-motion.x*3.9;
        float stand=1.-smoothstep(.12,1.,pose.x);
        float stepSwing=sin(pose.y)*pose.z;
        float idle=sin(time*2.18+outfit.y*2.41);
        float sleeve=1.-smoothstep(.96,1.51,pos.y);
        float side=sign(part);
        float swing=duty.x*pose.w;
        bool keeper=costume==5.;
        if(part==8. || (part==4. && baseTint.r<.2)){
          visage=vec4(position*1000.,part==8.?-2.:-1.);
        }
        float reach=duty.z*pose.w*(keeper ? .49 : 1.);
        float bow=duty.w*pose.w;
        float sit=duty.y;
        vec3 wrist=vec3(.29+.18*swing,.93+.66*swing,-.2-.35*swing);
        if(part==5. && outfit.w>.5){
          pos=vec3(0.);
        }else if(part==5. && duty.x>.5){
          vec3 blade=pos-vec3(0.,0.,1.11);
          blade.xy=mat2(.45,.89,-.89,.45)*blade.xy;
          blade.x*=.6;
          float a=.14+1.35*swing;
          pos=wrist+.54*vec3(blade.x,blade.y*cos(a)-blade.z*sin(a),blade.y*sin(a)+blade.z*cos(a));
        }else if(part==5.){
          float fold=1.-pose.x;
          pos*=pose.x;
          pos.xy+=vec2(-.245,1.015)*fold;
          pos.z+=.066*fold;
        }else{
          if(abs(part)==1.){
            float leg=1.-smoothstep(.1,.89,pos.y);
            pos.z+=leg*(stepSwing*.264*side-.137*stand*side);
            pos.y+=leg*.12*pose.z*max(0.,-side*cos(pose.y));
            pos.x+=sit*side*.14*sin(leg*3.);
            pos.z-=sit*.25*leg;
            pos.z+=reach*leg*side*.25;
          }else if(abs(part)==2.){
            if(bracers && pos.y<=1.022 && motion.x>0.){
              vec2 wristCenter=vec2(side*.472,.11);
              pos.xz=mix(wristCenter,pos.xz,.53+.26*smoothstep(.85,1.03,pos.y));
            }
            float lift=(pose.w*(1.-duty.x-duty.z-duty.w))*(side>0.?1.:.29);
            pos.x-=side*sleeve*(.224*stand+.128*lift);
            pos.y+=sleeve*(.31*lift+.021*idle);
            pos.z-=sleeve*(.215*stand+stepSwing*.198*side+.323*lift);
            if(duty.x>.5 && side>0.)pos+=sleeve*(wrist-vec3(.248,.797,-.123));
            pos.x-=side*sleeve*(sit*.2+bow*.21+reach*.12);
            pos.y+=sleeve*(bow*.32+sit*.11-reach*.21);
            pos.z-=sleeve*(sit*.13+bow*.29+reach*.34);
            if(keeper && side>0.) {
              float hand=sleeve*(1.-reach*1.6);
              pos.x-=.074*hand;
              pos.y+=.16*hand;
              pos.z-=.21*hand;
            }
          }else if(abs(part)==3.){
            pos.y-=.382*motion.x*stand;
            pos.x*=1.-.36*stand*motion.x;
            pos.z-=.76*motion.x*stand;
          }else if(part==4. || part==8. || part==9.){
            if(part==9.){
              vec3 mm=vec3(pos.x,pos.y-1.456,-pos.z-.114)*1000.;
              visage=vec4(mm.xy,smoothstep(19.,57.,mm.z),keeper?3.:(slender?2.:1.));
              float jaw=1.-smoothstep(30.,119.,mm.y);
              pos.x*=1.+jaw*(keeper?.041:slender?-.087:0.);
              pos.z+=slender?.004*jaw:0.;
            }
            pos.y+=.059;
            pos.z-=stand*.46*motion.x;
            pos.y-=stand*.38*motion.x;
            if(slender)pos.y-=.17*stand*motion.x;
            pos.x+=stand*.019*idle;
            pos.z-=pose.w*.036;
            if(keeper && motion.x>0.){
              pos.z=.05-.08*motion.x;
              pos.y=1.68-.077*motion.x;
            }
          }else{
            float hem=1.-smoothstep(.35,.98,pos.y);
            pos.y-=.14*stand*motion.x;
            pos.z-=stand*motion.x*.51;
            pos.z+=hem*.214*stepSwing*clamp(pos.x*6.,-1.,1.);
            float flare=1.-smoothstep(.45,.99,pos.y);
            pos.xz*=1.+.13*flare*stand;
            pos.z-=stand*.039*flare;
          }
          float torso=smoothstep(.84,1.68,pos.y);
          pos.z-=torso*(reach*.43+bow*.36);
          pos.y-=torso*(reach*.15+bow*.09);
          pos.x*=1.+sit*.59*(1.-smoothstep(.18,.79,pos.y));
          pos.y-=min(max(pos.y-.035,0.)*.79,.68)*(sit+.58*reach);
          pos.z+=stand*.084*smoothstep(1.06,1.56,pos.y);
          pos.y+=smoothstep(.36,1.39,pos.y)*(.011*idle+.035*pose.z*abs(cos(pose.y)));
          pos.x+=motion.x*(.091*sin(phase)+.051*sin(time*2.6+pos.z*4.))*(1.-.64*stand);
          pos.y+=motion.x*.069*cos(phase)*(1.-.71*stand);
        }
        if(part==8. && !keeper) pos=vec3(0.);
        if(slender && part!=4. && part!=5. && part!=9.)pos.x*=.84+.16*smoothstep(.25,1.,abs(pos.y-1.05));
        p=(instanceMatrix*vec4(pos,1.)).xyz;
        n=mat3(instanceMatrix)*normal;
        shade=baseTint*mix(vec3(1.),instanceColor,motion.y);
        if(part==9.)shade*=keeper?vec3(.92,.892,.848):slender?vec3(1.046,1.063,1.085):vec3(1.);
        if(part==6.)shade=costume==0.?vec3(.35,.32,.28):costume==1.?vec3(.97,.8,.51):
          costume==2.?vec3(.36,.39,.46):instanceColor*.93;
        if(bracers && motion.y>0. && position.y<=1.022)shade=vec3(.24,.18,.15);
        if(motion.y>0.)shade*=.96+.065*cos(12.*atan(position.z,position.x)+position.y*5.);
        if(costume==3. && (part==7. || abs(part)==3.))shade=vec3(.68,.18,.11);
        if(keeper){
          if(part==4. && baseTint.r<.2)shade=vec3(.691,.692,.671)*(.83+position.y-1.52);
          if(part==8.)shade*=.74+.16*smoothstep(1.441,1.518,position.y);
          if(part==6. || motion.y>0.) {
            float fold=cos(17.*atan(position.z,position.x)+3.*position.y);
            shade=mix(vec3(.81,.586,.286),vec3(1.,.817,.572),
              .13+.82*smoothstep(.068,.17,abs(position.x)));
            shade*=.94+.091*fold+.057*cos(position.y*18.+fold)-.12*smoothstep(1.37,1.49,position.y);
          }
        }
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader:
      common +
      crowdFeatures +
      `
      varying vec4 visage;
      varying vec2 gaze;
      varying float opacity;
      varying vec3 shade,n;
      void main(){
        // All parts share one coverage value, including the blade. Screen
        // dithering preserves depth writes and the single instanced draw.
        if(opacity<1. && opacity<=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584)))))discard;
        vec3 norm=normalize(n);
        vec3 view=normalize(cameraPosition-p);
        if(dot(norm,view)<0.)norm=-norm;
        float sunlit=max(0.,dot(norm,sun));
        float rim=pow(1.-max(0.,dot(norm,view)),3.);
        vec3 lit=shade*(.67+.26*norm.y+.55*sunlit)+rim*vec3(.3,.25,.17);
        if(visage.w>0.){
          float diffuse=.81+.24*clamp(.28+.72*dot(norm,sun),0.,1.)+.084*norm.y;
          lit=complexion(shade,visage,gaze)*diffuse+vec3(.095,.054,.031)*rim;
        }else if(visage.w<0.){
          float x=visage.x,y=visage.y-1560.;
          float flow=visage.w< -1.5 ? x-.0037*x*y : x+.09*y+.085*visage.z;
          float visibility=1.-smoothstep(.9,4.,fwidth(flow));
          float locks=sin(.53*flow+.8*sin(.05*y));
          float silky=cos(2.36*flow+locks);
          lit*=1.+(.088*locks+.071*silky)*visibility;
          float gloss=pow(max(0.,dot(norm,normalize(view+sun))),15.);
          lit+=vec3(.131,.114,.098)*gloss*(1.+.18*silky*visibility);
        }
        gl_FragColor=vec4(haze(lit,p),1.);
      }`,
  })
  const geometry = travellerGeometry()
  const poses = new T.InstancedBufferAttribute(new Float32Array(total * 4), 4).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('pose', poses)
  const expressions = new T.InstancedBufferAttribute(new Float32Array(total * 2), 2).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('expression', expressions)
  const roles = new T.InstancedBufferAttribute(new Float32Array(total * 4), 4)
  locals.forEach(({ role }, i) => {
    roles.setXYZW(i + pilots.length, +(role === 'practice'), +(role === 'sit'), +(role === 'gather'), +(role === 'welcome'))
  })
  const duties = roles.clone().setUsage(T.DynamicDrawUsage)
  const outfits = new T.InstancedBufferAttribute(new Float32Array(total * 4), 4).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('duty', duties)
  geometry.setAttribute('outfit', outfits)
  const styles = Float32Array.from({ length: total }, (_, i) => {
    const npc = locals[i - pilots.length]
    if (npc?.topic === 'beds') return 5
    return npc?.apprentice || npc?.topic === 'register' ? 0 : i % 5
  })
  const robes = colors.map(([robe]) => new T.Color(robe).convertLinearToSRGB())
  const people = new T.InstancedMesh(geometry, clothing, total)
  people.frustumCulled = false
  people.instanceMatrix.setUsage(T.DynamicDrawUsage)
  people.setColorAt(0, robes[0])
  people.instanceColor!.setUsage(T.DynamicDrawUsage)
  scene.add(people)
  const leaves = makeLeaves(scene, uniforms, common, onLeaf.size)
  const shadows = new T.InstancedMesh(
    new T.PlaneGeometry(1.4, 1.8).rotateX(-Math.PI / 2),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: `varying vec2 v;void main(){v=uv-.5;gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 v;void main(){gl_FragColor=vec4(.05,.031,.02,.69*exp(-19.*dot(v,v)));}`,
    }),
    locals.length
  )
  shadows.frustumCulled = false
  shadows.instanceMatrix.setUsage(T.DynamicDrawUsage)
  scene.add(shadows)
  const shadow = new T.Matrix4()
  const state: ActorState = { floor: 0, sword: 0, walk: 0, face: 0, gesture: 0, stride: 0, size: 1 }
  const speaker = { text: '', position: new T.Vector3() }
  const trails = makeWakes(scene, colors.slice(0, pilots.length + arrivals.length), uniforms)
  const body = new T.Object3D(),
    before = new T.Vector3(),
    after = new T.Vector3()
  const incoming = new T.Vector3(),
    outgoing = new T.Vector3()
  const view = new T.Matrix4(), main = new T.Frustum(), mirror = new T.Frustum()
  const sphere = new T.Sphere()
  const stats = { visible: 0, total }
  let reflecting = false
  function visible(point: T.Vector3, scale: number) {
    // Include the sword, loose sleeves, airborne poses and contact shadow.
    sphere.center.copy(point)
    sphere.radius = 3.5 * scale
    return main.intersectsSphere(sphere) || (reflecting && mirror.intersectsSphere(sphere))
  }
  const sight = new T.Vector3(), delta = new T.Vector3()
  const deck = new T.Object3D()
  const sidesteps = locals.map(makeSidestep)
  const rider = uniforms.rider.value
  let sightLength = 0
  let expressionTime = 0, conversationTime = 0, previousTick = 0
  // Test the body centre against a finite camera boom, never individual
  // fragments. First person has no boom, only near-eye clearance.
  function coverage(p: T.Vector3, eye: T.Vector3, focus: boolean) {
    if (focus) return 1
    delta.subVectors(p, eye)
    const near = delta.y < 0 && delta.y > -1.86
      ? .34 + .66 * T.MathUtils.smoothstep(delta.x ** 2 + delta.z ** 2, .08 ** 2, .31 ** 2) : 1
    // Keep close encounters fully opaque. Only reduce coverage when a
    // bystander is actually between the chase camera and the player.
    const range = rider.distanceToSquared(p)
    if (sightLength < 1 || range < 1.35 ** 2) return near
    delta.y += 1.08
    const along = delta.dot(sight)
    if (along <= 0 || along >= sightLength - .5) return near
    const gap = delta.addScaledVector(sight, -along).lengthSq()
    const obstruction = (1 - T.MathUtils.smoothstep(gap, .11 ** 2, .67 ** 2))
      * T.MathUtils.smoothstep(range, 1.35 ** 2, 1.95 ** 2)
    return Math.min(near, 1 - .54 * obstruction)
  }
  function submit(i: number, sword: number, stride: number, walk: number, gesture: number, opacity: number) {
    const slot = people.count++
    body.updateMatrix()
    people.setMatrixAt(slot, body.matrix)
    people.setColorAt(slot, robes[i])
    poses.setXYZW(slot, sword, stride, walk, gesture)
    const drift = .77 * Math.sin(expressionTime * 1.41 + i) + .32 * Math.sin(expressionTime * 3.9 + i)
    expressions.setXY(slot, eyeOpening(expressionTime, i), drift)
    duties.copyAt(slot, roles, i)
    // Packed slots change with the camera. The animation phase belongs to the actor.
    const leaf = onLeaf.has(i)
    outfits.setXYZW(slot, styles[i], i, opacity, +leaf)
    if (leaf && sword > .005) leaves.add(body.matrix, sword, opacity)
  }
  function updateVisitors(
    time: number, listening: boolean, talking: TalkTarget, camera: T.PerspectiveCamera,
    reflected: T.PerspectiveCamera | null
  ) {
    main.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    reflecting = !!reflected
    if (reflected) mirror.setFromProjectionMatrix(view.multiplyMatrices(reflected.projectionMatrix, reflected.matrixWorldInverse))
    people.count = shadows.count = 0
    leaves.reset()
    // During dialogue the simulation is paused. Advance expressions only,
    // then keep the accumulated time so the eyes don't jump when it resumes.
    const tick = talking ? performance.now() * .001 : 0
    if (tick && previousTick) conversationTime += tick - previousTick
    previousTick = tick
    expressionTime = time + conversationTime
    sight.subVectors(rider, camera.position)
    sight.y += 1.08
    sightLength = sight.length()
    sight.normalize()
    for (const [i, pilot] of pilots.entries()) {
      const p = pilot.sample(time, body.position)
      pilot.sample(time - 0.33, before)
      pilot.sample(time + 0.33, after)
      incoming.subVectors(p, before).normalize()
      outgoing.subVectors(after, p).normalize()
      const bank = incoming.x * outgoing.z - incoming.z * outgoing.x
      const heading = after.sub(before).normalize()
      body.rotation.set(
        Math.asin(heading.y),
        Math.atan2(-heading.x, -heading.z),
        T.MathUtils.clamp(-bank * 1.6, -0.48, 0.48),
        'YXZ'
      )
      body.scale.setScalar(0.95 + 0.01 * (pilot.speed - 15))
      const opacity = coverage(p, camera.position, false)
      if (visible(p, body.scale.x)) submit(i, 1, 0, 0, 0, opacity)
      trails(i, pilot, time, opacity)
    }
    const line = converse(time, listening ? uniforms.rider.value : null, uniforms.weather.value)
    ferryPose(time, deck)
    speaker.text = ''
    for (let j = 0; j < locals.length; j++) {
      const i = j + pilots.length
      const pilot = locals[j]
      state.size = 1
      state.site = undefined
      const p = pilot.sample(time, body.position, state)
      const resident = residents[j - arrivals.length]
      if (pilot !== talking && pilot.role !== 'sit' && !state.sword && state.size > 0) {
        sidesteps[j](resident?.site ?? state.site ?? deck, p, rider)
        state.floor = p.y
      }
      // Lower the practice sword while someone crosses the sparring lane.
      if (pilot.role === 'practice')
        state.gesture = T.MathUtils.lerp(-.32, state.gesture, T.MathUtils.smoothstep(p.distanceToSquared(rider), 2.25 ** 2, 3.35 ** 2))
      if (pilot.topic === 'beds' && Math.abs(p.y-rider.y)<1.6) {
        const attention = 1 - T.MathUtils.smoothstep(p.distanceToSquared(rider), 2.2 ** 2, 5 ** 2)
        const angle = Math.atan2(p.x-rider.x,p.z-rider.z)-state.face
        state.face += attention*Math.atan2(Math.sin(angle),Math.cos(angle))
        state.gesture *= 1-.86*attention
      }
      const opacity = coverage(p, camera.position, pilot === talking || pilot === line?.actor)
      if (pilot === talking) {
        const listener = pilot.topic === 'beds' ? camera.position : uniforms.rider.value
        state.face = Math.atan2(p.x - listener.x, p.z - listener.z)
        state.gesture = pilot.topic === 'beds' ? 0 : .38
      } else if (pilot === line?.actor) {
        if (!pilot.role) {
          state.gesture = 0.44 * state.gesture + 0.46 * line.emphasis
          state.face += 0.07 * line.emphasis
        }
        if (opacity > .5) speaker.text = line.text
        speaker.position.copy(p)
        speaker.position.y += pilot.role === 'gather' ? 2.06 - 0.46 * state.gesture : 2.1
      } else if (pilot.topic && !pilot.role) state.gesture *= 0.17
      const altitude = Math.max(0, p.y - state.floor)
      const air = T.MathUtils.smoothstep(altitude, 1.5, 8)
      let angle = state.face
      if (j < arrivals.length) {
        arrivals[j].sample(time - 0.11, before)
        arrivals[j].sample(time + 0.11, after)
        const delta = Math.atan2(before.x - after.x, before.z - after.z) - state.face
        angle += air * Math.atan2(Math.sin(delta), Math.cos(delta))
        trails(i, arrivals[j], time, air * opacity)
      }
      body.rotation.set(air * 0.07, angle, 0, 'YXZ')
      body.scale.setScalar(state.size * (0.932 + 0.021 * (j % 5)))
      if (state.size > 0 && visible(p, body.scale.x)) {
        submit(i, state.sword, state.stride, state.walk, state.gesture, opacity)
      }
      const size = state.size * opacity * (1 - T.MathUtils.smoothstep(altitude, 0, 3))
      if (size > 0 && visible(before.set(p.x, state.floor + 0.023, p.z + 0.061), size)) {
        shadow.makeScale(size, 1, size).setPosition(before)
        shadows.setMatrixAt(shadows.count++, shadow)
      }
    }
    stats.visible = people.count
    leaves.finish()
    poses.needsUpdate = expressions.needsUpdate = duties.needsUpdate = outfits.needsUpdate = true
    people.instanceColor!.needsUpdate = true
    shadows.instanceMatrix.needsUpdate = true
    people.instanceMatrix.needsUpdate = true
    return speaker
  }
  return { updateVisitors, residents, stats }
}

// Sample the very same route behind each sword. No per-frame history is
// needed, so a distant rider already has a full curved wake on first sight.
function makeWakes(scene: T.Scene, colors: number[][], uniforms: WorldUniforms) {
  const steps = 20
  const geo = new T.BufferGeometry()
  const count = colors.length * (steps + 1) * 2
  const attr = () => new T.BufferAttribute(new Float32Array(count * 3), 3).setUsage(T.DynamicDrawUsage)
  const anchors = attr(),
    tangents = attr()
  const indices = [],
    uv = [],
    tints = []
  for (const [, glow] of colors) {
    const c = new T.Color(glow).convertLinearToSRGB()
    for (let i = 0; i <= steps; i++) {
      const a = uv.length / 2
      uv.push(-1, i / steps, 1, i / steps)
      tints.push(c.r, c.g, c.b, c.r, c.g, c.b)
      if (i < steps) indices.push(a, a + 1, a + 2, a + 2, a + 1, a + 3)
    }
  }
  geo.setIndex(indices)
  geo.setAttribute('position', anchors)
  geo.setAttribute('axis', tangents)
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setAttribute('tint', new T.Float32BufferAttribute(tints, 3))
  const material = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
    vertexShader: `
      attribute vec3 axis,tint;
      varying vec3 light;
      varying vec2 tc;
      void main(){
        vec3 ray=cameraPosition-position;
        float d=length(ray);
        vec3 side=cross(ray,axis);
        side/=max(.001,length(side));
        float width=(.57+.0037*d)*(.93+.43*uv.y);
        vec3 p=position+side*uv.x*width;
        tc=uv;
        light=tint*(1.-smoothstep(65.,370.,d))*smoothstep(1.7,7.,d);
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader: `
      varying vec3 light;
      varying vec2 tc;
      uniform float time;
      void main(){
        float t=tc.y;
        float wave=t*19.-time*4.;
        float x=tc.x+.117*t*sin(wave*.67);
        float beam=exp(-abs(x)*14.);
        float halo=exp(-x*x*6.);
        float wisp=exp(-abs(x+.24*t*sin(wave))*25.)+exp(-abs(x-.32*t*sin(wave*.88))*20.);
        float head=exp(-pow(abs(tc.y-.16)*10.,2.));
        float fade=smoothstep(.0,.13,tc.y)*(1.-smoothstep(.15,1.,tc.y));
        gl_FragColor=vec4(light,(.58*beam+.148*halo+.59*halo*head+.18*wisp)*fade);
      }`,
  })
  const wake = new T.Mesh(geo, material)
  wake.frustumCulled = false
  scene.add(wake)
  const line = Array.from({ length: steps + 1 }, () => new T.Vector3())
  const axis = new T.Vector3()
  function axesOff(index: number) {
    const start = index * (steps + 1) * 2 * 3
    tangents.array.fill(0, start, start + (steps + 1) * 2 * 3)
  }
  return (index: number, pilot: Pilot, time: number, air = 1) => {
    if (!air) {
      axesOff(index)
      if (index === colors.length - 1) anchors.needsUpdate = tangents.needsUpdate = true
      return
    }
    for (let i = 0; i <= steps; i++) pilot.sample(time + (0.16 - i / steps) * 0.76, line[i])
    for (let i = 0; i <= steps; i++) {
      const j = 2 * (index * (steps + 1) + i),
        p = line[i]
      axis.subVectors(line[Math.min(steps, i + 1)], line[Math.max(0, i - 1)])
      for (let k = j; k < j + 2; k++) {
        anchors.setXYZ(k, p.x, p.y - 0.04, p.z)
        tangents.setXYZ(k, axis.x, axis.y, axis.z)
      }
    }
    if (index === colors.length - 1) anchors.needsUpdate = tangents.needsUpdate = true
  }
}
