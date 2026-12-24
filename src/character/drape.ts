import type { Wardrobe } from './wardrobe.ts'
import * as T from 'three'

const { sin, cos } = Math
const { lerp, smoothstep } = T.MathUtils
const segments = 12
const pathLength = segments + 1
const gustRate = (wind: number) => 2.27 + 2.73 * wind

// Integrate bending, not vertex positions. Unit tangents keep the length of
// every segment fixed, including during a sudden turn or a low-frame-rate burst.
export function makeGuide(length: number, side: number, phase: number, drag: number, stiffness: number) {
  const tangents = Array.from({ length: segments }, () => new T.Vector3(0, -1, 0))
  const velocity = tangents.map(() => new T.Vector3())
  const points = Array.from({ length: pathLength }, () => new T.Vector3())
  const force = new T.Vector3(),
    target = new T.Vector3()
  const step = length / segments
  function advance(dt: number, wind: number, bank: number, lift: number, brake: number, clock: number, reset: boolean) {
    const count = Math.max(1, Math.ceil(dt * 120)),
      h = dt / count
    const strength = 0.12 + drag * wind
    for (let tick = 0; tick < count; tick++) {
      const time = clock - (count - 1 - tick) * h * gustRate(wind)
      for (let i = 0; i < segments; i++) {
        const u = (i + 0.5) / segments
        const direction = tangents[i],
          rate = velocity[i]
        const beat = time - u * 5.1 + phase
        const gust =
          (0.174 + 0.26 * wind) * sin(beat) +
          0.165 * sin(0.62 * time - 2.1 * u) +
          0.089 * cos(1.91 * beat + 0.3 * phase)
        const sweep = side * (1.1 - 0.6 * u) + gust * (0.74 + 1.51 * u) - bank * (0.54 + 1.14 * wind) * u
        force
          .set(
            sweep,
            -1 - lift * 1.55 + wind * (0.14 + 0.33 * sin(beat * 1.42) * u) + brake * 0.36,
            strength * (0.55 + 0.75 * u) + 0.08 * cos(beat) + brake * 0.54
          )
          .normalize()
        target.copy(force)
        if (i > 0) target.lerp(tangents[i - 1], 0.59).normalize()
        if (reset) {
          direction.copy(target)
          rate.setScalar(0)
        } else {
          const frequency = stiffness * (1 - 0.38 * u)
          rate.addScaledVector(target.sub(direction), frequency * frequency * h)
          rate.multiplyScalar(1 / (1 + 1.58 * frequency * h))
          direction.addScaledVector(rate, h).normalize()
          rate.addScaledVector(direction, -rate.dot(direction))
        }
      }
    }
    for (let i = 0; i < segments; i++) points[i + 1].copy(points[i]).addScaledVector(tangents[i], step)
  }
  return { advance, points }
}

// One draw for all locks, flyaways and silk ribbons. Several tapered strands
// share a guide, so the hair moves in coherent clumps without a bone per strand.
type Guide = ReturnType<typeof makeGuide>
type StrandGuide = Guide & { joint: T.Group, anchor: T.Vector3, type: number }

