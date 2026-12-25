import type { Rig } from './rig.ts'
import type { Panel, Finish, Sample, Weights } from './disciple.ts'
import * as T from 'three'
import { type Wardrobe, outfits } from './wardrobe.ts'

const { sin, cos, PI, exp, abs } = Math
const { lerp, smoothstep } = T.MathUtils
const tau = PI * 2
const dye = outfits.gift.colors
const cloth = 0, woven = -1, leather = 3

export function giftCoat(panel: Panel, finish: Finish) {
  // The dark inner robe crosses under two straight, open front facings.
  panel(52, 30, dye.tunic, cloth, (u, v) => {
    const a = tau * (u - 0.5)
    const ripple = sin(25 * v - 4 * sin(a)) * exp(-18 * (v - 0.24) ** 2)
    const r = (1 - 0.53 * smoothstep(v, 0.73, 1)) * (1 + 0.046 * ripple + 0.02 * cos(11 * a + v))
    return [
      (0.158 + 0.055 * smoothstep(v, 0, 0.68)) * sin(a) * r,
      1.05 + 0.462 * v,
      -(0.129 + 0.018 * sin(PI * v)) * cos(a) * r + 0.038 * smoothstep(v, 0.73, 0.96),
      0.71 + 0.27 * sin(PI * v) + 0.096 * ripple,
    ]
  })
  panel(12, 24, dye.ink, cloth, (u, v) => {
    const x = 0.108 - 0.199 * v + (u - 0.5) * 0.057
    const ridge = 0.003 * cos(26 * u + sin(PI * v))
    return [x, 1.097 + v * 0.358, -0.124 - 0.046 * sin(PI * v) + ridge, 1.06 + 38 * ridge]
  })
  function outer(a: number, v: number): ReturnType<Sample> {
    const dart = sin(28 * v + 4 * sin(2 * a)) * exp(-34 * (v - .24) ** 2)
    const cinch = 1 - smoothstep(v, .18, .39)
    const x = (0.209 - .044 * cinch + 0.023 * sin(PI * 0.68 * v) + .006 * dart) * sin(a)
    const y = 1.038 + 0.462 * v
    const depth = 0.21 - .055 * cinch - 0.034 * smoothstep(v, 0.23, 0.57) - 0.069 * smoothstep(v, 0.68, 1)
    const fold = (cos(11 * a + 1.7 * v) + 0.62 * cos(19 * a - 3.1 * v)) * smoothstep(v, 0, 0.32)
    const crease = sin(22 * v - 3 * sin(a * 2)) * exp(-21 * (v - 0.55) ** 2)
    const waist: Weights | undefined = y < 1.246 ? ['Hips', 'UpperSpine', smoothstep(y, 1.137, 1.246)] : undefined
    return [x * (1 + 0.028 * fold), y, -depth * cos(a) * (1 + 0.038 * fold + 0.034 * crease + .021 * dart),
      0.94 + 0.093 * fold + 0.063 * crease + .046 * dart, waist]
  }
  function opening(v: number) {
    return 0.67 + 0.039 * sin(3.2 * v) - 0.143 * smoothstep(v, 0.69, 1)
  }
  panel(68, 24, dye.coat, cloth, (u, v) => outer(lerp(opening(v), tau - opening(v), u), v))
  for (const s of [-1, 1]) {
    panel(14, 32, dye.lapel, woven, (u, v) => {
      const [x, y, z, , bones] = outer(s * (opening(v) + 0.109 * u), v)
      const welts = exp(-310 * (abs(u - .5) - .43) ** 2)
      const height = .002 + .0035 * sin(PI * u) + .0028 * welts
      return [x + s * .65 * height, y, z - height, 0.84 + 0.16 * sin(PI * u) + .11 * welts, bones]
    })
    const arm = s < 0 ? 'LeftArm' : 'RightArm'
    panel(14, 24, dye.sleeve, cloth, (u, v) => {
      const arc = (v - 0.5) * 4.2
      const x = (0.101 + 0.128 * u) * s - 0.006
      const y = 1.408 + 0.099 * cos(arc) - 0.031 * u ** 3
      const z = 0.028 * u + (0.113 - 0.036 * u) * sin(arc)
      return [x, y, z, 0.83 + 0.13 * u, ['Chest', arm, smoothstep(u, 0.36, 0.89)]]
    })
  }
  finish('tunic', 'gift')

  // A rolled scarf rests against the nape and opens over the V-neck.
  // The change in fold direction at the throat gives the two hanging layers.
  const scarf: Sample = (u, row) => {
    const v = Math.max(0, (38 * row - 4) / 34)
    const inner = Math.max(0, 1 - 9.5 * row)
    const a = (u - 0.5) * tau
    const front = Math.max(0, cos(a)), back = Math.max(0, -cos(a))
    const pleat = sin(12.4 * v + 1.2 * sin(2 * a + v) + 0.7 * sin(3 * a - v) - 0.68)
    const drape = exp(-120 * (v - .64 - .18 * sin(a)) ** 2)
    const ridge = 0.012 * pleat + 0.003 * sin(21 * v - 3 * a) + .012 * drape
    const sag = front ** 2.2 * (0.153 + 0.019 * v) + back ** 2 * (0.017 + 0.119 * v)
    const shoulder = (1 - abs(cos(a))) ** 2
    const height = 1.571 - 0.092 * v - sag + 0.016 * sin(2 * a - 2 * v) + 0.56 * ridge + 0.039 * sin(PI * v) * shoulder
    const width = 0.109 + 0.151 * sin(v * 1.81) + ridge
    const depth = 0.11 + 0.065 * sin(v * 1.9) + front * (0.078 - 0.041 * v) + ridge + 0.017 * sin(PI * v) + .035 * back * v
    const lip = 1 - 0.32 * inner
    const x = sin(a) * width * lip
    const shadow = 0.33 * exp(-(((abs(x) - 0.103) / 0.035) ** 2)) * front
    const tone = 1.03 + 0.137 * pleat - 0.14 * v ** 9 - 0.29 * inner - shadow + .052 * drape
    const arm = x < 0 ? 'LeftArm' : 'RightArm'
    return [x, height - 0.058 * inner ** 2, -depth * cos(a) * lip, tone,
      ['Chest', arm, 0.36 * smoothstep(abs(x), 0.145, 0.246)]]
  }
  panel(92, 38, dye.mantle, cloth, scarf)
  // A turned-under binding gives the free edge thickness when viewed from below.
  panel(92, 6, 0x95b9c8, cloth, (u, v) => {
    const [x, y, z, shade, bones] = scarf(u, 1)
    const a = (u - .5) * tau
    const turn = PI * v
    const r = -.01 * (1 - cos(turn))
    return [x + r * sin(a), y - .008 * sin(turn), z - r * cos(a), shade * (1.03 - .43 * v), bones]
  })
  // Keep this cut replaceable by a fitted mantle supplied by the wardrobe.
  finish('mantle', 'shared')

  // The twisted black wrap sits under a second slanted leather belt.
  panel(64, 24, dye.belt, cloth, (u, v) => {
    const a = (u - 0.5) * tau
    const pleat = cos(6 * PI * v + 0.7 * sin(3 * a))
    const r = 0.004 * pleat
    return [(0.193 + r) * sin(a), 1.049 + 0.09 * v + 0.009 * sin(2 * a),
      -(0.183 + r) * cos(a), 0.95 + 0.21 * pleat, ['Hips']]
  })
  panel(56, 9, dye.lapel, cloth, (u, v) => {
    const a = (u - 0.5) * tau
    return [0.192 * sin(a), 0.998 + 0.07 * v + 0.011 * sin(2 * a), -0.181 * cos(a),
      0.61 + 0.22 * sin(PI * v), ['Hips']]
  })
  panel(64, 8, 0x322525, leather, (u, v) => {
    const a = (u - 0.5) * tau
    const offset = 0.021 * sin(a + 0.17)
    const r = 0.004 * sin(PI * v)
    return [(0.196 + r) * sin(a), 0.999 + 0.038 * v + offset, -(0.186 + r) * cos(a), 1, ['Hips']]
  })
  finish('belt', 'gift')
}

