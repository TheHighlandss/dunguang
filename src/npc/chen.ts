import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { chenPortrait } from '../character/rig.ts'
import { makeFace } from '../character/portraits.ts'
import { glade } from '../world/valley.ts'
import { makeSidestep } from './spacing.ts'

const { sin, cos, PI } = Math
const { smoothstep, lerp } = T.MathUtils

// The same diagonal key pattern runs across the lapel and the left shoulder.
function embroidery() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const c = canvas.getContext('2d')!
  c.fillStyle = '#145473'
  c.fillRect(0, 0, 256, 256)
  c.strokeStyle = '#58879c'
  c.lineWidth = 11
  c.lineJoin = 'round'
  for (let i = 0; i < 4; i++) {
    c.translate(256, 0)
    c.rotate(PI / 2)
    c.stroke(new Path2D('M 10 15 H 113 V 77 H 49 V 47 H 80 M 16 42 V 112 H 110 M 93 80 V 98'))
  }
  for (let i = 0; i < 256; i++) {
    c.fillStyle = i % 3 === 0 ? '#fff1' : '#0001'
    c.fillRect(0, i, 256, 1)
  }
  const map = new T.CanvasTexture(canvas)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}

function figure(headMesh: T.Mesh, weather: T.Vector4) {
  const root = new T.Group(),
    head = new T.Group(),
    hand = new T.Group(),
    tail = new T.Group()
  root.add(head, hand)
  head.add(tail)
  head.position.set(0, 1.432, -0.037)
  tail.position.set(0, 0.22, 0.087)
  hand.position.set(-0.212, 1.099, -0.256)
  const silk = (color: number, specular = 0x1c3539, shininess = 25) =>
    new T.MeshPhongMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.24,
      specular,
      shininess,
      side: T.DoubleSide,
    })
  const blue = silk(0x17678b),
    edging = silk(0x155967),
    fold = silk(0x163d51)
  const ink = silk(0x0e182c),
    white = silk(0xb9cdd2),
    stitch = silk(0x609899)
  const jade = silk(0x9ed7cf, 0xacece5, 46),
    skin = silk(0xe4a78a, 0x1a1009)
  const throat = silk(0xfbc5a8, 0x1e140d)
  const black = silk(0x2e201b, 0x493528, 17)
  const locks = new T.ShaderMaterial({
    uniforms: { weather: { value: weather } },
    vertexShader: `
      varying vec3 n,eye;
      varying vec2 tc;
      void main(){
        vec4 view=modelViewMatrix*vec4(position,1.);
        eye=-view.xyz;
        n=normalMatrix*normal;
        tc=uv;
        gl_Position=projectionMatrix*view;
      }`,
    fragmentShader: `
      uniform vec4 weather;
      varying vec3 n,eye;
      varying vec2 tc;
      void main(){
        vec3 normal=normalize(n),v=normalize(eye);
        float line=232.*tc.y+2.*sin(tc.x*7.);
        float silk=sin(line)*(1.-smoothstep(.6,3.,fwidth(line)));
        float light=max(0.,dot(normal,normalize(vec3(-.57,.83,.4))));
        float rim=pow(1.-clamp(dot(normal,v),0.,1.),3.);
        vec3 col=vec3(.112,.072,.059)*(.75+.4*light+.13*silk);
        col+=vec3(.135,.101,.07)*(light*light+.63*rim)*(.82+.22*silk);
        gl_FragColor=vec4(col*(1.-.49*weather.z-.15*weather.w),1.);
      }`,
  })
  const pattern = silk(0xffffff)
  pattern.emissive.setHex(0x326a89)
  pattern.map = embroidery()
  jade.emissive.setHex(0x8fc8c6)
  skin.emissive.setHex(0xf3b89a)

  // Build in local coordinates. Only pieces moving together can share a draw.
  const batches = new Map<T.Object3D, Map<T.Material, T.BufferGeometry[]>>()
  function add(group: T.Object3D, mat: T.Material, geometry: T.BufferGeometry) {
    if (!batches.has(group)) batches.set(group, new Map())
    const sets = batches.get(group)!
    if (!sets.has(mat)) sets.set(mat, [])
    sets.get(mat)!.push(geometry)
  }
  function oval(group: T.Object3D, mat: T.Material, x: number, y: number, z: number, w: number, h: number, d: number, tilt = 0) {
    add(group, mat, new T.SphereGeometry(1, 28, 20).scale(w, h, d).rotateX(tilt).translate(x, y, z))
  }
  function curve(group: T.Object3D, mat: T.Material, points: number[][], radius: number, tip = radius) {
    const path = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)))
    const g = new T.TubeGeometry(path, 24, radius, 8)
    const { position, uv } = g.attributes
    if (tip !== radius) {
      const p = new T.Vector3(),
        center = new T.Vector3()
      for (let i = 0; i < position.count; i++) {
        const t = uv.getX(i)
        path.getPointAt(t, center)
        p.fromBufferAttribute(position, i).lerp(center, (1 - tip / radius) * t ** 1.6)
        position.setXYZ(i, p.x, p.y, p.z)
      }
      g.computeVertexNormals()
    }
    add(group, mat, g)
  }
  // Cross sections are [height, width radius, depth radius, forward offset, lateral offset].
  function fabric(rows: number[][], mat: T.Material, pleats = 0, start = -PI, end = PI, raised = false) {
    const g = new T.PlaneGeometry(1, 1, 64, (rows.length - 1) * 4)
    const { uv, position } = g.attributes
    for (let i = 0; i < position.count; i++) {
      const h = uv.getY(i) * (rows.length - 1)
      const j = Math.min(rows.length - 2, Math.floor(h))
      const [y, w, d, z = 0, x = 0] = rows[j].map((v, k) => lerp(v, rows[j + 1][k], h - j))
      const a = lerp(start, end, uv.getX(i))
      const s = 1 + pleats * (cos(a * 12 + y * 3) + 0.41 * sin(19 * a - 6 * y))
      const u = x - w * sin(a) * s
      const bend = raised ? ((1 - smoothstep(y, 1.005, 1.164)) * PI) / 2 : 0
      // The folded inner collar opens to a V below the chin.
      const front = Math.max(0, cos(a))
      const dip = mat === white ? .035 * front ** 3 * smoothstep(y, 1.34, 1.447)
        : x === 0 && (mat === blue || mat === pattern) ? .036 * front ** 3 * smoothstep(y, 1.32, 1.42) : 0
      position.setXYZ(i, u, y - dip + d * cos(a) * s * sin(bend), z - d * cos(a) * s * cos(bend))
      uv.setXY(i, (u * 0.83 + y * 0.56) * 7.3, (y * 0.83 - u * 0.56) * 7.3)
    }
    if (mat === throat) {
      // Bake the shadow beneath the jaw into the small section above the collar.
      const colors = new T.BufferAttribute(new Float32Array(position.count * 3), 3)
      for (let i = 0; i < position.count; i++) {
        const shade = 1 - .72 * smoothstep(position.getY(i), 1.43, 1.485)
        const bounce = 1 - .24 * smoothstep(Math.abs(position.getX(i)), .018, .041)
        colors.setXYZ(i, shade * bounce, shade * bounce, shade * bounce)
      }
      throat.vertexColors = true
      g.setAttribute('color', colors)
    }
    g.computeVertexNormals()
    add(root, mat, g)
  }
  function band(points: number[][], width: number, mat: T.Material) {
    const path = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)))
    const g = new T.PlaneGeometry(1, 1, 36, 6)
    const { position, uv } = g.attributes
    for (let i = 0; i < position.count; i++) {
      const t = uv.getX(i),
        v = uv.getY(i) - 0.5
      const p = path.getPoint(t),
        dir = path.getTangent(t)
      position.setXYZ(i, p.x - dir.y * width * v, p.y + dir.x * width * v, p.z - 0.01 * cos(v * PI))
    }
    g.computeVertexNormals()
    add(root, mat, g)
  }
  const skirt = [
    [0.062, 0.317, 0.287, 0.025],
    [0.157, 0.303, 0.27, 0.024],
    [0.46, 0.241, 0.23, 0.015],
    [0.762, 0.185, 0.171, 0.006],
    [0.948, 0.135, 0.113, 0],
    [1.035, 0.117, 0.093, 0],
  ]
  fabric(skirt, blue, 0.039)
  fabric(
    [
      [0.078, 0.321, 0.29, 0.025],
      [0.108, 0.316, 0.285, 0.025],
    ],
    edging,
    0.039
  )
  fabric(
    [
      [0.109, 0.317, 0.284, 0.025],
      [0.115, 0.316, 0.283, 0.025],
    ],
    stitch,
    0.039
  )
  const torso = [
    [0.991, 0.123, 0.097, 0],
    [1.08, 0.127, 0.103, -0.004],
    [1.175, 0.147, 0.11, -0.014],
    [1.245, 0.162, 0.124, -0.018],
    [1.31, 0.17, 0.117, -0.014],
    [1.373, 0.199, 0.098, 0],
    [1.405, 0.144, 0.088, 0.004],
    [1.423, 0.068, 0.064, 0],
  ]
  fabric(torso, blue, 0.009)
  fabric(
    torso.map(([y, w, d, z]) => [y, w + 0.002, d + 0.002, z]),
    pattern,
    0.009,
    -0.09,
    1.23
  )
  fabric(
    [
      [0.946, 0.14, 0.12],
      [0.981, 0.134, 0.113],
      [1.017, 0.129, 0.108],
      [1.055, 0.131, 0.111],
    ],
    ink
  )
  for (const s of [-1, 1]) {
    band(
      [
        [0.129 * s, 1.052, -0.043],
        [0.069 * s, 1.017, -0.104],
        [0, 1, -0.119],
        [s * -0.074, 0.974, -0.106],
        [-0.133 * s, 0.96, -0.041],
      ],
      0.02,
      fold
    )
    const shoulder = torso.slice(3).map(([y, w, d, z]) => [y, w + 0.005, d + 0.005, z])
    fabric(shoulder, ink, 0.009, 0.81 * s - 0.104, 0.81 * s + 0.104)
  }
  band(
    [
      [-0.116, 1.014, -0.073],
      [-0.147, 0.822, -0.121],
      [-0.176, 0.639, -0.149],
      [-0.171, 0.298, -0.231],
    ],
    0.036,
    ink
  )
  oval(root, jade, -0.119, 1.006, -0.079, 0.019, 0.023, 0.011)
  // A high inner collar sits behind two folded, overlapping lapels.
  fabric(
    [
      [1.366, 0.05, 0.056, -0.024],
      [1.402, 0.052, 0.059, -0.027],
      [1.428, 0.041, 0.046, -0.023],
      [1.467, 0.035, 0.039, -0.021],
      [1.507, 0.038, 0.038, -0.022],
      [1.544, 0.038, 0.04, -0.025],
    ],
    throat
  )
  fabric(
    [
      [1.332, 0.121, 0.105, -0.013],
      [1.405, 0.089, 0.097, -0.012],
      [1.438, 0.067, 0.075, -0.015],
      [1.451, 0.057, 0.066, -0.019],
      [1.451, 0.047, 0.06, -0.019],
      [1.399, 0.041, 0.047, -0.015],
    ],
    white
  )
  band(
    [
      [0.06, 1.446, -0.043],
      [0.046, 1.388, -0.104],
      [0, 1.361, -0.126],
      [-0.071, 1.401, -0.083],
    ],
    0.023,
    white
  )
  band(
    [
      [0.067, 1.431, -0.049],
      [0.049, 1.383, -0.109],
      [0, 1.339, -0.137],
      [-0.123, 1.226, -0.118],
    ],
    0.072,
    fold
  )
  const cross = [
    [-0.063, 1.437, -0.046],
    [-0.064, 1.396, -0.097],
    [-0.019, 1.34, -0.145],
    [0.066, 1.266, -0.154],
    [0.16, 1.223, -0.059],
  ]
  band(cross, 0.078, edging)
  band(
    cross.map(([x, y, z]) => [x, y - 0.011, z - 0.009]),
    0.039,
    fold
  )
  band(
    cross.map(([x, y, z]) => [x, y - 0.027, z - 0.012]),
    0.004,
    stitch
  )
  // Three-quarter sleeves and the two different hand poses.
  for (const s of [-1, 1]) {
    const raised = s < 0
    const rows = [
      [0.967, 0.111, 0.119, -0.09, 0.246],
      [0.992, 0.112, 0.111, -0.089, 0.244],
      [1.115, 0.082, 0.084, -0.04, 0.232],
      [1.151, 0.087, 0.084, -0.026, 0.222],
      [1.178, 0.079, 0.077, -0.017, 0.22],
      [1.282, 0.075, 0.079, 0, 0.198],
      [1.352, 0.075, 0.08, 0.002, 0.182],
      [1.391, 0.06, 0.065, 0.009, 0.155],
      [1.407, 0.031, 0.039, 0.009, 0.139],
    ].map(([y, w, d, z, x]) => [y + (raised && y < 1 ? 0.036 : 0), w, d, raised ? z * 1.26 : z * 0.73, x * s])
    if (raised) {
      rows[0] = [1.009, 0.1, 0.125, -0.231, -0.23]
      rows[1] = [1.02, 0.103, 0.123, -0.209, -0.232]
      rows[2] = [1.076, 0.088, 0.099, -0.119, -0.236]
    }
    fabric(rows, blue, 0.026, -PI, PI, raised)
    if (raised)
      fabric(
        rows.slice(4).map(([y, w, d, z, x]) => [y, w + 0.002, d + 0.002, z, x]),
        pattern,
        0.026
      )
    for (const i of [0, 3])
      fabric(
        rows.slice(i, i + 2).map(([y, w, d, z, x]) => [y, w + 0.004, d + 0.004, z, x]),
        edging,
        0.026,
        -PI,
        PI,
        raised
      )
    if (!raised) {
      curve(
        root,
        skin,
        [
          [0.24, 1.042, -0.091],
          [0.267, 0.923, -0.117],
          [0.29, 0.805, -0.155],
        ],
        0.045,
        0.025
      )
      oval(root, skin, 0.298, 0.779, -0.16, 0.03, 0.047, 0.04, 0.4)
      add(root, jade, new T.TorusGeometry(0.034, 0.006, 10, 36).rotateX(1.95).translate(0.285, 0.836, -0.149))
      for (let i = 0; i < 4; i++)
        curve(
          root,
          skin,
          [
            [0.303, 0.77, -0.192 + i * 0.017],
            [0.311, 0.735, -0.19 + i * 0.017],
            [0.3, 0.701 + i * 0.005, -0.182 + i * 0.017],
          ],
          0.009,
          0.006
        )
      curve(
        root,
        skin,
        [
          [0.286, 0.791, -0.185],
          [0.274, 0.76, -0.21],
          [0.263, 0.74, -0.212],
        ],
        0.012,
        0.008
      )
    }
  }
  curve(
    root,
    skin,
    [
      [-0.237, 1.09, -0.091],
      [-0.232, 1.04, -0.167],
      [-0.212, 1.108, -0.26],
    ],
    0.044,
    0.029
  )
  oval(hand, skin, 0.008, 0.001, -0.033, 0.051, 0.026, 0.068)
  for (let i = 0; i < 4; i++) {
    const x = -0.029 + i * 0.022
    curve(
      hand,
      skin,
      [
        [x, 0, -0.068],
        [x, 0.011, -0.102],
        [x + 0.004, 0.034, -0.117],
        [x + 0.006, 0.056 - i * 0.003, -0.109],
      ],
      0.011,
      0.007
    )
  }
  curve(
    hand,
    skin,
    [
      [0.039, 0, -0.015],
      [0.06, 0.026, -0.041],
      [0.055, 0.052, -0.06],
    ],
    0.015,
    0.009
  )
  const vase = [
    [0, 0],
    [0.023, 0],
    [0.038, 0.014],
    [0.041, 0.038],
    [0.03, 0.057],
    [0.017, 0.066],
    [0.019, 0.074],
    [0.027, 0.087],
    [0.026, 0.102],
    [0.014, 0.115],
    [0.013, 0.13],
    [0.017, 0.134],
    [0.017, 0.14],
    [0.009, 0.14],
    [0.008, 0.124],
  ]
  const vessel = new T.LatheGeometry(
    vase.map((p) => new T.Vector2(...p)),
    40
  )
  add(hand, jade, vessel.rotateZ(1.21).translate(0.055, 0.046, -0.072))

  const { face, updateFace } = makeFace(headMesh, weather, chenPortrait)
  head.add(face)
  oval(head, black, 0, .254, .081, .041, .047, .054, .3)
  oval(head, edging, 0, .24, .078, .046, .009, .056, .28)
  for (const s of [-1, 1]) {
    // Face-framing wisps follow the part, tapering before the shoulder.
    for (let i = 0; i < 6; i++) {
      const f = i / 5, x = s * (.056 + .01 * f)
      curve(head, locks, [
        [s * (.024 + .01 * f), .213, -.079],
        [x * (.71 + .144 * f), .176 + .008 * f, -.087 + .003 * f],
        [x * (.984 + .042 * sin(i * 3)), .128, -.077 + .007 * f],
        [x * (1.08 + .043 * cos(i * 2)), .083 + .008 * f, -.062 + .013 * f],
        [x * (.96 + .146 * f), .032 + .048 * f + .013 * s, -.057 + .019 * f],
      ], i === 2 ? .0021 : .0005 + .00018 * cos(1.3 * i), .00009)
    }
    // A single longer lock falls over the embroidered shoulder.
    if (s === -1) {
      for (let i = 0; i < 5; i++) {
        const f = i / 4
        curve(head, locks, [
          [-.069, .132, .035],
          [-.082 - .006 * f, .046, .039],
          [-.088 - .014 * f, -.026, -.013],
          [-.114 - .008 * f, -.124, -.093],
          [-.124 + .022 * f, -.26 + .053 * f, -.106],
        ], .0044 - i * .00074, .00012)
      }
    }
    for (let i = 0; i < 9; i++) {
      const x = 0.009 * i * s
      curve(
        tail,
        locks,
        [
          [0, 0.019, 0.008],
          [x, 0.005, 0.039],
          [x * 0.74, -0.127, 0.061],
          [x * 1.28, -0.267, 0.112],
          [x * 1.36, -0.413, 0.156],
          [x - 0.067, -0.669 + 0.024 * i, 0.195],
        ],
        0.022,
        0.0008
      )
    }
  }
  for (const [group, sets] of batches) {
    for (const [mat, parts] of sets) group.add(new T.Mesh(mergeGeometries(parts), mat))
  }
  return { root, head, hand, tail, updateFace }
}

