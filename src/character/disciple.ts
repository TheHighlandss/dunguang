import type { Rig, JointName } from './rig.ts'
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { type Wardrobe, type OutfitId, type Piece, outfits } from './wardrobe.ts'
import { giftCoat } from './gift.ts'
import { sun, rimLight } from '../world/environment/sun.ts'

const { sin, cos, PI, exp, abs } = Math
const { lerp, smoothstep } = T.MathUtils
const tau = 2 * PI
const dye = outfits.disciple.colors
const plain = 0, shoulder = 1, quilt = 2, wrap = 3, hair = 4, skin = 5

// All panels use the same skin and lighting. UVs run along the cut of
// each panel, so the stitching bends with the seam even at the elbow.
function clothMaterial(weather: T.Vector4, breeze: T.IUniform<T.Vector3>, clock: T.IUniform<number>, reward: T.IUniform<number>) {
  return new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: { weather: { value: weather }, sunDirection: { value: sun }, breeze, clock, reward },
    vertexShader: `
      #include <skinning_pars_vertex>
      attribute vec4 thread;
      uniform float clock,reward;
      uniform vec3 breeze;
      varying vec4 fabric;
      varying vec3 n,eye;
      varying vec2 tc;
      void main(){
        #include <skinbase_vertex>
        vec3 objectNormal=normal;
        #include <skinnormal_vertex>
        vec3 transformed=position;
        if(thread.w>3.5 && thread.w<4.5){
          float tip=smoothstep(.52,1.,uv.y);
          transformed.y+=reward*.12*tip;
          transformed.z-=reward*(.026*sin(uv.y*3.14)+.012*tip);
        }
        #include <skinning_vertex>
        if(thread.w>3.5 && thread.w<4.5){
          float tip=smoothstep(.4,1.,uv.y);
          float ripple=sin(clock*1.06-uv.y*6.+sign(position.x));
          transformed.x+=tip*(sign(position.x)*breeze.z*.102+.072*breeze.x+(.006+.019*breeze.z)*ripple);
          transformed.y+=tip*(.106*breeze.y+.024*breeze.z*ripple);
          transformed.z+=tip*breeze.z*.041;
        }
        vec4 view=modelViewMatrix*vec4(transformed,1.);
        eye=-view.xyz;
        n=normalMatrix*objectNormal;
        fabric=thread;
        tc=uv;
        gl_Position=projectionMatrix*view;
      }`,
    fragmentShader: `
      ${rimLight}
      varying vec4 fabric;
      varying vec3 n,eye;
      varying vec2 tc;
      float seam(float x,float r){
        float w=max(.0002,.65*fwidth(x));
        return 1.-smoothstep(r-w,r+w,abs(x));
      }
      void main(){
        vec3 N=normalize(n),V=normalize(eye);
        if(dot(N,V)<0.) N=-N;
        vec3 L=mat3(viewMatrix)*normalize(vec3(.48,.72,-.81));
        float sun=max(0.,dot(N,L));
        float edge=pow(1.-clamp(dot(N,V),0.,1.),3.);
        float spec=max(0.,dot(N,normalize(V+L)));
        float light=.53+.415*sun+.19*N.y+.12*N.z;
        float bounce=max(0.,dot(N,normalize(vec3(-.83,.42,.12))));
        float u=tc.x,v=tc.y;
        vec3 cloth=fabric.rgb;
        vec3 gilt=vec3(.91,.78,.49);
        vec3 ink=vec3(.28,.19,.12);
        float glint=.045;
        if(fabric.w<-.5){
          float repeatV=v*28.;
          float fade=1.-smoothstep(.17,.47,fwidth(repeatV));
          vec2 d=abs(fract(vec2(u+repeatV,u-repeatV))-.5);
          float knot=seam(min(d.x,d.y),.052);
          float rails=seam(abs(u-.5)-.43,.031);
          float diamond=cos(6.283185*repeatV)*cos(6.283185*u);
          cloth*=.76+.25*fade*knot+.32*rails+.14*fade*diamond;
          glint=.054+.054*rails;
        }else if(fabric.w>4.5){
          light=.64+.27*sun+.09*bounce;
          glint=.012;
        }else if(fabric.w>3.5){
          float sweep=sin(7.*v+6.283*u);
          float strand=157.08*u+3.4*sweep;
          float fine=1.-smoothstep(1.,3.6,fwidth(strand));
          float bundle=cos(37.7*u+1.3*sweep);
          float sheen=pow(max(0.,dot(N,normalize(V+vec3(-.45,.2,.1)))),14.);
          cloth*=1.+.18*sin(strand)*fine+.16*bundle;
          cloth+=vec3(.088,.068,.053)*sheen*(.71+.29*bundle);
          glint=.051;
          edge*=.42;
        }else if(fabric.w>2.5){
          cloth*=.82+.2*sin(v*3.14);
          cloth*=1.-.33*seam(v-.044,.035);
          cloth+=.054*seam(v-.89,.018);
          float stitches=u*42.;
          float detail=1.-smoothstep(.17,.48,fwidth(stitches));
          cloth+=vec3(.1,.079,.055)*seam(v-.18,.04)*smoothstep(-.15,.4,cos(6.283185*stitches))*detail;
          glint=.095+.044*seam(v-.81,.097);
        }else if(fabric.w>1.5){
          vec2 d=abs(fract(vec2(u+v*6.,u-v*6.))-.5);
          float stitch=seam(min(d.x,d.y),.021);
          cloth*=1.-.28*stitch;
          cloth=mix(cloth,ink,.77*seam(abs(u-.5)-.448,.041));
          cloth=mix(cloth,gilt,.75*seam(abs(u-.5)-.374,.012));
        }else if(fabric.w>.5){
          // A cloud scroll runs down the shoulder, inside the folded braid.
          float repeatV=v*6.4;
          float fade=1.-smoothstep(.055,.29,fwidth(repeatV));
          vec2 p=vec2((u-.47)*1.74,fract(repeatV)-.5);
          float r=length(p);
          float scroll=dot(p,vec2(cos(16.*r),-sin(16.*r)))/max(r,.001);
          float filigree=smoothstep(.84,.97,scroll)*(1.-smoothstep(.36,.45,r));
          cloth=mix(cloth,ink,fade*.84*filigree);
          cloth=mix(cloth,gilt,.65*fade*seam(scroll-.78,.095)*(1.-smoothstep(.32,.46,r)));
          cloth=mix(cloth,ink,.37*smoothstep(.79,.81,u));
          cloth=mix(cloth,ink,.77*(seam(u-.75,.032)+seam(u-.975,.024)));
          cloth=mix(cloth,gilt,.8*(seam(u-.68,.014)+seam(u-.19,.014)));
          cloth*=1.-.17*seam(u-.71,.012)-.22*seam(u-.15,.018);
        }
        vec2 texel=tc*vec2(1250.,738.);
        float weave=sin(texel.x)*cos(texel.y)*(1.-smoothstep(1.,4.,max(fwidth(texel.x),fwidth(texel.y))));
        float grain=sin(55.*v+9.*sin(23.*u))*cos(91.*u+3.*sin(33.*v));
        float detail=1.-smoothstep(.23,1.45,fwidth(91.*u)+fwidth(55.*v));
        float yarn=fabric.w<3.5?.027*weave+.024*detail*grain:0.;
        vec3 tangent=dFdx(eye)*dFdy(tc.y)-dFdy(eye)*dFdx(tc.y);
        if(fabric.w<2.5){
          // Broad satin sheen stays visible after the yarn detail fades.
          vec3 halfDir=normalize(V+L);
          float warp=dot(tangent,halfDir)*inversesqrt(max(1.e-20,dot(tangent,tangent)));
          float sheen=pow(max(0.,1.-warp*warp),8.)*spec*spec;
          cloth+=vec3(.063,.056,.048)*sheen;
        }
        vec3 col=cloth*(light+yarn)+glint*pow(spec,19.)+edge*vec3(.15,.135,.11);
        col+=vec3(.17,.125,.08)*bounce*bounce+.51*rimLight(N,V,edge);
        col*=vec3(1.)-weather.z*vec3(.44,.33,.16)-weather.w*vec3(.11,.075,.055);
        gl_FragColor=vec4(col,1.);
      }`,
  })
}