function strandMesh(guides: StrandGuide[], clock: T.IUniform<number>, wardrobe: Wardrobe) {
  const position: number[] = [],
    profile: number[] = [],
    progress: number[] = [],
    indices: number[] = []
  function strand(id: number, width: number, length: number, phase: number, type: number, offset: number) {
    const start = position.length / 3
    const across = 4
    for (let i = 0; i <= segments; i++) {
      for (let j = 0; j <= across; j++) {
        position.push(id * pathLength, i * length, j / across - 0.5)
        profile.push(width, phase, type, offset)
        progress.push(i / segments)
        if (i === segments || j === across) continue
        const a = start + i * (across + 1) + j,
          b = a + across + 1
        indices.push(a, b, a + 1, b, b + 1, a + 1)
      }
    }
  }
  const paths = []
  for (const [id, guide] of guides.entries()) {
    paths.push(...guide.points)
    if (guide.type === 0) {
      const p = id * 2.395
      strand(id, 0.048, 0.96, p, 0, 0)
      strand(id, 0.029, 0.87 + 0.09 * sin(p), p + 0.71, 0, -0.013)
      strand(id, 0.012, 0.98, p + 1.68, 0, 0.016)
      for (let i = 0; i < 3; i++)
        strand(id, 0.0035, 0.84 + 0.145 * cos(i + p), p + 2.17 * i, 0, 0.032 * sin(7 * i + p))
    } else strand(id, guide.type === 3 ? 0.128 : guide.type === 1 ? 0.081 : 0.018, 1, id, guide.type, 0)
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  geometry.setAttribute('profile', new T.Float32BufferAttribute(profile, 4))
  geometry.setAttribute('progress', new T.Float32BufferAttribute(progress, 1))
  geometry.setIndex(indices)
  const material = new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: { paths: { value: paths }, clock, reward: wardrobe.reward, scarf: wardrobe.scarf, silverTrim: wardrobe.trim },
    vertexShader: `
      attribute vec4 profile;
      attribute float progress;
      uniform vec3 paths[${paths.length}];
      uniform float clock,scarf;
      varying vec3 tangent,eye,n;
      varying vec4 strand;
      void main(){
        int root=int(position.x);
        float u=progress;
        float b=position.z;
        int i=min(int(position.y),${segments - 1});
        int index=root+i;
        vec3 p=mix(paths[index],paths[index+1],position.y-float(i));
        vec3 axis=normalize(paths[index+1]-paths[max(root,index-1)]);
        float phase=profile.y;
        bool hair=profile.z<.5;
        vec3 crosswise=normalize(cross(axis,vec3(1.,0.,0.)));
        vec3 right=cross(crosswise,axis);
        float ripple=sin(clock*.85+phase-u*5.4);
        float twist=hair?.49*sin(phase+u*5.):.23+u*(1.35*ripple+.66*sin(phase-u*9.));
        vec3 width=right*cos(twist)+crosswise*sin(twist);
        vec3 face=normalize(cross(axis,width));
        float taper=hair?pow(max(.001,1.-u*u*u),.63):1.-.24*u*u;
        float w=profile.x*taper;
        if(profile.z>2.5)w*=scarf*.7*sin(3.14159*pow(u,.83));
        float split=profile.w*(.57+u)+u*(hair?.026:.047)*ripple;
        p+=width*(w*b+split)+face*(w*(.25-b*b)*.74+u*profile.w*cos(phase+u*6.));
        n=normalMatrix*normalize(face+width*b*1.62);
        tangent=normalize(normalMatrix*axis);
        strand=vec4(b,u,profile.y,profile.z);
        vec4 view=modelViewMatrix*vec4(p,1.);
        eye=-view.xyz;
        gl_Position=projectionMatrix*view;
      }`,
    fragmentShader: `
      uniform float reward,silverTrim;
      varying vec3 tangent,eye,n;
      varying vec4 strand;
      void main(){
        vec3 view=normalize(eye),normal=normalize(n);
        if(dot(view,normal)<0.)normal=-normal;
        float x=strand.x,y=strand.y;
        vec3 light=mat3(viewMatrix)*normalize(vec3(.44,.61,-.76));
        float diff=clamp(dot(normal,light),0.,1.);
        float edge=pow(1.-abs(dot(view,normal)),3.);
        float thread=sin(72.*x+strand.z+sin(y*8.));
        if(strand.w<.5){
          float d=dot(normalize(tangent),normalize(view+light));
          float sheen=pow(max(0.,1.-d*d),15.)*(.26+.74*diff);
          vec3 sky=normalize(view+vec3(-.66,.31,.6));
          float longitudinal=dot(normalize(tangent),sky);
          float spec=pow(max(0.,1.-longitudinal*longitudinal),21.)*pow(max(0.,dot(normal,sky)),6.);
          vec3 hair=vec3(.075,.062,.06)*(.99+.13*thread+.24*sin(strand.z));
          hair+=vec3(.125,.139,.155)*spec*(.76+.21*thread);
          hair+=vec3(.23,.22,.245)*sheen*(.85+.15*thread);
          hair+=vec3(.26,.205,.15)*edge*(.46+diff);
          gl_FragColor=vec4(hair,1.);
        }else{
          vec3 cloth=mix(vec3(.32,.25,.14),vec3(.068,.159,.198),reward);
          if(strand.w>1.5)cloth=vec3(.125,.088,.074);
          if(strand.w>2.5)cloth=mix(vec3(.62,.73,.82),vec3(.37,.54,.67),.55*y);
          float border=smoothstep(.36,.45,abs(x))*(1.-smoothstep(.46,.5,abs(x)));
          float trim=strand.w>1.5?.1:mix(.84,.34,reward);
          cloth=mix(cloth,mix(vec3(.86,.71,.44),vec3(.62,.88,.86),silverTrim),border*trim);
          gl_FragColor=vec4(cloth*(.65+.53*diff+normal.y*.22+.031*thread)+edge*.196,1.);
        }
      }`,
  })
  const mesh = new T.Mesh(geometry, material)
  mesh.frustumCulled = false
  return mesh
}