export function makeChen(scene: T.Scene, headMesh: T.Mesh, point: T.Vector3, weather: T.Vector4) {
  const { root, head, hand, tail, updateFace } = figure(headMesh, weather)
  const sword = new T.Group()
  const steel = new T.MeshPhongMaterial({ color: 0xe0ffff, emissive: 0x499b9b })
  const blade = new T.Mesh(new T.OctahedronGeometry(1), steel)
  blade.scale.set(0.093, 0.03, 1.31)
  blade.position.z = -0.33
  const hilt = new T.Mesh(new T.CylinderGeometry(0.024, 0.024, 0.43), new T.MeshPhongMaterial({ color: 0xaf8944 }))
  hilt.rotation.x = PI / 2
  hilt.position.z = 1.01
  sword.add(blade, hilt)
  sword.position.y = -0.018
  root.add(sword)
  root.position.copy(point)
  root.visible = false
  const sparks = new T.BufferGeometry()
  const dots = new T.BufferAttribute(new Float32Array(96 * 3), 3)
  sparks.setAttribute('position', dots)
  const glow = new T.Points(
    sparks,
    new T.ShaderMaterial({
      vertexShader: `
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*p;
        gl_PointSize=clamp(77./max(1.,-p.z),2.,24.);
      }`,
      fragmentShader: `
      uniform float intensity;
      void main(){
        vec2 q=gl_PointCoord-.5;
        float halo=exp(-dot(q,q)*21.);
        gl_FragColor=vec4(.46,.99,.89,intensity*halo);
      }`,
      uniforms: { intensity: { value: 0 } },
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
    })
  )
  glow.visible = false
  glow.frustumCulled = false
  scene.add(root, glow)
  const stepAside = makeSidestep()
  let departure: number | undefined,
    facing: number,
    direction = 0
  function angle(player: T.Vector3) {
    return Math.atan2(point.x - player.x, point.z - player.z)
  }
  function depart(time: number, player: T.Vector3) {
    departure = time
    facing = angle(player)
    // Leave over the eastern rim, clear of the crown from any approach.
    direction = facing + Math.atan2(sin(-1.12 - facing), cos(-1.12 - facing))
  }
  function frame(time: number) {
    if (departure === undefined) return 0
    return (direction > facing ? 0.55 : -0.55) * (1 - smoothstep(time - departure, 1.7, 3.7))
  }
  function update(time: number, player: T.Vector3, talking: boolean, showRobe: boolean) {
    const age = departure === undefined ? 0 : time - departure
    if (age > 5.4) {
      root.visible = glow.visible = false
      return
    }
    root.visible = player.distanceToSquared(point) < 150 ** 2
    if (!root.visible) {
      glow.visible = false
      return
    }
    const t = performance.now() * 0.001
    const moving = smoothstep(age, 0.94, 2.6)
    const lift = smoothstep(age, 0.46, 1.46)
    const travel = Math.max(0, age - 1.12) ** 2
    const bow = smoothstep(age, 0, 0.31) * (1 - smoothstep(age, 0.31, 0.72))
    const breath = sin(t * 2.1)
    const look = talking ? 1 : 1 - smoothstep(player.distanceTo(point), 4, 13)
    root.position.set(
      point.x - 6.5 * travel * sin(direction),
      point.y + lift * 1.4 + 2.85 * travel,
      point.z - 6.5 * travel * cos(direction)
    )
    if (departure === undefined && !talking) stepAside(glade, root.position, player)
    root.rotation.y = departure === undefined
      ? Math.atan2(root.position.x - player.x, root.position.z - player.z)
      : lerp(facing, direction, smoothstep(age, 0.33, 1.43))
    root.scale.y = 1 + 0.003 * breath - 0.028 * bow
    head.rotation.set(
      (talking ? .155 : .048) * look - .18 * (1 - look) - 0.4 * bow + 0.022 * breath,
      (talking ? -.175 : .05) * look + .029 * sin(t * .96),
      0.018 * cos(t * 0.91) - .012 * look
    )
    tail.rotation.set(-moving * 0.95, 0.055 * sin(t * 1.68), 0.072 * sin(t * 1.26))
    hand.position.y = 1.099 + 0.007 * breath + 0.017 * look
    hand.rotation.y = 0.15 * sin(t * 1.23)
    // The conversation camera sits just above and to one side of the visitor.
    // The eyes pick up the rest of the turn after the head has settled.
    const turn = talking ? .91 + head.rotation.y * 2 : .18 * sin(.84 * t)
    updateFace(t, moving, turn, talking ? .55 + .1 * breath : .17 * look, talking ? .11 : 0)
    sword.visible = age > 0.3
    sword.scale.setScalar(smoothstep(age, 0.3, 0.76))
    root.visible = !showRobe
    glow.visible = age > 0 || showRobe
    if (!glow.visible) return
    glow.material.uniforms.intensity.value = showRobe ? 0.54 : 1 - smoothstep(age, 3.7, 5.4)
    for (let i = 0; i < dots.count; i++) {
      const f = (i / dots.count + age * 0.63 + 2) % 1
      const a = i * 2.4 + age * 3.5,
        r = (0.44 + 0.24 * f) * (0.7 + 0.3 * sin(i))
      if (showRobe || (age < 1.27 && i % 2 === 0)) {
        dots.setXYZ(i, player.x + cos(a) * r, player.y + 2 * f, player.z + sin(a) * r)
      } else {
        const lag = Math.max(0, age - 1.12 - 0.46 * f) ** 2
        dots.setXYZ(
          i,
          point.x - 6.5 * lag * sin(direction) + r * cos(a),
          point.y + lift * 1.4 + 2.85 * lag + f * 0.67,
          point.z - 6.5 * lag * cos(direction) + r * sin(a)
        )
      }
    }
    dots.needsUpdate = true
  }
  return { angle, depart, frame, update }
}