export type Weights = [JointName, JointName?, number?]
type Torso = (v: number, y: number) => Weights
export type Sample = (u: number, v: number) => [number, number, number, number, Weights?]
export type Panel = (cols: number, rows: number, color: number, pattern: number, sample: Sample) => void
export type Finish = (slot: Piece, outfit?: OutfitId | 'shared') => void

export function tailorCoats(
  rig: Rig, wardrobe: Wardrobe, weather: T.Vector4, torso: Torso, breeze: T.IUniform<T.Vector3>,
  clock: T.IUniform<number>
) {
  const material = clothMaterial(weather, breeze, clock, wardrobe.reward)
  const pieces: T.BufferGeometry[] = []
  function panel(cols: number, rows: number, color: number, pattern: number, sample: Sample) {
    const geo = new T.PlaneGeometry(1, 1, cols, rows)
    const { position, uv } = geo.attributes
    const tint = new T.Color(color).convertLinearToSRGB()
    const thread = new T.BufferAttribute(new Float32Array(position.count * 4), 4)
    const index = new T.BufferAttribute(new Uint16Array(position.count * 4), 4)
    const weight = new T.BufferAttribute(new Float32Array(position.count * 4), 4)
    for (let i = 0; i < position.count; i++) {
      const [x, y, z, shade, bones] = sample(uv.getX(i), uv.getY(i))
      const [a, b = a, t = 0] = bones ?? torso(0, y)
      position.setXYZ(i, x, y, z)
      thread.setXYZW(i, tint.r * shade, tint.g * shade, tint.b * shade, pattern)
      index.setXY(i, rig.joints[a].index, rig.joints[b].index)
      weight.setXY(i, 1 - t, t)
    }
    geo.setAttribute('thread', thread)
    geo.setAttribute('skinIndex', index)
    geo.setAttribute('skinWeight', weight)
    geo.computeVertexNormals()
    pieces.push(geo)
  }

  function finish(slot: Piece, outfit: OutfitId | 'shared' = 'disciple') {
    const mesh = rig.skinPart(mergeGeometries(pieces), material)
    wardrobe.add(slot, mesh, outfit)
    pieces.length = 0
  }

  // The waist is tucked into the existing belt. Bias folds towards the
  // opposite hip so the front reads as a wrapped tunic rather than a cone.
  panel(56, 28, dye.tunic, plain, (u, v) => {
    const a = tau * (u - 0.5), y = 1.054 + v * 0.466
    const pinch = 1 - smoothstep(v, 0.7, 1) * 0.59
    const fold = sin(27 * v + 3.6 * sin(a)) * exp(-16 * (v - 0.23) ** 2)
    const r = pinch * (1 + 0.022 * cos(9 * a + 3 * v) + 0.05 * fold)
    const x = (0.164 + 0.04 * smoothstep(v, 0.12, 0.77)) * r * sin(a)
    const z = -(0.124 + 0.022 * sin(PI * v)) * r * cos(a) + 0.047 * smoothstep(v, 0.76, 0.95)
    const shade = 0.67 + 0.31 * sin(PI * v) + 0.082 * fold - 0.18 * smoothstep(v, 0.42, 0.62)
    return [x, y, z, shade]
  })
  for (const front of [-1, 1]) {
    panel(10, 30, 0xb79a65, quilt, (u, v) => {
      const arc = PI * 0.5 * Math.max(0, (v - 0.64) / 0.36)
      const pad = 0.008 * sin(PI * u)
      const y = 1.094 + 0.466 * Math.min(v, 0.64) + (0.147 + pad - 0.014 * u) * sin(arc)
      const x = 0.066 - 0.24 * (Math.min(v, 0.64) / 0.64) - 0.067 * (u - 0.5)
      const edge = 0.171 + pad - 0.009 * u * v - 0.033 * (1 - v) ** 6
      const z = front * edge * cos(arc) + 0.014 * sin(arc)
      return [x, y, z, 0.91 + 0.075 * sin(PI * u) - 0.16 * (1 - v) ** 4]
    })
  }
  finish('tunic')

  // Each white inner lapel crosses the sternum beneath its ochre facing.
  function collar(colors: typeof dye, outfit: OutfitId) {
    panel(28, 6, colors.collar, plain, (u, v) => {
      const a = u * PI
      return [(0.072 + v * 0.042) * cos(a), 1.563 - 0.064 * v,
        0.005 + (0.076 + v * 0.03) * sin(a), 0.79 - 0.24 * v]
    })
    for (const s of [-1, 1]) {
      for (const lining of [true, false]) {
        panel(8, 21, lining ? colors.collar : colors === dye ? 0xac8447 : colors.ink, plain, (u, t) => {
        const v = s === 1 ? t : t * 0.73
          const w = u * 0.034 + (lining ? 0 : 0.03)
          const x = s * (0.072 - 0.157 * v ** 1.42 + w * (1 - v * 0.44))
          const y = 1.563 - 0.172 * v - 0.77 * w
          const z = 0.005 - 0.181 * sin(1.91 * v) - 0.012 * s * v - 0.003 * sin(PI * u) + 0.03 * t ** 6
          return [x, y, z, 0.79 + 0.115 * sin(PI * u) - 0.10 * smoothstep(u, 0.9, 1)]
        })
      }
    }
    finish('collar', outfit)
  }
  collar(dye, 'disciple')
  collar(outfits.gift.colors, 'gift')

  // Asymmetric rolled scarf, deeper over the chest than at the nape.
  panel(88, 36, dye.mantle, plain, (u, row) => {
    // Fold the first four rows inward to close the rim in the diving pose.
    const v = Math.max(0, (36 * row - 4) / 32)
    const inside = Math.max(0, 1 - 9 * row)
    const a = tau * (u - 0.5), f = Math.max(0, cos(a)), b = Math.max(0, -cos(a))
    const sag = (0.176 + 0.038 * v) * f ** 2.35 + (0.034 + 0.072 * v) * b ** 2
    const fold = sin(12 * v + 2.6 * sin(a + 1.8 * v) + 0.9 * cos(5 * a)) + 0.17 * sin(24 * v + 4 * sin(3 * a))
    const w = 0.118 + 0.069 * sin(v * 1.96) + 0.009 * fold
    const y = 1.556 - 0.106 * v - sag + 0.031 * sin(2 * a + 2 * v) + 0.005 * fold
    const depth = 0.111 + 0.07 * sin(2.1 * v) + 0.012 * fold + f * (0.076 - 0.049 * v)
    const shadow = 0.32 * exp(-(((abs(w * sin(a)) - 0.108) / 0.04) ** 2))
    const lip = 1 - inside * 0.33
    const shade = 0.94 + 0.13 * fold - 0.18 * v ** 6 - shadow * f - 0.32 * inside
    return [w * sin(a) * lip, y - 0.048 * inside ** 2, -depth * cos(a) * lip, shade]
  })
  for (const s of [-1, 1]) {
    const arm = s < 0 ? 'LeftArm' : 'RightArm'
    const mantle: Sample = (u, v) => {
      const arc = (v - 0.5) * 4.52
      const rim = 0.008 * sin(PI * smoothstep(u, 0.72, 1)) - 0.009 * u ** 10
        + 0.004 * cos(u * 29) * (1 - u) ** 2 + .004 * exp(-2200 * (u - .68) ** 2)
      const x = s * (0.114 + 0.221 * u - (0.052 + 0.05 * u ** 3) * (1 - cos(arc))) - 0.006
      const y = 1.406 + cos(arc) * (0.124 + rim) - 0.126 * u ** 3
      const z = 0.035 * u + sin(arc) * (0.155 - 0.026 * u + rim)
      const weight = smoothstep(u, 0.28, 0.95)
      return [x, y, z, 0.82 + 0.17 * cos(arc) + rim * 8 - 0.34 * (1 - u) ** 3, ['Chest', arm, weight]]
    }
    panel(34, 40, 0xb29358, shoulder, mantle)
    // Two interlaced strips ride over the rolled shoulder edge. Sample
    // the underlying cloth so the braid follows exactly the same arm bend.
    for (const twist of [1, -1]) {
      panel(3, 84, 0xd4b473, plain, (u, v) => {
        const phase = 22 * PI * v
        const across = .879 + .043 * twist * sin(phase) + .084 * (u - .5)
        const [x, y, z, shade, bones] = mantle(across, v)
        const over = twist * cos(phase)
        const lift = .0038 + .0027 * over + .0025 * sin(PI * u)
        const arc = (v - .5) * 4.52
        return [x + s * lift, y + lift * cos(arc), z + lift * sin(arc), shade * (.9 + .18 * over), bones]
      })
    }
  }
  finish('mantle')
  giftCoat(panel, finish)

  function armPanels(side: 'Left' | 'Right', gift: boolean) {
    const arm = `${side}Arm` as const, forearm = `${side}ForeArm` as const
    const a = rig.joints[arm].origin, b = rig.joints[forearm].origin, c = rig.joints[`${side}Hand` as const].origin
    const upper = b.clone().sub(a).normalize(), lower = c.clone().sub(b).normalize()
    const axis = new T.Vector3(), center = new T.Vector3()
    function ring(angle: number, t: number, w: number, d: number, shade: number): ReturnType<Sample> {
      if (t < 1) center.lerpVectors(a, b, t)
      else center.lerpVectors(b, c, t - 1)
      axis.lerpVectors(upper, lower, smoothstep(t, 0.77, 1.21)).normalize()
      const len = Math.hypot(axis.x, axis.y)
      const x = w * cos(angle), z = d * sin(angle)
      const bones: Weights = t < 0.12 ? ['Chest', arm, smoothstep(t, -0.22, 0.12)]
        : [arm, forearm, smoothstep(t, 0.72, 1.23)]
      return [
        center.x + (-x * axis.y - z * axis.z * axis.x) / len,
        center.y + (x * axis.x - z * axis.z * axis.y) / len,
        center.z + z * len, shade, bones,
      ]
    }
    if (!gift) panel(38, 42, dye.sleeve, plain, (u, v) => {
      const angle = u * tau
      const t = -0.26 + 1.5 * v
      const tuck = smoothstep(v, 0.86, 1)
      const ripple = cos(39 * v + 2.4 * sin(angle) + 0.77 * cos(3 * angle)) + 0.31 * sin(59 * v + 4 * cos(2 * angle))
      const elbow = exp(-(((v - 0.79) * 4.9) ** 2))
      const r = 0.086 + 0.021 * smoothstep(v, 0.36, 0.65) - 0.055 * (1 - v) ** 6 - 0.026 * tuck
        + 0.004 * cos(7 * angle - 3 * v) + 0.011 * ripple * elbow
      return ring(angle, t, r, r * 1.03, 0.69 + 0.31 * sin(PI * v) + 0.1 * ripple * elbow)
    })
    // The leather turns overlap the dark undersleeve, tapering to the wrist.
    for (let i = 0; i < 8; i++) {
      panel(28, 5, gift ? outfits.gift.colors.cuff : i % 3 === 1 ? 0x594738 : dye.cuff, wrap, (u, v) => {
        const angle = u * tau
        const t = 1.16 + i * 0.107 + 0.122 * v + 0.026 * cos(angle + 0.53 * i)
        const r = lerp(0.095, 0.07, smoothstep(t, 1.21, 2.06)) + 0.004 * sin(PI * v)
        return ring(angle, t, r, r + 0.005, 1 - 0.18 * v)
      })
    }
    if (gift) {
      // Turn the leather inward so the wrist doesn't show through the cuff
      // when the hand bends back to reach for the sword.
      panel(28, 4, outfits.gift.colors.ink, plain, (u, v) => {
        const angle = u * tau
        const r = 0.071 - 0.038 * v
        return ring(angle, 2.035 + 0.025 * cos(angle + 3.71) - 0.029 * v, r, r + 0.004, 0.82)
      })
      for (const offset of [1.39, 1.44, 1.91, 1.97]) {
        panel(32, 4, 0x85878b, wrap, (u, v) => {
          const t = offset + 0.02 * v
          const r = lerp(0.1, 0.075, smoothstep(t, 1.21, 2.06)) + 0.001 * sin(PI * v)
          return ring(u * tau, t, r, r + 0.005, 0.82)
        })
      }
    }
  }
  for (const side of ['Left', 'Right'] as const) armPanels(side, false)
  finish('outerSleeves')
  for (const side of ['Left', 'Right'] as const) armPanels(side, true)
  finish('outerSleeves', 'shared')

  // A continuous neckline follows the head at the jaw and blends into
  // the chest below the white lapels.
  panel(36, 16, 0xe6a282, skin, (u, v) => {
    const a = tau * (u - 0.5)
    const flare = smoothstep(v, 0.32, 1)
    const x = -0.006 + (0.059 + 0.03 * flare) * sin(a)
    const y = 1.616 - 0.182 * v
    const z = -0.018 - (0.068 + 0.057 * flare * Math.max(0, cos(a))) * cos(a)
    const shadow = 0.98 - 0.22 * exp(-75 * (v - 0.29) ** 2) + 0.04 * cos(7 * a)
    return [x, y, z, shadow, ['Head', 'Chest', smoothstep(v, 0.17, 0.7)]]
  })

  // The long side locks start behind the ears, pass over the collar and
  // follow the chest below the neck. Only the free ends catch the wind.
  for (const s of [-1, 1]) {
    const line = new T.CatmullRomCurve3([
      new T.Vector3(s * 0.066 - 0.006, 1.735, 0.041),
      new T.Vector3(s * 0.085 - 0.006, 1.634, -0.011),
      new T.Vector3(s * 0.095 - 0.006, 1.552, -0.091),
      new T.Vector3(s * 0.103, 1.474, -0.177),
      new T.Vector3(s * 0.109, 1.378, -0.213),
      new T.Vector3(s * 0.112, 1.255, -0.201),
      new T.Vector3(s * 0.111, 1.145 + 0.031 * s, -0.177),
    ])
    for (let i = -3; i <= 3; i++) {
      const size = abs(i)
      const phase = 1.48 * i + .52 * s
      panel(i ? (size === 3 ? 4 : 6) : 16, 24, 0x171214, hair, (u, v) => {
        const angle = u * tau + .23 * sin(7 * v + phase)
        const t = v * (1 - size * .046 + .034 * sin(phase) - .026 * i - .018)
        const p = line.getPoint(t)
        const fan = (1 - v ** 2.55) * (1 + .085 * sin(11 * t + phase))
        const w = [0.018, .007, .0032, .0013][size] * fan + .00014
        const spread = sin(PI * t * .83)
        const x = p.x + cos(angle) * w + i * (.006 + .004 * spread)
          + .008 * spread * sin(9 * t + phase) + .008 * v ** 3 * cos(phase)
        const z = p.z + sin(angle) * w * .62 - (i ? .011 + .005 * sin(8 * t + phase) : 0)
        return [x, p.y, z, 1 + .14 * sin(phase), ['Head', 'Chest', smoothstep(t, .15, .47)]]
      })
    }
  }
  const locks = rig.skinPart(mergeGeometries(pieces), material)
  locks.name = 'sidelocks'
}
