import type { Wardrobe } from './wardrobe.ts'
import { sun, rimLight } from '../world/environment/sun.ts'
import * as T from 'three'

const { sin, cos } = Math
const { lerp, smoothstep } = T.MathUtils
const segments = 12
const pathLength = segments + 1
const gustRate = (wind: number) => 2.27 + 2.73 * wind

const hair = 0, sash = 1, tie = 2, scarf = 3, skirt = 4

interface Draping {
  back: T.Vector3
  lower: T.Vector3
  wrist: T.Vector3
  palm: number
  tied: boolean
  slip: number
}

// Integrate bending, not vertex positions. Each spring follows the one nearer
// the root, so a change in airflow travels down the lock instead of scaling it.
export function makeGuide(length: number, side: number, phase: number, drag: number, stiffness: number, kind = skirt) {
  const tangents = Array.from({ length: segments }, () => new T.Vector3(0, -1, 0))
  const velocity = tangents.map(() => new T.Vector3())
  const points = Array.from({ length: pathLength }, () => new T.Vector3())
  const target = new T.Vector3(), last = new T.Vector3(), inertia = new T.Vector3()
  const lock = kind === hair || kind === tie
  const weight = kind === skirt ? .69 : kind === scarf ? 1.13 : 1
  const follow = lock ? .66 : kind === skirt ? .59 : .52

  function advance(
    dt: number, wind: number, bank: number, lift: number, brake: number, clock: number, reset: boolean,
    body?: Draping
  ) {
    const tied = kind === hair && body?.tied
    const step = (length + (tied ? .22 : 0)) / segments
    // Measure the attachment in character space. Crossing the valley (or
    // riding a ferry) must not apply the character's translation a second time.
    if (reset) inertia.setScalar(0)
    else if (dt > 0) {
      target.subVectors(last, points[0]).multiplyScalar(1 / dt).clampLength(0, 2.5)
      inertia.lerp(target, 1 - Math.exp(-12 * dt))
    }
    last.copy(points[0])
    const ticks = Math.max(1, Math.ceil(dt * 120))
    const h = dt / ticks
    const air = .105 + drag * wind
    const cross = bank * (.34 + .94 * wind) + (body?.slip ?? 0) * 1.8
    for (let tick = 0; tick < ticks; tick++) {
      const time = clock - (ticks - 1 - tick) * h * gustRate(wind)
      for (let i = 0; i < segments; i++) {
        const u = (i + .5) / segments
        const direction = tangents[i], rate = velocity[i]
        // A shared, slow breeze moves the mass. Smaller pressure waves separate
        // the ends, with little motion at the bindings or when at rest.
        const beat = time - 5.6 * u
        const gust = .55 * sin(time * .56 - 2.8 * u) + .31 * sin(beat + phase) + .14 * cos(beat * 1.83 - phase)
        const loose = (.075 + .44 * wind) * (.22 + 1.84 * u) * weight
        const crown = (tied || kind === tie) ? 1 - smoothstep(u, 0, .19) : 0
        const eddy = .69 * sin(.42 * time - 1.73 * u) + .31 * cos(.71 * time - u)
        const sweep = side * (.84 - .36 * u + .95 * wind) + loose * gust - cross * (.26 + u)
          + wind * eddy * (lock ? .93 : .29)
        const sway = loose * (1.14 * sin(beat - phase * .74) + .63 * cos(beat * 1.57 + phase))
          + weight * wind * (.31 * sin(time * .84 - 3.8 * u) + .13 * cos(beat * 1.22))
        target.set(
          sweep,
          -1 - .69 * lift + .16 * wind + sway + crown * .52 + .43 * brake,
          air * (.77 + .72 * u) + .045 * cos(beat) + .88 * crown + .21 * brake
        ).addScaledVector(inertia, .51 * (1 - .66 * u)).normalize()
        if (i > 0) target.lerp(tangents[i - 1], follow).normalize()
        if (reset) {
          direction.copy(target)
          rate.setScalar(0)
        } else {
          const frequency = stiffness * (1 - .43 * u)
          rate.addScaledVector(target.sub(direction), frequency * frequency * h)
          rate.multiplyScalar(1 / (1 + (1.57 - .46 * u) * frequency * h))
          direction.addScaledVector(rate, h).normalize()
          rate.addScaledVector(direction, -rate.dot(direction))
        }
      }
    }
    // Project each link against the neck/back or the outside of the coat
    // *before* placing the next link. Sliding along a surface preserves length.
    for (let i = 0; i < segments; i++) {
      const a = points[i], p = points[i + 1]
      p.copy(a).addScaledVector(tangents[i], step)
      if (!body || kind === skirt) continue
      const u = (i + 1) / segments
      if (kind === sash) {
        const sign = Math.sign(side)
        const edge = .163 + (.17 + .12 * wind) * smoothstep(u, 0, .67)
        if (sign * p.x < edge) p.x = sign * edge
      } else {
        const { lower, back } = body
        const shoulder = lerp(lower.z, back.z, smoothstep(p.y, lower.y, back.y))
        const neck = smoothstep(p.y, back.y, Math.max(back.y + .01, points[0].y))
        const arch = lock ? .045 * smoothstep(u, 0, .13) * (1 - smoothstep(u, .13, .33)) : 0
        let clear = lerp(shoulder, points[0].z, neck) + arch
        // The resting hand crosses behind the waist. Let the lengths slide
        // over it and release the bend smoothly when the wrist moves away.
        if (kind === hair && body.palm > 0) {
          const dx = Math.abs(p.x - body.wrist.x + .063)
          const dy = Math.abs(p.y - body.wrist.y + .046)
          const weight = (1 - smoothstep(dx, .073, .24)) * (1 - smoothstep(dy, .073, .335))
          clear += body.palm * weight
        }
        const edge = kind === scarf ? lerp(points[0].z, shoulder + .085, smoothstep(u, 0, .31)) : clear
        if (p.z < edge) p.z = edge
      }
      p.sub(a).setLength(step).add(a)
    }
  }
  return { advance, points }
}