export function drape(body: T.Group, head: T.Group, waist: T.Group, chest: T.Group, wardrobe: Wardrobe) {
  const clock = { value: 0 },
    guides: StrandGuide[] = []
  function addGuide(
    joint: T.Group, anchor: T.Vector3, type: number, length: number, side: number, phase: number,
    drag: number, stiffness: number
  ) {
    guides.push({ ...makeGuide(length, side, phase, drag, stiffness), joint, anchor, type })
  }
  for (let i = -5; i <= 5; i++) {
    const f = i * 0.2
    addGuide(
      head,
      new T.Vector3(f * 0.058, 1.767 - 0.05 * f * f, 0.117 - 0.024 * f * f),
      0,
      0.755 - 0.127 * f * f + 0.034 * sin(i * 8.1),
      0.141 * f,
      i * 0.265,
      1.81 + 0.33 * cos(i * 3.47),
      25 + 5 * sin(i * 1.3)
    )
  }
  const skirts: Guide[] = []
  for (const s of [-1, 1]) {
    addGuide(head, new T.Vector3(0.023 * s, 1.824, 0.059), 2, 0.686 + s * 0.069, 0.228 * s, s * 1.5, 2.54, 27)
    addGuide(waist, new T.Vector3(0.17 * s, 1.072, 0.091), 1, 0.954 + s * 0.065, 0.36 * s, s * 1.24, 2.82, 20)
    addGuide(chest, new T.Vector3(0.043 * s, 1.496, 0.098), 3, 0.122 + s * 0.014, 0.1 * s, s * 1.79, 2.75, 20)
    skirts.push(makeGuide(0.83, 0.062 * s, s * 0.93, 1.91, 20))
  }
  const mesh = strandMesh(guides, clock, wardrobe)
  body.add(mesh)
  const inv = new T.Matrix4(),
    back = new T.Vector3(),
    lower = new T.Vector3()
  const hem = skirts.flatMap((g) => g.points.map(() => new T.Vector3()))
  let elapsed = 0
  function update(dt: number, wind: number, bank: number, lift: number, brake: number, reset: boolean) {
    if (reset) elapsed = 0
    elapsed += dt * gustRate(wind)
    clock.value = elapsed
    head.updateWorldMatrix(true, false)
    chest.updateWorldMatrix(true, false)
    waist.updateWorldMatrix(true, false)
    inv.copy(body.matrixWorld).invert()
    back.set(0, 1.407, 0.225).applyMatrix4(chest.matrixWorld).applyMatrix4(inv)
    lower.set(0, 1.097, 0.195).applyMatrix4(waist.matrixWorld).applyMatrix4(inv)
    for (const g of guides) {
      const anchor = g.points[0].copy(g.anchor)
      const tied = g.type === 0 && wardrobe.reward.value
      if (tied) anchor.set(g.anchor.x * 0.37, 1.85, 0.082)
      anchor.applyMatrix4(g.joint.matrixWorld).applyMatrix4(inv)
      g.advance(dt, wind, bank, lift, brake, elapsed, reset)
      if (g.type === 1) {
        // Carry the waist ribbons around the outside of the flaring coat.
        const side = Math.sign(g.anchor.x)
        for (let i = 1; i <= segments; i++) {
          const p = g.points[i]
          const edge = 0.163 + 0.153 * smoothstep(i, 0, 8) + 0.172 * wind * smoothstep(i, 1, 9)
          p.x = side * Math.max(side * p.x, edge)
        }
      }
      if (g.type === 3) {
        // Hold the scarf clear of the shoulder before the tails separate.
        for (let i = 1; i <= 4; i++) {
          const p = g.points[i]
          p.z = Math.max(p.z, g.points[0].z + 0.051 * smoothstep(i, 0, 4))
        }
      }
      if (g.type === 0 || g.type === 2) {
        // Keep the hair outside the nape and upper back during braking.
        for (let i = 1; i <= segments; i++) {
          const p = g.points[i]
          const limit = lerp(lower.z, back.z, smoothstep(p.y, lower.y, back.y))
          const nape = smoothstep(p.y, back.y, g.points[0].y)
          // A high ponytail clears the crown before gravity takes over.
          const crown = tied ? 0.068 * smoothstep(i, 0, 2) * (1 - smoothstep(i, 2, 5)) : 0
          p.z = Math.max(p.z, lerp(limit, g.points[0].z, nape) + crown)
        }
      }
    }
    for (let side = 0; side < 2; side++) {
      const g = skirts[side]
      g.advance(dt, wind, bank, lift, brake, elapsed, reset)
      for (let i = 0; i <= segments; i++) {
        const delta = hem[i + side * pathLength]
        delta.copy(g.points[i])
        delta.y += (0.83 * i) / segments
      }
    }
  }
  return { update, hem, clock }
}
