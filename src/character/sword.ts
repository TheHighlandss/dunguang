import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const { cos, sin, PI } = Math

// Distance from the blade origin to the pommel along local +Z, in metres.
export const flyingSword = { build: makeSword, grip: 1.69 }

// The bevels share positions but not normals. A narrow highlight should travel
// along one plane of the blade instead of rounding over the cutting edge.
function forge(root: T.Group, environment?: T.Texture) {
  const silver = 0xdfe9e5, steel = 0x769aab, blue = 0x304451
  const bronze = 0x88603d, gold = 0xe3b86d, gilt = 0xffe4a0, ink = 0x1a2430
  const metal: T.BufferGeometry[] = [], wrap: T.BufferGeometry[] = [], gems: T.BufferGeometry[] = []
  const pearl = new T.SphereGeometry(1, 18, 10)
  function tint(geo: T.BufferGeometry, color: number, parts = metal) {
    const count = geo.attributes.position.count
    const c = new T.Color(color)
    const rgb = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) c.toArray(rgb, i * 3)
    geo.setAttribute('color', new T.BufferAttribute(rgb, 3))
    geo.deleteAttribute('uv')
    parts.push(geo)
  }
  function bead(x: number, y: number, z: number, w: number, h: number, d: number, color: number, parts = metal) {
    tint(pearl.clone().scale(w, h, d).translate(x, y, z), color, parts)
  }
  function wire(points: number[][], r: number, color: number, parts = metal) {
    const line = new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)))
    tint(new T.TubeGeometry(line, Math.max(12, points.length * 2), r, 6, false), color, parts)
  }
  // A faceted section swept through [z, half width, height, centre x, centre y].
  function sweep(rows: number[][], section: number[][]) {
    for (let j = 1; j < section.length; j++) {
      const xyz: number[] = [], index: number[] = []
      for (const [z, w, h, x = 0, y = 0] of rows) {
        const i = xyz.length / 3
        for (const [u, v] of [section[j - 1], section[j]]) xyz.push(x + w * u, y + h * v, z)
        if (i) index.push(i - 2, i, i - 1, i - 1, i, i + 1)
      }
      const geo = new T.BufferGeometry()
      geo.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
      geo.setIndex(index)
      geo.computeVertexNormals()
      tint(geo, section[j][2])
    }
  }
  const blade = [
    [-2.86, .0001, .0001], [-2.55, .082, .018], [-2.19, .115, .026],
    [-.91, .134, .03], [.53, .149, .032], [.704, .153, .033], [.913, .106, .035],
  ]
  for (const s of [-1, 1]) {
    sweep(blade, [
      [-1, 0], [-.78, s * .44, silver], [-.68, s * .48, steel],
      [-.63, s * .46, blue], [-.57, s * .57, silver], [-.18, s * .93, steel],
      [-.11, s * .78, blue], [0, s * 1.08, silver], [.11, s * .78, steel],
      [.18, s * .93, blue], [.57, s * .57, steel], [.63, s * .46, silver],
      [.68, s * .48, blue], [.78, s * .44, steel], [1, 0, silver],
    ])
    const inlay = (path: number[][], r: number, color: number, parts = metal) =>
      wire(path.map(([x, y, z]) => [s * x, y, z]), r, color, parts)
    inlay([[0, .019, -2.51], [.029, .026, -2.08], [.041, .028, -.61],
      [.051, .028, .42], [.092, .024, .642]], .0028, gilt)
    // Fluted quillons curve towards the point. The return curl leaves
    // an open space between the inset silver feather and its bronze frame.
    sweep([
      [.508, .001, .001, s * .324, .069], [.615, .024, .015, s * .29, .066],
      [.686, .048, .026, s * .237, .056], [.736, .067, .03, s * .191, .039],
      [.796, .094, .042, s * .133, .025], [.896, .108, .053, s * .058, .009],
      [.963, .053, .047, s * .024, .004],
    ], [[-1, 0], [-.78, .58, gilt], [0, 1, gold], [.76, .58, bronze], [1, 0, gold],
        [.61, -.67, bronze], [0, -1, gold], [-.61, -.67, bronze], [-1, 0, gilt]])
    inlay([[.03,.062,.939],[.151,.075,.817],[.267,.092,.674],[.317,.076,.552]], .009, gilt)
    inlay([[.042,.041,.848],[.066,.06,.753],[.137,.06,.648],[.199,.079,.612],
      [.187,.082,.652],[.155,.081,.665]], .013, silver)
    inlay([[.101,.051,.857],[.193,.068,.815],[.263,.083,.769],[.344,.092,.67],
      [.324,.095,.644],[.299,.094,.685]], .01, gold)
    for (let j = 0; j < 4; j++)
      bead(s * (.1 + j * .032), .063 + j * .003, .844 - j * .036, .01, .012, .014, silver)
    bead(s * .155, .081, .665, .014, .014, .014, silver)
    bead(s * .299, .094, .685, .011, .011, .011, gold)
  }
  const ring = (z: number, length: number, r: number, color: number, parts = metal) =>
    tint(new T.CylinderGeometry(r, r, length, 24).rotateX(PI / 2).translate(0, 0, z), color, parts)
  ring(1.235, .61, .042, ink, wrap)
  for (let j = 0; j < 11; j++) {
    const band = new T.TorusGeometry(.042, .0055, 6, 20).rotateX(j % 2 ? .36 : -.36)
    tint(band.translate(0, 0, 1.061 + j * .04), j % 2 ? 0x57717a : 0x384350, wrap)
  }
  for (const z of [.984, 1.525]) {
    ring(z, .081, .055, bronze)
    ring(z, .055, .057, blue)
    for (const dz of [-.038, -.021, .021, .038]) ring(z + dz, .008, .06, gold)
  }
  for (const [z, w] of [[.854, .108], [1.599, .068]]) {
    bead(0, .009, z, w, w * .62, w * 1.3, bronze)
    bead(0, .026, z, w * .88, w * .55, w * 1.21, gilt)
    bead(0, .045, z, w * .65, w * .42, w, blue)
    // Light collecting at the base of the cabochon under a darker crown.
    bead(0, .057, z, w * .54, w * .36, w * .81, gold)
    const stone = pearl.clone()
    tint(stone, 0xffffff, gems)
    const { position, color } = stone.attributes
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i), y = position.getY(i), depth = position.getZ(i)
      const value = .58 - .33 * y + .29 * depth + .08 * cos(16 * x + 6 * depth)
      color.setXYZ(i, .008 + .05 * value, .045 + .62 * value, .047 + .52 * value)
    }
    stone.scale(w * .48, w * .39, w * .74).translate(0, .06, z)
  }
  tint(new T.TorusGeometry(.044, .009, 8, 24).rotateX(PI / 2).translate(0, 0, 1.666), gold)
  function assemble(name: string, parts: T.BufferGeometry[], params: T.MeshStandardMaterialParameters) {
    const material = new T.MeshStandardMaterial({
      vertexColors: true, envMap: environment ?? null, envMapIntensity: .86, ...params,
    })
    const mesh = new T.Mesh(mergeGeometries(parts), material)
    mesh.name = name
    root.add(mesh)
  }
  assemble('tempered-steel', metal, { metalness: .78, roughness: .26, side: T.DoubleSide })
  assemble('braided-grip', wrap, { metalness: .09, roughness: .66 })
  assemble('jade-inlay', gems, { roughness: .12, emissive: 0x031a17 })
}