// One draw for all locks, flyaways and silk ribbons. Several tapered strands
// share a guide, so the hair moves in coherent clumps without a bone per strand.
type Guide = ReturnType<typeof makeGuide>
type StrandGuide = Guide & { joint: T.Group, anchor: T.Vector3, type: number }

function strandMesh(guides: StrandGuide[], clock: T.IUniform<number>, wardrobe: Wardrobe, weather: T.Vector4) {
  const position: number[] = [],
    profile: number[] = [],
    progress: number[] = [],
    indices: number[] = []
  function strand(id: number, width: number, length: number, phase: number, type: number, offset: number) {
    const start = position.length / 3
    // Spend vertices on curvature along the locks. The fine strands only
    // need one strip across their width.
    const across = width < .015 ? 1 : type === hair ? 4 : 6
    const rows = segments * 2
    for (let i = 0; i <= rows; i++) {
      for (let j = 0; j <= across; j++) {
        position.push(id * pathLength, i * length * segments / rows, j / across - 0.5)
        profile.push(width, phase, type, offset)
        progress.push(i / rows)
        if (i === rows || j === across) continue
        const a = start + i * (across + 1) + j,
          b = a + across + 1
        indices.push(a, b, a + 1, b, b + 1, a + 1)
      }
    }
  }
  const paths = []
  for (const [id, guide] of guides.entries()) {
    paths.push(...guide.points)
    if (guide.type === hair) {
      const p = id * 2.395
      strand(id, .051, .942 + .052 * cos(p), p, hair, 0)
      strand(id, .027, .87 + .09 * sin(p), p + .71, hair, -.013)
      strand(id, .012, .918 + .066 * sin(p * 1.8), p + 1.68, hair, .016)
      for (let i = 0; i < 4; i++)
        strand(id, .0028, .85 + .145 * cos(i + p), p + 2.17 * i, hair, .032 * sin(7 * i + p))
    } else strand(id, guide.type === scarf ? .128 : guide.type === sash ? .081 : .018, 1, id, guide.type, 0)
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  geometry.setAttribute('profile', new T.Float32BufferAttribute(profile, 4))
  geometry.setAttribute('progress', new T.Float32BufferAttribute(progress, 1))
  geometry.setIndex(indices)
  const material = new T.ShaderMaterial({
    side: T.DoubleSide,
    alphaToCoverage: true,
    uniforms: {
      paths: { value: paths }, clock, reward: wardrobe.reward, scarf: wardrobe.scarf, silverTrim: wardrobe.trim,
      weather: { value: weather }, sunDirection: { value: sun },
    },
    vertexShader: `
      attribute vec4 profile;
      attribute float progress;
      uniform vec3 paths[${paths.length}];
      uniform float clock,scarf,reward;
      varying vec3 tangent,eye,n;
      varying vec4 strand;
      void main(){
        if(profile.z>2.5 && scarf<.5){
          gl_Position=vec4(2.,2.,2.,1.);
          return;
        }
        int root=int(position.x);
        float u=progress;
        float b=position.z;
        int i=min(int(position.y),${segments - 1});
        int index=root+i;
        // Cubic Hermite interpolation uses the same tangent on both sides
        // of a link. The fine strands then share a continuous highlight.
        float f=position.y-float(i);
        vec3 start=paths[index], end=paths[index+1];
        vec3 a=(end-paths[max(root,index-1)])*.5;
        vec3 d=(paths[min(root+${segments},index+2)]-start)*.5;
        vec3 p=mix(start,end,f*f*(3.-2.*f))+f*(1.-f)*((1.-f)*a-f*d);
        vec3 axis=normalize(mix(a,d,f)+3.*f*(1.-f)*(2.*(end-start)-a-d));
        float phase=profile.y;
        bool hair=profile.z<.5;
        vec3 crosswise=normalize(cross(axis,vec3(1.,.001,0.)));
        vec3 right=cross(crosswise,axis);
        float ripple=sin(clock*.85+phase-u*5.4);
        float twist=hair?.94*sin(phase+u*3.1)+u*.29*ripple:.17+u*(1.14*ripple+.43*sin(phase-u*8.));
        if(profile.z>2.5)twist=.38+(.18+.96*u)*sin(phase-u*5.+clock*.61);
        vec3 width=right*cos(twist)+crosswise*sin(twist);
        vec3 face=normalize(cross(axis,width));
        float taper=hair?pow(max(.001,1.-u*u),.81):1.-.24*u*u;
        float w=profile.x*taper;
        if(profile.z>2.5)w*=scarf*(.76+.09*sin(3.14159*u))*(1.-.58*pow(u,9.));
        if(hair)w*=(.71+.74*smoothstep(0.,.24,u))*(1.+reward*(.23+.09*sin(phase+u*5.)));
        float split=profile.w*(.37+u)+u*(hair?.014:.023)*ripple;
        if(hair){
          float fine=1.-smoothstep(.004,.029,profile.x);
          float flex=u*(.029+.056*fine);
          split+=flex*sin(phase-u*5.7+clock*.73);
          p+=face*flex*cos(phase-u*6.3+clock*.61);
          // Cut the ends on a bias and split the wide tips into tapered locks.
          float tip=smoothstep(.73,1.,u)*(1.-fine);
          p-=axis*tip*(.014+.013*sin(phase)+.029*taper*abs(sin(phase+5.9*b)));
          split+=.019*tip*taper*sin(phase+7.*b);
        }else{
          p+=face*(.11*w*cos(8.*b-u*3.+phase)*sin(3.14159*u));
          p-=axis*.35*w*abs(b)*smoothstep(.84,1.,u);
        }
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
      ${rimLight}
      varying vec3 tangent,eye,n;
      varying vec4 strand;
      void main(){
        vec3 view=normalize(eye),normal=normalize(n);
        if(dot(view,normal)<0.)normal=-normal;
        float x=strand.x,y=strand.y;
        vec3 light=mat3(viewMatrix)*normalize(vec3(.44,.61,-.76));
        float diff=clamp(dot(normal,light),0.,1.);
        float edge=pow(max(0.,1.-abs(dot(view,normal))),3.);
        float thread=sin(72.*x+strand.z+sin(y*8.))*(1.-smoothstep(.9,3.,fwidth(72.*x)));
        if(strand.w<.5){
          vec3 halfDir=normalize(view+light);
          float d=dot(normalize(tangent),halfDir);
          float slope=dot(normal,halfDir);
          float sheen=pow(max(0.,1.-pow(abs(d+.064*slope),2.)),21.)*(.26+.74*diff);
          vec3 sky=normalize(view+vec3(-.66,.31,.6));
          float longitudinal=dot(normalize(tangent),sky);
          float spec=pow(max(0.,1.-longitudinal*longitudinal),21.)*pow(max(0.,dot(normal,sky)),6.);
          vec3 hair=vec3(.075,.062,.06)*(.99+.19*thread+.21*sin(strand.z));
          hair+=vec3(.125,.139,.155)*spec*(.76+.21*thread);
          hair+=vec3(.205,.197,.209)*sheen*(.72+.24*thread);
          hair+=vec3(.26,.205,.15)*edge*(.46+diff);
          float filament=sin(167.*x+5.*sin(y*4.+strand.z))*(1.-smoothstep(.8,3.,fwidth(167.*x)));
          float rim=pow(max(0.,1.-pow(abs(d-.11*slope),2.)),34.);
          hair+=vec3(.38,.249,.141)*rim*(.24+.76*edge)+vec3(.031,.022,.014)*filament;
          hair+=rimLight(normal,view,edge+.26*smoothstep(.31,.5,abs(x)))*(.75+.14*thread);
          hair*=.71+.29*smoothstep(.0,.24,y);
          float aa=clamp(fwidth(x)*.52,.014,.43);
          gl_FragColor=vec4(hair,smoothstep(0.,aa,.5-abs(x)));
        }else{
          vec3 cloth=mix(vec3(.32,.25,.14),vec3(.068,.159,.198),reward);
          if(strand.w>1.5)cloth=vec3(.125,.088,.074);
          if(strand.w>2.5)cloth=mix(vec3(.72,.82,.87),vec3(.54,.68,.74),y);
          float border=smoothstep(.36,.45,abs(x))*(1.-smoothstep(.46,.5,abs(x)));
          float stitches=26.*y;
          float visibility=1.-smoothstep(.18,.49,fwidth(stitches));
          float twill=.5+.5*cos(6.283185*stitches+12.*x);
          float piping=1.-smoothstep(.011,.03,abs(abs(x)-.335));
          border=max(border*(1.-.22*visibility*twill),.6*piping*visibility);
          float trim=strand.w>2.5?.9:strand.w>1.5?.1:mix(.84,.68,reward);
          cloth=mix(cloth,mix(vec3(.86,.71,.44),vec3(.62,.88,.86),silverTrim),border*trim);
          float shine=pow(abs(dot(normal,normalize(view+light))),9.);
          float crease=cos(8.*x-3.*y+strand.z);
          gl_FragColor=vec4(cloth*(.64+.49*diff+normal.y*.18+.031*thread+.087*crease)+edge*.17+reward*.14*shine,1.);
          gl_FragColor.rgb+=.43*rimLight(normal,view,edge);
        }
        gl_FragColor.rgb*=vec3(1.)-weather.z*vec3(.44,.33,.16)-weather.w*vec3(.11,.075,.055);
      }`,
  })
  const mesh = new T.Mesh(geometry, material)
  mesh.name = 'hair-and-ribbons'
  mesh.frustumCulled = false
  return mesh
}

export function drape(
  body: T.Group, head: T.Group, waist: T.Group, chest: T.Group, wrist: T.Bone, wardrobe: Wardrobe, weather: T.Vector4
) {
  const clock = { value: 0 },
    guides: StrandGuide[] = []
  function addGuide(
    joint: T.Group, anchor: T.Vector3, type: number, length: number, side: number, phase: number,
    drag: number, stiffness: number
  ) {
    guides.push({ ...makeGuide(length, side, phase, drag, stiffness, type), joint, anchor, type })
  }
  for (let i = -5; i <= 5; i++) {
    const f = i * 0.2
    addGuide(
      head,
      new T.Vector3(f * 0.058, 1.767 - 0.05 * f * f, 0.117 - 0.024 * f * f),
      hair,
      .826 - .113 * f * f + .045 * sin(i * 8.1),
      .154 * f,
      i * 0.265,
      2.94 + .85 * sin(i * 2.47),
      25 + 5 * sin(i * 1.3)
    )
  }
  const skirts: Guide[] = []
  for (const s of [-1, 1]) {
    addGuide(head, new T.Vector3(0.023 * s, 1.824, 0.059), tie, .773 + s * .076, .228 * s, s * 1.5, 2.71, 22)
    addGuide(waist, new T.Vector3(0.17 * s, 1.072, 0.091), sash, .954 + s * .065, .36 * s, s * 1.24, 2.24, 18)
    addGuide(chest, new T.Vector3(0.136 * s, 1.478, 0.133), scarf, 1.25 + s * .125, .46 * s, s * 1.79, 3.34, 21)
    skirts.push(makeGuide(0.83, 0.062 * s, s * 0.93, 1.91, 20))
  }
  const mesh = strandMesh(guides, clock, wardrobe, weather)
  body.add(mesh)
  const inv = new T.Matrix4()
  const bounds: Draping = {
    back: new T.Vector3(), lower: new T.Vector3(), wrist: new T.Vector3(), palm: 0, tied: false, slip: 0,
  }
  const hem = skirts.flatMap((g) => g.points.map(() => new T.Vector3()))
  const breeze = { value: new T.Vector3() }
  function update(dt: number, wind: number, bank: number, lift: number, brake: number, reset: boolean, slip: number) {
    const tied = wardrobe.reward.value > 0
    // A change of outfit moves the roots to a different binding.
    if (bounds.tied !== tied) reset = true
    bounds.tied = tied
    bounds.slip = slip
    if (reset) clock.value = 0
    clock.value += dt * gustRate(wind)
    head.updateWorldMatrix(true, false)
    chest.updateWorldMatrix(true, false)
    waist.updateWorldMatrix(true, false)
    inv.copy(body.matrixWorld).invert()
    bounds.back.set(0, 1.407, .236).applyMatrix4(chest.matrixWorld).applyMatrix4(inv)
    bounds.lower.set(0, 1.097, .23).applyMatrix4(waist.matrixWorld).applyMatrix4(inv)
    wrist.getWorldPosition(bounds.wrist).applyMatrix4(inv)
    const reach = bounds.wrist.z - bounds.lower.z
    bounds.palm = Math.max(0, reach + .175) * (1 - smoothstep(Math.abs(reach), .055, .18))
      * (1 - smoothstep(wind, .04, .38))
    for (const g of guides) {
      if (g.type === scarf && !wardrobe.scarf.value) continue
      const anchor = g.points[0].copy(g.anchor)
      if (g.type === hair && tied) anchor.set(g.anchor.x * .37, 1.85, .082)
      anchor.applyMatrix4(g.joint.matrixWorld).applyMatrix4(inv)
      g.advance(dt, wind, bank, lift, brake, clock.value, reset, bounds)
    }
    for (let side = 0; side < 2; side++) {
      const g = skirts[side]
      g.advance(dt, wind, bank, lift, brake, clock.value, reset, bounds)
      for (let i = 0; i <= segments; i++) {
        const delta = hem[i + side * pathLength]
        delta.copy(g.points[i])
        delta.y += (.83 * i) / segments
      }
    }
    // Sleeve folds and the shorter face-framing locks use the middle of the
    // two hem guides. They react sooner than the tails but keep their inertia.
    const middle = segments / 2
    breeze.value.addVectors(hem[middle], hem[middle + pathLength]).multiplyScalar(1 / .83)
  }
  return { update, hem, clock, breeze }
}
