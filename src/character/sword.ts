import * as T from 'three'

const { cos, sin, PI } = Math
const metal = (color: number, shine = 42) =>
  new T.MeshPhongMaterial({ color, specular: 0xffefd3, shininess: shine, side: T.DoubleSide })

// Distance from the blade origin to the pommel along local +Z, in metres.
export const flyingSword = { build: makeSword, grip: 1.69 }

export function makeSword(root: T.Group) {
  const gold = metal(0xbe9553),
    brass = metal(0x705131),
    silver = metal(0xabc8c7, 75)
  const steel = metal(0x487581, 58),
    leather = metal(0x1b2932, 16)
  const jade = new T.MeshPhongMaterial({
    color: 0x42a589,
    specular: 0xf1fffa,
    emissive: 0x0b5048,
    shininess: 63,
  })
  const glow = new T.MeshBasicMaterial({ color: 0xadffed })
  const sphere = new T.SphereGeometry(1, 18, 12)
  function add(geometry: T.BufferGeometry, material: T.Material, x = 0, y = 0, z = 0) {
    const mesh = new T.Mesh(geometry, material)
    mesh.position.set(x, y, z)
    root.add(mesh)
    return mesh
  }
  function bead(material: T.Material, x: number, y: number, z: number, w: number, h: number, d: number) {
    add(sphere, material, x, y, z).scale.set(w, h, d)
  }
  function curve(points: number[][], radius: number, material: T.Material) {
    const line = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)))
    add(new T.TubeGeometry(line, 20, radius, 6, false), material)
  }
  // The raised spine and two polished cutting edges share a tapered point.
  const blade = new T.BufferGeometry(),
    positions = [],
    colors = [],
    indices = []
  const bevel = [
    [-1, 0, 0xf4ffff],
    [-0.83, 0.011, 0x94c8ce],
    [-0.23, 0.021, 0x335761],
    [0, 0.032, 0x83a2a6],
    [0.23, 0.021, 0x274351],
    [0.83, 0.011, 0x6c939d],
    [1, 0, 0xe1fffc],
  ]
  for (const side of [-1, 1]) {
    for (const [z, w] of [
      [-2.86, 0.001],
      [-2.32, 0.103],
      [-1.66, 0.134],
      [0.69, 0.151],
      [0.91, 0.115],
    ]) {
      for (const [x, y, c] of bevel) {
        const i = positions.length / 3
        positions.push(w * x, side * y * Math.min(1, w * 10), z)
        colors.push(...new T.Color(c).toArray())
        if (z !== 0.91 && x < 1) indices.push(i, i + 7, i + 1, i + 1, i + 7, i + 8)
      }
    }
  }
  blade.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  blade.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  blade.setIndex(indices)
  blade.computeVertexNormals()
  add(
    blade,
    new T.MeshPhongMaterial({
      vertexColors: true,
      side: T.DoubleSide,
      specular: 0xccffff,
      shininess: 54,
      emissive: 0x071d22,
    })
  )
  for (const s of [-1, 1]) {
    const path = (points: number[][], r: number, m: T.Material) =>
      curve(
        points.map(([x, y, z]) => [x * s, y, z]),
        r,
        m
      )
    path(
      [
        [0, 0.005, -2.76],
        [0.092, 0.014, -2.21],
        [0.114, 0.013, -1.3],
        [0.132, 0.009, 0.72],
      ],
      0.0055,
      glow
    )
    path(
      [
        [0, 0.033, -2.295],
        [0.044, 0.026, -1.67],
        [0.038, 0.028, 0.54],
        [0.082, 0.028, 0.75],
      ],
      0.004,
      gold
    )
    // Swept guard with a pierced space between the bronze wings.
    path(
      [
        [0, 0.014, 0.96],
        [0.135, 0.034, 0.891],
        [0.241, 0.055, 0.716],
        [0.344, 0.082, 0.66],
      ],
      0.029,
      brass
    )
    path(
      [
        [0, 0.054, 0.954],
        [0.115, 0.061, 0.894],
        [0.233, 0.079, 0.7],
        [0.354, 0.096, 0.64],
      ],
      0.012,
      gold
    )
    path(
      [
        [0.011, 0.023, 0.842],
        [0.118, 0.054, 0.785],
        [0.173, 0.071, 0.633],
        [0.273, 0.081, 0.577],
      ],
      0.017,
      silver
    )
    path(
      [
        [0.042, 0.044, 0.897],
        [0.124, 0.059, 0.854],
        [0.114, 0.064, 0.707],
        [0.069, 0.052, 0.754],
        [0.097, 0.064, 0.785],
      ],
      0.009,
      gold
    )
    path(
      [
        [0.26, 0.063, 0.692],
        [0.29, 0.082, 0.65],
        [0.314, 0.087, 0.538],
      ],
      0.014,
      gold
    )
    for (let i = 0; i < 4; i++)
      bead(gold, s * (0.09 + i * 0.037), 0.084, 0.916 - i * 0.046, 0.014, 0.012, 0.019)
  }
  const grip = (z: number, len: number, r1: number, r2: number, mat: T.Material) => {
    add(new T.CylinderGeometry(r1, r2, len, 20), mat, 0, 0, z).rotation.x = PI / 2
  }
  grip(1.226, 0.594, 0.036, 0.041, leather)
  for (let i = 0; i < 12; i++) grip(1.045 + i * 0.034, 0.012, 0.041, 0.041, i % 3 ? steel : brass)
  for (const z of [0.972, 1.495]) {
    grip(z, 0.072, 0.056, 0.055, brass)
    for (const dz of [-0.029, 0.026]) grip(z + dz, 0.013, 0.058, 0.058, gold)
  }
  bead(brass, 0, 0.025, 0.87, 0.113, 0.049, 0.131)
  bead(gold, 0, 0.061, 0.86, 0.081, 0.031, 0.11)
  bead(jade, 0, 0.084, 0.855, 0.057, 0.028, 0.082)
  bead(gold, 0, 0, 1.573, 0.069, 0.052, 0.079)
  bead(jade, 0, 0.031, 1.578, 0.047, 0.023, 0.058)
  add(new T.TorusGeometry(0.048, 0.009, 8, 22), gold, 0, 0, 1.664).rotation.x = PI / 2

  const time = { value: 0 },
    wind = { value: 0 }
  const aura = new T.ShaderMaterial({
    uniforms: { time, wind },
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
    vertexShader: `varying vec2 tc;
      void main(){tc=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `
      varying vec2 tc;
      uniform float time,wind;
      void main(){
        float y=tc.y,x=tc.x-.5;
        float envelope=smoothstep(0.,.36,y)*(1.-smoothstep(.75,1.,y));
        float phase=y*16.+time*2.1;
        float side=abs(x)-.078*envelope;
        float gleam=exp(-abs(side)*39.);
        float beam=exp(-abs(x)*8.)*(.71+.17*sin(phase)+.12*sin(phase*1.83));
        float mist=exp(-abs(side-.058-.038*sin(phase+x*7.))*29.);
        vec3 col=vec3(.12,.7,.86)*beam+vec3(.37,1.,.84)*gleam*.54+vec3(.27,.66,.91)*mist*.27;
        gl_FragColor=vec4(col,envelope*(.57+.41*wind+.073*sin(time*2.3)));
      }`,
  })
  add(new T.PlaneGeometry(1.93, 5.83), aura, 0, -0.026, -0.51).rotation.x = -PI / 2

  const dust = new T.BufferGeometry()
  dust.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      Array.from({ length: 3 * 68 }, (_, i) => 0.5 + 0.5 * sin(234.61 * i)),
      3
    )
  )
  const motes = new T.Points(
    dust,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: { time, wind },
      vertexShader: `
      uniform float time,wind;
      varying float opacity;
      void main(){
        float age=fract(position.x+time*(.56+.21*position.z));
        float a=position.y*31.+age*4.;
        float radius=.13+age*(.2+.15*wind);
        vec3 v=vec3(radius*cos(a),radius*.52*sin(a)+.11*age,mix(-2.,1.7,position.z)+age*(1.+wind*3.));
        vec4 view=modelViewMatrix*vec4(v,1.);
        opacity=sin(age*3.14159)*(.48+.47*wind);
        gl_Position=projectionMatrix*view;
        gl_PointSize=clamp((10.+position.y*27.)/max(1.,-view.z),1.,11.);
      }`,
      fragmentShader: `
      varying float opacity;
      void main(){
        float d=length(gl_PointCoord-.5);
        gl_FragColor=vec4(.55,1.,.87,opacity*(1.-smoothstep(.02,.46,d)));
      }`,
    })
  )
  motes.frustumCulled = false
  root.add(motes)
  const threads = new T.BufferGeometry(),
    strands = 15,
    segments = 15
  const vertices = new T.BufferAttribute(new Float32Array(strands * segments * 6), 3)
  const shades = []
  for (let i = 0; i < strands * segments; i++) {
    const c = new T.Color(i % 3 === 0 ? 0xde7756 : 0x942f22)
    shades.push(...c.toArray(), ...c.toArray())
  }
  threads.setAttribute('position', vertices)
  threads.setAttribute('color', new T.Float32BufferAttribute(shades, 3))
  const tassel = new T.LineSegments(
    threads,
    new T.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.86 })
  )
  tassel.frustumCulled = false
  root.add(tassel)
  return (t: number, turn: number, power: number, dt: number, reset: boolean) => {
    if (reset) time.value = 0
    time.value += dt * (1 + power * 1.45)
    wind.value = power
    for (let i = 0; i < strands; i++) {
      let x = 0,
        y = 0,
        z = 1.705
      for (let j = 0; j < segments; j++) {
        const a = (j + 1) / segments,
          phase = time.value * 2.1 - a * 4
        const n = 2 * (i * segments + j)
        vertices.setXYZ(n, x, y, z)
        x = a * (0.058 * sin(phase) + 0.087 * cos(t * 1.4) - 0.302 * turn + 0.036 * sin(i * 8 + a * 3))
        y = a * (-0.28 + 0.22 * power + 0.031 * cos(phase + i * 0.1))
        z = 1.705 + a * (0.31 + 0.36 * power + 0.057 * sin(i))
        vertices.setXYZ(n + 1, x, y, z)
      }
    }
    vertices.needsUpdate = true
  }
}

// Keep a short history in seconds. Resampling it prevents the trail length
// changing with the frame rate and lets the last wisps drift away on braking.
export function makeTrails(scene: T.Scene) {
  const count = 42
  const history = Array.from({ length: count }, () => ({
    center: new T.Vector3(),
    across: new T.Vector3(),
    time: 0,
  }))
  const position = new T.BufferAttribute(new Float32Array(count * 6), 3)
  const uv = new T.BufferAttribute(new Float32Array(count * 4), 2)
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', position)
  geo.setAttribute('uv', uv)
  const indices = []
  for (let i = 2; i < count * 2; i += 2) indices.push(i - 2, i - 1, i, i, i - 1, i + 1)
  geo.setIndex(indices)
  const time = { value: 0 },
    wind = { value: 0 },
    dash = { value: 0 }
  const mat = new T.ShaderMaterial({
    uniforms: { time, wind, dash },
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
    vertexShader: `varying vec2 tc;
      void main(){tc=uv;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
    fragmentShader: `
      varying vec2 tc;
      uniform float time,wind,dash;
      void main(){
        float y=tc.y;
        float phase=time*3.9-y*19.;
        float x=tc.x+.18*y*sin(phase);
        float veil=exp(-6.*x*x)*(.26+.074*sin(phase+5.*x));
        float filaments=0.;
        for(int i=0;i<5;i++){
          float k=float(i);
          float center=(k-2.)*.157+.107*sin(phase*(.78+.09*k)+k*2.35)+.064*cos(phase*1.49+k);
          float d=abs(x-center);
          filaments+=exp(-d*(68.-36.*y))*(.206+.131*sin(k+phase*.64));
        }
        float fade=smoothstep(0.,mix(.026,.006,dash),y)*(1.-smoothstep(.065,1.,y))*(1.-smoothstep(.58,.97,abs(x)));
        vec3 c=mix(vec3(.125,.91,.82),vec3(.39,.68,1.),y);
        float core=exp(-18.*abs(x+.024*sin(phase*2.)))*dash;
        vec3 light=c*veil*(1.+.52*dash)+vec3(.52,.94,1.)*filaments*(1.+dash);
        gl_FragColor=vec4(light+vec3(1.,.95,.64)*core*.7,fade*wind);
      }`,
  })
  const ribbon = new T.Mesh(geo, mat)
  ribbon.frustumCulled = false
  scene.add(ribbon)
  const rotation = new T.Quaternion()
  return (root: T.Object3D, t: number, reset: boolean, speed: number, surge = 0) => {
    dash.value = surge
    time.value = t
    wind.value = speed
    ribbon.visible = speed > 0.012
    if (reset) for (const point of history) point.time = -1
    if (t - history[1].time >= 0.012) history.unshift(history.pop()!)
    const head = history[0]
    root.getWorldQuaternion(rotation)
    head.time = t
    head.center.set(0, -0.042, 0.46).applyMatrix4(root.matrixWorld)
    head.across.set(1, 0, 0).applyQuaternion(rotation)
    let end = 0
    for (const point of history) {
      const age = (t - point.time) / 0.365
      if (age > 1) break
      const { center, across } = point
      const w = 0.362 + age * 0.92 + surge * (0.25 + age * 0.62)
      const y = center.y + age * (0.09 + 0.073 * sin(t * 5 - age * 9))
      for (const sign of [-1, 1]) {
        position.setXYZ(
          end,
          center.x + sign * w * across.x,
          y + sign * w * across.y,
          center.z + sign * w * across.z
        )
        uv.setXY(end++, sign, age)
      }
    }
    geo.setDrawRange(0, Math.max(0, (end - 2) * 3))
    position.needsUpdate = uv.needsUpdate = true
  }
}