export function makeSword(root: T.Group, environment?: T.Texture) {
  forge(root, environment)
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
        gl_FragColor=vec4(col,envelope*(.39+.41*wind+.073*sin(time*2.3)));
      }`,
  })
  const glow = new T.Mesh(new T.PlaneGeometry(1.93, 5.83), aura)
  glow.rotation.x = -PI / 2
  glow.position.set(0, -0.026, -0.51)
  root.add(glow)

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
  // Give the silk cords a width in world space so they do not break up
  // into dotted one-pixel lines. Only the bend and time change each frame.
  const threads = new T.BufferGeometry()
  const positions: number[] = [], indices: number[] = []
  for (let strand = 0; strand < 22; strand++) {
    for (let j = 0; j <= 20; j++) {
      const n = positions.length / 3
      positions.push(-1, j / 20, strand, 1, j / 20, strand)
      if (j) indices.push(n - 2, n - 1, n, n, n - 1, n + 1)
    }
  }
  threads.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  threads.setIndex(indices)
  const bend = { value: 0 }
  const tassel = new T.Mesh(threads, new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: { time, wind, bend },
    vertexShader: `
      uniform float time,wind,bend;
      varying vec3 silk;
      void main(){
        float t=position.y, seed=position.z;
        float free=smoothstep(.21,.87,t);
        float phase=time*2.1-t*4.;
        float knot=1.-smoothstep(.029,.081,abs(t-.17));
        float radius=.006+.024*knot+.034*free;
        vec2 spread=vec2(cos(seed*2.4+free),sin(seed*2.4-free*.5));
        vec2 swing=vec2(.079*sin(phase)-.29*bend,-.37+.26*wind+.069*cos(phase));
        vec3 p=vec3(t*swing+radius*spread,1.7+t*(.34+.38*wind)+.08*free*sin(seed));
        vec4 v=modelViewMatrix*vec4(p,1.);
        float width=(.006+.009*knot)*(1.-smoothstep(.64,1.04,t));
        v.xy+=position.x*width*normalize(vec2(.77+.17*sin(seed),.57*cos(seed)));
        silk=vec3(t,spread.y,knot);
        gl_Position=projectionMatrix*v;
      }`,
    fragmentShader: `
      varying vec3 silk;
      void main(){
        vec3 red=mix(vec3(.38,.034,.044),vec3(.77,.158,.115),.5+.5*silk.y);
        float gold=1.-smoothstep(.008,.016,abs(silk.x-.233));
        gl_FragColor=vec4(mix(red*(1.+.29*silk.z),vec3(.98,.69,.32),gold),1.);
      }`,
  }))
  tassel.frustumCulled = false
  root.add(tassel)
  return (_t: number, turn: number, power: number, dt: number, reset: boolean) => {
    if (reset) time.value = 0
    time.value += dt * (1 + power * 1.45)
    wind.value = power
    bend.value = turn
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
    dash = { value: 0 },
    leaf = { value: 0 }
  const mat = new T.ShaderMaterial({
    uniforms: { time, wind, dash, leaf },
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
    vertexShader: `varying vec2 tc;
      void main(){tc=uv;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
    fragmentShader: `
      varying vec2 tc;
      uniform float time,wind,dash,leaf;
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
        light=mix(light,vec3(.53,1.,.22)*veil+vec3(.83,1.,.54)*filaments*(1.+dash),leaf);
        gl_FragColor=vec4(light+vec3(1.,.95,.64)*core*.7,fade*wind);
      }`,
  })
  const ribbon = new T.Mesh(geo, mat)
  ribbon.frustumCulled = false
  scene.add(ribbon)
  const rotation = new T.Quaternion()
  return (root: T.Object3D, t: number, reset: boolean, speed: number, surge = 0, onLeaf = false) => {
    leaf.value = Number(onLeaf)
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
      const age = (t - point.time) / (onLeaf ? .205 : .365)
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