// Retain the hand's skinned silhouette and original elbow/wrist weights.
// Only copy the palm and first knuckles. A continuous cut leaves bare fingertips.
export function fingerlessGloves(rig: Rig, wardrobe: Wardrobe) {
  const positions = [], normals = [], indices = [], weights = [], lengths = [], triangles = []
  const p = new T.Vector3(), n = new T.Vector3()
  for (const mesh of rig.skins) {
    const { geometry, skeleton } = mesh
    const { normal, skinIndex, skinWeight } = geometry.attributes
    if (!normal) continue
    const normalMatrix = new T.Matrix3().getNormalMatrix(mesh.matrixWorld)
    for (const side of ['Left', 'Right'] as const) {
      const wrist = rig.joints[`${side}Hand` as const], arm = rig.joints[`${side}ForeArm` as const]
      const handIndex = skeleton.bones.indexOf(wrist.bone)
      const vertices = new Map<number, number>()
      for (let i = 0; i < skinIndex.count; i++) {
        let hand = 0
        for (let j = 0; j < 4; j++) {
          if (skinIndex.getComponent(i, j) === handIndex) hand += skinWeight.getComponent(i, j)
        }
        if (!hand) continue
        mesh.getVertexPosition(i, p).applyMatrix4(mesh.matrixWorld)
        const distance = wrist.origin.y - p.y + 0.12 * (wrist.origin.z - p.z)
        if (distance > 0.169) continue
        n.fromBufferAttribute(normal, i).applyNormalMatrix(normalMatrix)
        p.addScaledVector(n, 0.0019)
        vertices.set(i, lengths.length)
        positions.push(p.x, p.y, p.z)
        normals.push(n.x, n.y, n.z)
        lengths.push(distance)
        indices.push(wrist.index, arm.index, 0, 0)
        weights.push(hand, 1 - hand, 0, 0)
      }
      const count = geometry.index?.count ?? skinIndex.count
      for (let i = 0; i < count; i += 3) {
        const a = vertices.get(geometry.index?.getX(i) ?? i)
        if (a === undefined) continue
        const b = vertices.get(geometry.index?.getX(i + 1) ?? i + 1)
        const c = vertices.get(geometry.index?.getX(i + 2) ?? i + 2)
        if (b !== undefined && c !== undefined) triangles.push(a, b, c)
      }
    }
  }
  if (!triangles.length) return
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geo.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
  geo.setAttribute('skinIndex', new T.Uint16BufferAttribute(indices, 4))
  geo.setAttribute('skinWeight', new T.Float32BufferAttribute(weights, 4))
  geo.setAttribute('lengthFromWrist', new T.Float32BufferAttribute(lengths, 1))
  geo.setIndex(triangles)
  const gloves = rig.skinPart(geo, new T.ShaderMaterial({
    vertexShader: `
      #include <skinning_pars_vertex>
      attribute float lengthFromWrist;
      varying float d;
      varying vec3 N;
      void main(){
        #include <skinbase_vertex>
        vec3 objectNormal=normal;
        #include <skinnormal_vertex>
        vec3 transformed=position;
        #include <skinning_vertex>
        d=lengthFromWrist;
        N=normalMatrix*objectNormal;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(transformed,1.);
      }`,
    fragmentShader: `
      varying float d;
      varying vec3 N;
      void main(){
        if(d>.132)discard;
        vec3 n=normalize(N);
        float light=.69+.44*max(0.,dot(n,normalize(vec3(-.57,.79,.65))));
        float edge=smoothstep(.127,.13,d);
        gl_FragColor=vec4(vec3(.108,.093,.11)*light+.041*edge+.081*pow(max(0.,n.z),15.),1.);
      }`,
  }))
  gloves.name = 'fingerless-gloves'
  wardrobe.add('outerSleeves', gloves, 'shared')
}

// Each panel starts at the belt. The three UV islands begin at U=0,2,4
// (underskirt, lining, outer silk). V runs from the waist to the free edge.
export function silkSkirt(
  geometry: T.BufferGeometry, hem: T.Vector3[], clock: T.IUniform<number>, wind: T.IUniform<number>,
  environment?: T.Texture
) {
  const material = new T.MeshPhysicalMaterial({
    vertexColors: true, side: T.DoubleSide, roughness: .71, sheen: .41,
    sheenColor: 0x94b8bd, sheenRoughness: .59, envMap: environment ?? null, envMapIntensity: .39,
  })
  const count = hem.length / 2
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { hemCurve: { value: hem }, clock, wind })
    shader.vertexShader = `
      varying vec3 cut;
      uniform vec3 hemCurve[${hem.length}];
      uniform float clock,wind;
    ` + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      float layer = floor(uv.x*.5);
      float u = uv.x - 2.*layer;
      float t = uv.y;
      cut = vec3(u,t,layer);
      float side = smoothstep(-.17,.17,position.x);
      const int count = ${count};
      float f = clamp(t,0.,1.)*float(count-1);
      int i = min(count-2,int(f));
      vec3 left = mix(hemCurve[i],hemCurve[i+1],f-float(i));
      vec3 right = mix(hemCurve[i+count],hemCurve[i+count+1],f-float(i));
      float back = smoothstep(-.15,.31,position.z);
      float fly = (.06+.46*layer)*mix(.035,1.,back);
      vec3 bend = mix(left,right,side);
      float pressure = smoothstep(.03,.68,bend.z);
      float wave = clock*.93 - 5.4*t + layer*1.34 + .73*side;
      float loose = t*t*fly;
      // A broad rolling fold and a finer curl pass from the seam to the
      // trailing edge. Let the guide, not instantaneous speed, drive the lift.
      float roll = sin(wave+u*4.7)+.42*sin(1.53*wave-u*8.);
      float curl = sin(wave*1.24+u*13.)*smoothstep(.58,1.,t);
      transformed += bend*fly;
      transformed.x += loose*(.27*pressure*position.x+(.022+.046*pressure)*roll);
      transformed.z += loose*(.029*cos(wave+u*6.)+.088*pressure+.025*curl);
      transformed.y += loose*((.012+.059*pressure)*roll+.021*curl);
      // Leave space for the leading (left) knee without ballooning the far side.
      float knee = smoothstep(.12,.6,t)*(1.-back)*(1.-.64*side);
      transformed.z -= knee*(.023+.064*wind);
      transformed.x *= 1.+knee*(.11+.21*wind);
      transformed.xz *= 1.+layer*.05*smoothstep(.23,.77,t);
      transformed.y += (.057+.144*wind*wind)*t*t*(1.-.42*back);
      transformed.y += .055*smoothstep(.67,1.,t)*(1.-smoothstep(.14,.37,position.y));
      transformed.z += smoothstep(.45,1.,t)*wind*(.07+.017*layer)*(1.-back);
      // The forward boot stays planted as the breeze lifts the lining.
      float shin = smoothstep(.035,.19,-position.z)*smoothstep(-.055,.104,-position.x);
      transformed.z -= shin*smoothstep(.54,.87,t)*(.049+.073*wind);
    `)
    shader.fragmentShader = 'varying vec3 cut;\n' + shader.fragmentShader
      .replace('#include <color_fragment>', `
        #include <color_fragment>
        float u = cut.x, t = cut.y;
        float edgeDist = min(1.-t, min(u,1.-u)*.95);
        float aa = max(.001,fwidth(edgeDist));
        float stripe = 1.-smoothstep(.002,.002+aa,abs(edgeDist-.011));
        float piping = 1.-smoothstep(.001,.001+aa,abs(edgeDist-.056));
        float band = 1.-smoothstep(.026,.028+aa,abs(edgeDist-.027));
        float run = 24.*(t+u);
        float fade = 1.-smoothstep(.24,.68,fwidth(run));
        vec2 diamond = abs(fract(vec2(run,edgeDist*29.))-.5);
        float braid = 1.-smoothstep(.045,.10,abs(diamond.x+diamond.y-.37));
        float seam = max(stripe,piping)+band*(.14+.54*fade*braid);
        // Staggered silver scrolls along the outer hem, fading below pixel size.
        float phase = 62.832*u;
        vec2 petal = vec2(.64*sin(.5*phase), (t-.909)*15.+.17*cos(phase));
        float leaf = abs(length(petal)-.39);
        float vine = abs(petal.y-.22*sin(phase));
        seam += fade * (1.-smoothstep(.025,.097,min(leaf,vine))) * .76 * step(1.5,cut.z);
        vec3 silk = mix(vec3(.14,.29,.32),vec3(.29,.48,.5),stripe);
        diffuseColor.rgb *= 1.-.37*band;
        diffuseColor.rgb = mix(diffuseColor.rgb,silk,min(1.,seam)*(.1+.36*cut.z));
        float damask = sin(167.*u+2.2*sin(69.*t+sin(61.*u)))*cos(119.*t);
        diffuseColor.rgb *= 1.+.07*damask*fade;
      `)
      .replace('#include <normal_fragment_begin>', `
        #include <normal_fragment_begin>
        vec3 bent = normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition)));
        // Keep the shading normal on the visible side when a train folds over.
        float tilt = max(0.,-dot(normal,bent));
        normal = normalize(mix(normal,bent,clamp(.48*t+.76*tilt,0.,1.)));
      `)
  }
  const skirt = new T.Mesh(geometry, material)
  skirt.name = 'qingyi-silk'
  skirt.frustumCulled = false
  return skirt
}
