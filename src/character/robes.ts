import type { Rig, JointName } from './rig.ts'
import type { CharacterMotion } from './motion.ts'
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { drape } from './drape.ts'
import { tailorCoats, type Weights } from './disciple.ts'
import { fingerlessGloves, silkSkirt } from './gift.ts'
import { type Piece, type Dye, Wardrobe } from './wardrobe.ts'
import { makeFace } from './portraits.ts'
import { sampleSection } from './section.ts'
import { sun, rimLight } from '../world/environment/sun.ts'

const tau = Math.PI * 2
const { sin, cos } = Math
const { lerp, smoothstep } = T.MathUtils
const trim = 0xb1a277

export function dress(rig: Rig, portraits: T.Texture, weather: T.Vector4, skirt?: T.BufferGeometry, environment?: T.Texture) {
  const { body, joints } = rig
  const wardrobe = new Wardrobe()
  const waist = new T.Group(),
    head = new T.Group(),
    chest = new T.Group()
  const fabric = drape(body, head, waist, chest, joints.RightHand.bone, wardrobe, weather)
  const wind = { value: 0 }
  if (skirt) {
    const silk = silkSkirt(skirt, fabric.hem, fabric.clock, wind, environment)
    waist.add(silk)
    wardrobe.add('skirt', silk, 'gift')
  }
  const materials = new Map<number | string, T.Material>()
  const { face, updateFace } = makeFace(portraits, weather, rig.portrait)
  head.add(face)
  function brocade(color: Dye | number, hem: number, flow: number) {
    const id = [color, hem, flow].join(':')
    if (materials.has(id)) return materials.get(id)!
    const mat = new T.ShaderMaterial({
      uniforms: {
        time: fabric.clock,
        breeze: fabric.breeze,
        wind,
        weather: { value: weather },
        sunDirection: { value: sun },
        hemCurve: { value: fabric.hem },
        reward: wardrobe.reward,
        wideSleeve: wardrobe.wideSleeve,
        silverTrim: wardrobe.trim,
        ...wardrobe.colors(color),
        hem: { value: hem },
        flow: { value: flow },
      },
      side: T.DoubleSide,
      vertexShader: `
        #include <skinning_pars_vertex>
        uniform float time,wind,flow,wideSleeve,reward;
        uniform vec3 breeze;
        attribute vec4 sleeve;
        uniform vec3 hemCurve[${fabric.hem.length}];
        vec3 fabricPoint(float v,float x){
          const int count=${fabric.hem.length / 2};
          float f=clamp(v,0.,1.)*float(count-1);
          int j=min(count-2,int(f));
          vec3 left=mix(hemCurve[j],hemCurve[j+1],f-float(j));
          vec3 right=mix(hemCurve[j+count],hemCurve[j+count+1],f-float(j));
          return mix(left,right,smoothstep(-.09,.09,x));
        }
        varying vec3 n,eye;
        varying vec2 tc;
        varying float shade;
        void main(){
          #include <skinbase_vertex>
          vec3 objectNormal=normal;
          #include <skinnormal_vertex>
          vec3 transformed=flow>.8?mix(position,sleeve.xyz,reward):position;
          #include <skinning_vertex>
          float a=uv.x*6.283185;
          float s=1.-uv.y;
          float wave=sin(time+uv.y*6.+a*2.);
          if(flow>.12){
            // Back panels open independently. The apron remains over the knees.
            if(flow<.8||reward<.5)transformed.xz*=1.-.091*(1.-smoothstep(.041,.128,s));
            float freeEdge=smoothstep(-.154,.208,position.z);
            float lift=flow*mix(.04,.9,freeEdge);
            vec3 offset=fabricPoint(s,position.x);
            transformed+=offset*lift;
            float knee=smoothstep(.15,.64,s)*(1.-freeEdge);
            transformed.z-=knee*(.024+.046*wind)*(1.-.52*smoothstep(-.04,.14,position.x));
            float loose=s*s*flow;
            float pressure=smoothstep(.04,.69,offset.z);
            float gust=sin(time*.88-6.9*s+a+flow*2.);
            float flutter=(.015+.051*pressure)*gust+.018*wave;
            transformed.x+=loose*(position.x*pressure*(.38+.25*freeEdge)+flutter*cos(a));
            transformed.y+=loose*(.018*cos(time*.87+a*4.)+flutter*(.3+freeEdge)+.086*wind*wind);
            transformed.z+=loose*(.028*sin(time*1.19-5.2*s+a*3.)+.033*pressure);
          }else if(flow>0.){
            vec3 center=(skinMatrix*vec4(sleeve.xyz,1.)).xyz;
            float hang=smoothstep(.36,1.16,sleeve.w);
            transformed+=(transformed-center)*(.33*hang*hang*wideSleeve);
            float weight=smoothstep(-.072,.106,center.y-transformed.y);
            float flutter=sin(time*1.12-sleeve.w*3.7+sign(position.x)+a);
            float cuff=hang*weight;
            transformed.x+=cuff*(.11*breeze.x+.016*breeze.z*flutter);
            transformed.y-=cuff*(.108-.067*breeze.y+.018*flutter);
            transformed.z+=cuff*(.012+.132*breeze.z+.016*flutter);
          }
          vec4 view=modelViewMatrix*vec4(transformed,1.);
          eye=-view.xyz;
          n=normalMatrix*objectNormal;
          tc=uv;
          shade=.935+.055*cos(12.*a+uv.y*2.2)+.03*sin(5.*a-uv.y*4.);
          // Occlusion under the mantle and belt.
          float belt=exp(-12.*abs(position.y-1.07));
          float mantle=exp(-11.*abs(position.y-1.405));
          shade*=1.-.23*belt-.19*mantle;
          gl_Position=projectionMatrix*view;
        }`,
      fragmentShader: `
        uniform vec3 cloth,azure;
        ${rimLight}
        uniform float hem,flow,reward,silverTrim;
        varying vec3 n,eye;
        varying vec2 tc;
        varying float shade;
        float line(float x,float w){
          float aa=max(.0003,fwidth(x)*.68);
          return 1.-smoothstep(w-aa,w+aa,abs(x));
        }
        void main(){
          vec3 v=normalize(eye),normal=normalize(n);
          if(dot(normal,v)<0.)normal=-normal;
          // Reconstruct a geometric normal after the fabric bends.
          vec3 face=normalize(cross(dFdx(eye),dFdy(eye)));
          if(dot(face,v)<0.)face=-face;
          normal=normalize(mix(normal,face,.48*min(1.,flow*6.)*(1.-tc.y)));
          vec3 l=mat3(viewMatrix)*normalize(vec3(.44,.57,-.91));
          float facing=clamp(dot(normal,v),0.,1.);
          float edge=pow(1.-facing,2.6);
          float sun=max(0.,dot(l,normal));
          float diffuse=.61+.19*normal.y+.32*sun+.135*normal.z;
          float glint=pow(max(.0,dot(normal,normalize(vec3(-.72,.61,.25)))),10.)*.138;
          float a=tc.x*6.283185,y=tc.y;
          float wave=cos(a*12.+.48*sin(a*24.));
          float threads=line(y-.064-.024*wave,.0025)+line(y-.079-.024*wave,.0025);
          float border=flow>.3?min(tc.x,1.-tc.x):.5;
          float embroidery=line(y-.011,.006)+line(y-.112,.003)+threads*.41;
          embroidery+=line(border-.005,.0025)+.55*line(border-.014,.0014);
          float motif=cos(18.*a+3.3*sin(9.*a+14.*y)+13.*y);
          embroidery+=.46*line(motif-.69,.066)*(1.-smoothstep(.11,.28,y));
          // Running cloud scrolls, with a fine couched thread on either side.
          // Fade the repeat before the stitches shrink below a pixel.
          float repeatCount=flow>.12?16.:10.;
          float u=tc.x*repeatCount;
          float visibility=1.-smoothstep(.09,.34,fwidth(u));
          vec2 scroll=vec2(fract(u)-.5,(y-.18)*6.);
          float radius=length(scroll);
          float curl=dot(scroll,vec2(cos(radius*14.),-sin(radius*14.)))/max(.001,radius);
          float braid=(1.-smoothstep(.34,.41,radius))*smoothstep(.86,.98,curl);
          embroidery+=visibility*(.56*braid+.62*line(y-.265,.004));
          vec3 gold=mix(vec3(.87,.72,.45),vec3(.73,.94,.95),silverTrim)*(.52+.51*diffuse);
          float weave=.017*sin(56.*a+6.*sin(y*9.))*visibility+.023*motif;
          weave+=.032*visibility*sin(53.*u+19.*y)*cos(43.*u-62.*y);
          vec3 base=mix(cloth,azure,reward)*(shade*diffuse+.055+weave+.021*sin(18.*a+y*21.))+vec3(.66,.84,1.)*glint;
          float band=1.-smoothstep(.11,.119,y);
          base*=1.-.18*hem*max(band,1.-smoothstep(.014,.02,border));
          float damask=smoothstep(.63,.94,motif)*smoothstep(.04,.1,y)*(1.-smoothstep(.14,.38,y));
          base+=vec3(.091,.091,.077)*damask*hem*visibility;
          float trimStrength=flow>.12?mix(.45,.09,reward):1.;
          vec3 col=mix(base,gold,min(.88,embroidery*hem*trimStrength));
          if(reward>.5 && flow>0.){
            vec3 silk=vec3(.4,.62,.68)*(.42+.58*diffuse);
            if(flow<.12){
              // Twin piping on the open cuff turns up the outside of the arm.
              float across=min(tc.x,1.-tc.x);
              float outseam=abs(across-.25);
              float stripes=line(outseam-.022,.0038)+.66*line(outseam,.003);
              float cuff=line(y-.013,.008)+line(y-.061,.005);
              float thread=max(cuff,stripes*smoothstep(.046,.057,y));
              float crease=sin(23.*y+2.4*cos(3.*a))+sin(17.*a-13.*y);
              vec3 dye=base*(.94+.064*crease);
              float damask=cos(30.*a+2.7*sin(70.*y+2.*sin(10.*a)));
              dye+=silk*.22*band*smoothstep(.6,.96,damask)*visibility;
              dye+=silk*(.4*braid+.31*threads)*visibility;
              col=mix(dye,silk,.88*min(1.,thread));
              if(gl_FrontFacing)col*=.57;
            }else if(flow>.8){
              float facing=line(border-.008,.0075);
              float diamond=cos(996.*border)*sin(y*193.);
              col=mix(col,silk*(.54+.114*diamond*visibility),facing);
            }
          }
          col+=edge*vec3(.76,.78,.73)*(.09+.34*sun)*mix(1.,.48,reward);
          col+=.53*rimLight(normal,v,edge);
          col*=vec3(1.)-weather.z*vec3(.44,.33,.16)-weather.w*vec3(.11,.075,.055);
          gl_FragColor=vec4(col,1.);
        }`,
    })
    materials.set(id, mat)
    return mat
  }

  // Cross sections run from the free hem to the seam. Adjacent rings blend
  // between two bones, including at the bent elbow and the cuff.
  function robe(
    slot: Piece, rows: number[][], color: Dye | number, folds: number, hem: number, flow: number,
    joint: JointName | ((v: number, y: number, travel: number) => Weights) = 'Hips', split = 0
  ) {
    // Concentrate the mesh on the outer silhouette and the wind-driven hem.
    const around = color === 'coat' ? 108 : flow > 0 ? 80 : slot === 'belt' ? 64 : 40
    const along = color === 'coat' ? 6 : 4
    const geo = new T.PlaneGeometry(1, 1, around, (rows.length - 1) * along)
    const { position, uv } = geo.attributes
    const ring = new T.BufferAttribute(new Float32Array(position.count * 4), 4)
    const indices = new Uint16Array(position.count * 4),
      weights = new Float32Array(position.count * 4)
    let section: number[] = []
    for (let i = 0; i < position.count; i++) {
      const u = uv.getX(i), v = uv.getY(i)
      if (i % (around + 1) === 0) section = sampleSection(rows, v * (rows.length - 1))
      const [y, w, d, z, x = 0, ax, ay, az, travel] = section
      const gap = split * (1 - v) ** 1.06
      const a = (split ? -1 : 1) * Math.PI / 2 + gap + u * (tau - 2 * gap) + 0.14 * (1 - v)
      let pleat =
        1 +
        folds *
          (sin(12 * a + v * 2.2) +
            0.44 * cos(19 * a + v * 3.4) +
            0.56 * sin(7 * a - 3 * v) +
            0.62 * cos(4 * a + v * 13)) *
          (1 - 0.36 * v)
      if (color === 'sleeve') {
        pleat += 0.065 * cos(29 * v + 1.67 * sin(2 * a)) * Math.exp(-((v - 0.37) ** 2) * 16)
        pleat += .027 * sin(tau * 4 * v + sin(3 * a)) * Math.exp(-((v - .19) ** 2) * 62)
        // Curl the wide cuff back into its lining at the two woven stripes.
        pleat += .023 * Math.exp(-((v - .029) ** 2) * 2600) - .019 * Math.exp(-v * v * 5900)
      } else if (flow > .12) {
        const pinch = .5 + .5 * cos(12 * a + v * 2.2 + .6 * sin(4 * a - v))
        const tuck = Math.exp(-((v - .82) ** 2) * 28)
        pleat += .018 * sin(6 * a + 15 * v) * tuck - (.014 + .035 * tuck) * pinch ** 5
        if (split) pleat += .015 * Math.exp(-((v - .042) ** 2) * 1650)
      }
      const loose = flow * (1 - v) ** 2
      const radial = w * cos(a) * pleat
      const depth = d * sin(a) * (split && sin(a) < 0 ? lerp(1, pleat, .41) : pleat)
      if (ax !== undefined) {
        ring.setXYZW(i, x, y, z, travel)
        // Orient each sleeve ring perpendicular to its arm so the cuff
        // doesn't shear into a flat disk as the forearm opens.
        const length = Math.hypot(ax, ay)
        const cx = -ay / length,
          cy = ax / length
        position.setXYZ(
          i,
          x + radial * cx - depth * az * cy,
          y + radial * cy + depth * az * cx,
          z + depth * length
        )
      } else {
        position.setXYZ(i, x + radial, y + loose * (0.038 * sin(5 * a) + 0.092 * cos(a)), z + depth)
        if (color === 'coat') {
          // Start the free hem at the same radius and angle as the woven facings.
          const s = 1 - v
          const edge = 0.67 + 0.17 * s
          const angle = -Math.PI / 2 + edge + u * (tau - 2 * edge) + 0.086 * s
          const fold = (pleat - 1) * smoothstep(s, 0, 0.29)
          const width = 0.215 + (w - 0.168) * 0.57
          const depth = 0.21 + (d - 0.146) * 0.63
          ring.setXYZW(i, width * cos(angle) * (1 + fold), position.getY(i),
            z + depth * sin(angle) * (1 + fold), 0)
        }
      }
      const [first, second = first, weight = 0] = typeof joint === 'string' ? [joint] : joint(v, y, travel)
      indices[4 * i] = joints[first].index
      indices[4 * i + 1] = joints[second].index
      weights[4 * i] = 1 - weight
      weights[4 * i + 1] = weight
    }
    geo.setAttribute('sleeve', ring)
    geo.setAttribute('skinIndex', new T.Uint16BufferAttribute(indices, 4))
    geo.setAttribute('skinWeight', new T.Float32BufferAttribute(weights, 4))
    geo.computeVertexNormals()
    const mesh = rig.skinPart(geo, brocade(color, hem, flow))
    wardrobe.add(slot, mesh)
  }
  const sphere = new T.SphereGeometry(1, 20, 14)
  function add(parent: T.Object3D, geo: T.BufferGeometry, color: number | 'crown', x = 0, y = 0, z = 0) {
    if (typeof color === 'number' && !materials.has(color))
      materials.set(
        color,
        new T.MeshPhongMaterial({ color, specular: color === trim ? 0xffe1a8 : 0x48414a, shininess: 32 })
      )
    const mesh = new T.Mesh(geo, materials.get(color))
    mesh.position.set(x, y, z)
    parent.add(mesh)
    return mesh
  }
  function oval(parent: T.Object3D, x: number, y: number, z: number, w: number, h: number, d: number, c: number) {
    add(parent, sphere, c, x, y, z).scale.set(w, h, d)
  }
  function pipe(parent: T.Object3D, points: number[][], r: number, c: number) {
    add(
      parent,
      new T.TubeGeometry(new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p))), 16, r, 6, false),
      c
    )
  }

  // The shorter inner layer stays around the legs as the outer coat fans out.
  for (const s of [-1, 1]) {
    const side = s < 0 ? 'Left' : 'Right'
    const leg = `${side}Leg` as const,
      thigh = `${side}UpLeg` as const
    const at = (name: 'UpLeg' | 'Leg' | 'Foot', y: number, w: number, d: number) => {
      const p = joints[`${side}${name}` as const].origin
      return [y, w, d, p.z, p.x]
    }
    const foot = `${side}Foot` as const,
      ankle = joints[foot].origin
    const boot = (y: number, w: number, d: number, forward: number) => [y, w, d, ankle.z - forward, ankle.x + s * forward * 0.25]
    robe(
      'boots',
      [boot(0.023, 0.059, 0.142, 0.061), boot(0.034, 0.067, 0.15, 0.062), boot(0.053, 0.067, 0.15, 0.062)],
      0x412f27,
      0.007,
      0,
      0,
      foot
    )
    robe(
      'boots',
      [
        boot(0.048, 0.066, 0.15, 0.061),
        boot(0.087, 0.064, 0.149, 0.061),
        boot(0.119, 0.061, 0.109, 0.032),
        boot(0.16, 0.057, 0.074, 0),
        boot(0.217, 0.062, 0.073, 0),
      ],
      0x1c1920,
      0.02,
      0.36,
      0,
      foot
    )
    robe(
      'boots',
      [at('Foot', 0.128, 0.064, 0.083), at('Foot', 0.282, 0.071, 0.075), at('Leg', 0.45, 0.083, 0.087)],
      0x231f23,
      0.027,
      0.51,
      0,
      leg
    )
    robe(
      'trousers',
      [
        at('Leg', 0.336, 0.075, 0.089),
        at('Leg', 0.56, 0.076, 0.079),
        at('UpLeg', 0.81, 0.078, 0.082),
        at('UpLeg', 0.977, 0.065, 0.078),
      ],
      'ink',
      0.054,
      0.24,
      0,
      (_v, y) => [leg, thigh, smoothstep(y, 0.441, 0.623)]
    )
  }
  robe(
    'skirt',
    [
      [0.20, 0.221, 0.308, 0.012],
      [0.46, 0.219, 0.304, -0.032],
      [0.67, 0.196, 0.246, -0.034],
      [0.91, 0.168, 0.146, -0.006],
      [1.045, 0.151, 0.128, 0],
    ],
    'apron',
    0.038,
    0.37,
    0.23
  )
  robe(
    'skirt',
    [
      [0.198, 0.256, 0.353, 0.011],
      [0.46, 0.255, 0.356, -0.032],
      [0.67, 0.231, 0.298, -0.03],
      [0.91, 0.191, 0.173, -0.012],
      [1.045, 0.162, 0.139, 0],
    ],
    'lining',
    0.043,
    0.92,
    0.62,
    'Hips',
    0.84
  )
  robe(
    'skirt',
    [
      [0.253, 0.305, 0.413, 0.022],
      [0.46, 0.304, 0.415, -0.028],
      [0.67, 0.269, 0.342, -0.03],
      [0.91, 0.213, 0.202, -0.012],
      [1.045, 0.168, 0.146, 0],
    ],
    'coat',
    0.06,
    0.98,
    0.93,
    'Hips',
    1.065
  )
  const torso = (_v: number, y: number): Weights =>
    y < 1.226
      ? ['Hips', 'UpperSpine', smoothstep(y, 1.082, 1.226)]
      : ['UpperSpine', 'Chest', smoothstep(y, 1.226, 1.398)]
  tailorCoats(rig, wardrobe, weather, torso, fabric.breeze, fabric.clock)
  fingerlessGloves(rig, wardrobe)
  robe(
    'belt',
    [
      [0.995, 0.188, 0.162, -0.002],
      [1.049, 0.186, 0.163, -0.004],
      [1.09, 0.181, 0.165, -0.005],
      [1.121, 0.177, 0.161, -0.007],
    ],
    'belt',
    0.016,
    0.93,
    0
  )
  for (const y of [1.022, 1.099])
    robe(
      'belt',
      [
        [y, 0.19, 0.169, -0.005],
        [y + 0.008, 0.19, 0.169, -0.005],
      ],
      trim,
      0.011,
      0,
      0
    )
  const fittings = new T.Group()
  fittings.name = 'jade-buckle'
  waist.add(fittings)
  wardrobe.add('belt', fittings)
  const bronze = 0xa47a43
  for (let i = -3; i <= 3; i++) {
    const a = i * 0.386
    const buckle = add(
      fittings,
      new T.BoxGeometry(0.045, 0.051, 0.014),
      i === 0 ? trim : 0x705a42,
      sin(a) * 0.178,
      1.063,
      cos(a) * 0.154 + 0.011
    )
    buckle.rotation.y = a
    if (i !== 0) {
      const inset = add(fittings, new T.BoxGeometry(.027, .027, .004), bronze,
        sin(a) * .187, 1.063, cos(a) * .163 + .011)
      inset.rotation.set(0, a, Math.PI / 4)
    }
  }
  oval(fittings, 0, 1.063, 0.177, 0.022, 0.022, 0.009, 0x377e70)
  oval(fittings, 0, 1.063, -0.174, 0.046, 0.035, 0.009, trim)
  oval(fittings, 0, 1.063, -0.181, 0.028, 0.023, 0.009, 0x356760)
  for (const s of [-1, 1]) {
    pipe(fittings, [[s * .012, 1.088, .181], [s * .027, 1.078, .179], [s * .028, 1.064, .179],
      [s * .043, 1.058, .175], [s * .047, 1.069, .174], [s * .039, 1.071, .175]], .0028, trim)
    pipe(fittings, [[s * .005, 1.031, -.177], [s * .023, 1.038, -.18], [s * .044, 1.063, -.177],
      [s * .032, 1.076, -.178], [s * .027, 1.067, -.179]], .0025, bronze)
  }
  const clasp = new T.Group()
  clasp.name = 'clasp'
  waist.add(clasp)
  wardrobe.add('belt', clasp, 'gift')
  clasp.position.set(-0.095, 1.013, -0.158)
  clasp.rotation.y = 0.44
  const steel = 0xb5c4cf
  oval(clasp, 0, 0, 0, 0.031, 0.023, 0.01, steel)
  oval(clasp, 0.009, 0, -0.006, 0.022, 0.019, 0.009, 0x1e1b22)
  const loops = new T.Group()
  waist.add(loops)
  wardrobe.add('belt', loops, 'gift')
  for (let i = 0; i < 4; i++) {
    const a = 0.23 + i * 0.056
    const loop = [0, 0.5, 1].map(v => {
      const angle = a + v * 0.044
      const r = 0.189 + 0.003 * sin(Math.PI * v)
      return [(r + 0.01) * sin(angle), 1.018 + 0.021 * sin(angle + 0.17) + 0.023 * (v - 0.5), -r * cos(angle)]
    })
    pipe(loops, loop, 0.0021, steel)
  }

  // The local origin is the mouth of the bag, fixed to the belt even when
  // the hips turn or the body crouches.
  const pouch = new T.Group()
  pouch.name = 'jade-pouch'
  pouch.position.set(-0.19, 1.041, 0.176)
  pouch.rotation.y = -0.62
  waist.add(pouch)
  const cord = 0xb98948
  const pouchProfile = [
    [0, -0.249],
    [0.062, -0.238],
    [0.096, -0.202],
    [0.107, -0.15],
    [0.092, -0.086],
    [0.049, -0.043],
    [0.055, -0.022],
    [0.067, 0.004],
    [0.052, 0.008],
    [0.034, -0.03],
  ]
  const sections = Array.from({ length: (pouchProfile.length - 1) * 3 + 1 }, (_, i) => {
    const [r, y] = sampleSection(pouchProfile, i / 3)
    return new T.Vector2(r, y)
  })
  const bag = new T.LatheGeometry(sections, 40)
  const vertices = bag.attributes.position
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i),
      y = vertices.getY(i),
      z = vertices.getZ(i)
    const angle = Math.atan2(x, z)
    const fold = 1 + (0.028 + 0.117 * smoothstep(y, -0.19, -0.024)) * cos(8 * angle + y * 7)
    vertices.setXYZ(i, x * fold, y + 0.006 * sin(6 * angle), z * fold * 0.72)
  }
  bag.computeVertexNormals()
  add(pouch, bag, 0x79372a)
  oval(pouch, 0, -0.02, 0, 0.047, 0.009, 0.035, 0x20181b)
  for (const y of [-0.044, -0.032]) {
    const tie = add(pouch, new T.TorusGeometry(0.057, 0.007, 6, 24), cord, 0, y, 0)
    tie.rotation.x = Math.PI / 2
    tie.scale.y = 0.78
  }
  for (const side of [-1, 1]) {
    pipe(pouch, [[0, -.057, .046], [.014 * side, -.076, .058], [.002 * side, -.093, .067],
      [.028 * side, -.089, .067], [.034 * side, -.075, .061], [.022 * side, -.07, .057],
      [.011 * side, -.086, .065]], .003, trim)
    pipe(pouch, [[.07 * side, -.109, .056], [.086 * side, -.145, .048], [.069 * side, -.175, .058],
      [.049 * side, -.164, .068], [.057 * side, -.144, .069], [.066 * side, -.15, .065]], .0028, bronze)
    pipe(
      pouch,
      [
        [0.05 * side, -0.037, 0],
        [0.057 * side, 0.03, -0.045],
        [0.042 * side, 0.054, -0.105],
      ],
      0.007,
      0x35272a
    )
    pipe(
      pouch,
      [
        [0, -0.051, 0.042],
        [0.06 * side, -0.125, 0.067],
        [0.03 * side, -0.197, 0.064],
        [0, -0.22, 0.056],
      ],
      0.004,
      cord
    )
  }
  const seal = add(pouch, new T.TorusGeometry(0.033, 0.006, 6, 18), trim, 0, -0.139, 0.077)
  seal.scale.y = 1.17
  oval(pouch, 0, -0.139, 0.077, 0.026, 0.032, 0.011, 0x4cafa2)
  pipe(
    pouch,
    [
      [0, -0.207, 0.055],
      [0.01, -0.238, 0.059],
      [0.012, -0.279, 0.067],
    ],
    0.005,
    cord
  )
  oval(pouch, 0.012, -0.276, 0.067, 0.013, 0.017, 0.014, 0x56b4a5)
  // Bake the local transforms into each rigid assembly once. The pouch
  // itself still swings independently and remains the sword's draw anchor.
  const metal = new T.MeshStandardMaterial({
    vertexColors: true, metalness: .61, roughness: .32, envMap: environment ?? null, envMapIntensity: .73,
  })
  const jade = new T.MeshStandardMaterial({
    vertexColors: true, roughness: .17, envMap: environment ?? null, envMapIntensity: .64,
  })
  const textile = new T.MeshStandardMaterial({ vertexColors: true, roughness: .78 })
  const stones = new Set([0x377e70, 0x356760, 0x4cafa2, 0x56b4a5])
  for (const group of [pouch, fittings, clasp, loops]) {
    const batches = new Map<T.Material, T.BufferGeometry[]>()
    for (const part of group.children as T.Mesh<T.BufferGeometry, T.MeshPhongMaterial>[]) {
      const { color } = part.material
      const hex = color.getHex()
      const material = stones.has(hex) ? jade : group === pouch && hex !== trim && hex !== bronze ? textile : metal
      const geometry = part.geometry.clone()
      const { position } = geometry.attributes
      const rgb = new T.BufferAttribute(new Float32Array(position.count * 3), 3)
      for (let i = 0; i < position.count; i++) {
        const x = position.getX(i), y = position.getY(i), z = position.getZ(i)
        let light = 1
        if (material === jade) light = .92 - .44 * y + .19 * z + .12 * sin(7 * x + 3 * y)
        if (part.geometry === bag) light = .85 + .24 * cos(8 * Math.atan2(x, z) + 7 * y)
        rgb.setXYZ(i, color.r * light, color.g * light, color.b * light)
      }
      part.updateMatrix()
      geometry.setAttribute('color', rgb).applyMatrix4(part.matrix)
      if (!batches.has(material)) batches.set(material, [])
      batches.get(material)!.push(geometry)
    }
    group.clear()
    for (const [material, parts] of batches) group.add(new T.Mesh(mergeGeometries(parts), material))
  }
  for (const s of [-1, 1]) {
    const side = s < 0 ? 'Left' : 'Right',
      arm = `${side}Arm` as const,
      forearm = `${side}ForeArm` as const
    const a = joints[arm].origin,
      b = joints[forearm].origin,
      c = joints[`${side}Hand` as const].origin
    const upper = b.clone().sub(a).normalize(),
      lower = c.clone().sub(b).normalize()
    function sleeveRow(t: number, w: number, d: number) {
      const p = t < 1 ? a.clone().lerp(b, t) : b.clone().lerp(c, t - 1)
      const axis = upper.clone().lerp(lower, smoothstep(t, 0.72, 1.2)).normalize()
      return [p.y, w, d, p.z, p.x, axis.x, axis.y, axis.z, t]
    }
    robe(
      'sleeves',
      [sleeveRow(2.04, 0.062, 0.064), sleeveRow(1.59, 0.076, 0.079), sleeveRow(1.25, 0.082, 0.089)],
      'ink',
      0.031,
      0,
      0,
      forearm
    )
    robe(
      'outerSleeves',
      [
        sleeveRow(1.21, 0.135, 0.146),
        sleeveRow(1.17, 0.13, 0.139),
        sleeveRow(1.03, 0.112, 0.125),
        sleeveRow(0.79, 0.105, 0.119),
        sleeveRow(0.46, 0.097, 0.11),
        sleeveRow(0.17, 0.098, 0.112),
        sleeveRow(-0.07, 0.093, 0.102),
        sleeveRow(-0.22, 0.079, 0.081),
        sleeveRow(-0.27, 0.039, 0.041),
        sleeveRow(-0.28, 0.001, 0.001),
      ],
      'sleeve',
      0.028,
      0,
      0.088,
      (_v, _y, t) => t < 0.12 ? ['Chest', arm, smoothstep(t, -0.23, 0.12)]
        : [arm, forearm, smoothstep(t, 0.64, 1.32)]
    )
  }

  // Sweep one continuous hairline into the crown. Thin ridges carry the
  // highlights, while the finer strands are filtered out at playing distance.
  const black = 0x161114
  materials.set(black, new T.MeshPhongMaterial({ color: black, specular: 0x23191a, shininess: 22 }))
  const cap = new T.PlaneGeometry(1, 1, 136, 28)
  const { position, uv } = cap.attributes
  for (let i = 0; i < position.count; i++) {
    const u = uv.getX(i), v = uv.getY(i)
    const a = (u - 0.5) * tau
    const front = Math.max(0, cos(a))
    const temple = smoothstep(front, 0.49, 0.841)
    const nape = smoothstep(-cos(a), 0, .73)
    const line = 1.64 - .042 * nape + .122 * temple + .005 * sin(4 * a) ** 2 + .001 * cos(29 * a)
    const b = a + 0.21 * sin(a) * sin(v * Math.PI)
    const lift = sin(v * Math.PI / 2)
    const grooves = 0.012 * sin(23 * a + 1.5 * lift) + 0.007 * sin(39 * a - v * 3)
    const sides = smoothstep(front, 0.39, 0.7) * (1 - smoothstep(front, 0.79, 0.99))
    const r = cos(v * Math.PI / 2) * (1.045 + 0.079 * sin(v * Math.PI) + grooves - 0.22 * (1 - v) ** 21)
    position.setXYZ(i,
      -0.006 + 0.101 * r * sin(b),
      lerp(line, 1.85, lift) + 0.125 * grooves * sin(v * Math.PI),
      0.003 + 0.039 * lift - (0.131 + 0.021 * front - 0.014 * front ** 8 + 0.034 * sides) * r * cos(b)
    )
  }
  cap.computeVertexNormals()
  materials.set('crown', new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: { weather: { value: weather }, sunDirection: { value: sun } },
    vertexShader: `
      varying vec2 tc;
      varying vec3 n,eye;
      void main(){
        vec4 view=modelViewMatrix*vec4(position,1.);
        eye=-view.xyz;
        n=normalMatrix*normal;
        tc=uv;
        gl_Position=projectionMatrix*view;
      }`,
    fragmentShader: `
      ${rimLight}
      varying vec2 tc;
      varying vec3 n,eye;
      void main(){
        vec3 N=normalize(n),V=normalize(eye);
        if(dot(N,V)<0.) N=-N;
        vec3 light=normalize(vec3(-.72,.74,.35));
        float root=tc.x*6.283185;
        float grain=234.*root+4.*sin(11.*root+tc.y*5.);
        float thin=1.-smoothstep(1.,3.,fwidth(grain));
        float fiber=.017*sin(grain)*thin+.007*sin(65.*root+4.*tc.y+sin(10.*root));
        float edge=pow(1.-clamp(dot(V,N),0.,1.),3.);
        float glow=pow(max(0.,dot(N,normalize(V+light))),9.);
        float sheen=.45*pow(max(0.,dot(N,normalize(V+vec3(.7,.3,.06)))),13.);
        vec3 col=vec3(.076,.057,.054)+fiber+vec3(.235,.192,.165)*(glow+sheen)*(.81+12.*fiber);
        col*=.55+.45*smoothstep(.0,.26,tc.y);
        col+=edge*vec3(.21,.164,.123)+.77*rimLight(N,V,edge);
        gl_FragColor=vec4(col*(1.-.32*weather.z),1.);
      }`,
  }))
  add(head, cap, 'crown')
  oval(head, -0.006, 1.734, 0.003, 0.077, 0.092, 0.101, black)
  oval(head, -0.005, 1.685, 0.046, 0.081, 0.079, 0.079, black)
  // Small silver binding, mostly hidden by the swept hair from the front.
  oval(head, -0.006, 1.843, 0.061, 0.04, 0.046, 0.044, black)
  const silver = 0xada99a
  for (let j = 0; j < 3; j++)
    oval(head, -0.006, 1.847 + j * 0.008, 0.061, 0.043, 0.006, 0.046, j === 1 ? 0x534237 : silver)
  const fringe = new T.Group()
  for (const s of [-1, 1]) {
    const ear = s * 0.089 - 0.006
    oval(head, ear, 1.672, -0.051, 0.013, 0.026, 0.014, 0xce9073)
    oval(head, ear, 1.675, -0.062, 0.008, 0.018, 0.005, 0xa86a50)
    pipe(head, [[ear, 1.663, -0.066], [ear - s * 0.003, 1.68, -0.068],
      [ear + s * 0.002, 1.691, -0.063], [ear + s * 0.01, 1.682, -0.058]], 0.003, 0xd49878)
    pipe(head, [[-0.006, 1.89, 0.06], [0.028 * s - 0.006, 1.88, 0.06],
      [0.041 * s - 0.006, 1.859, 0.06]], 0.003, silver)
    // A few loose strands break away at the temples, independently of the
    // long locks resting on the lapels.
    for (let i = 0; i < (s === 1 ? 3 : 1); i++) {
      const x = s * (0.064 + i * 0.003 + (s < 0 ? 0.009 : 0))
      const curve = new T.CatmullRomCurve3([
        new T.Vector3(x * 0.62 - 0.006, 1.797, -0.11),
        new T.Vector3(x * 0.85 - 0.006, 1.751, -0.129 + i * 0.002),
        new T.Vector3(x - 0.006, 1.699, -0.121 + i * 0.003),
        new T.Vector3(x * (1.04 - i * 0.026) - 0.006, 1.654, -0.113 + i * 0.002),
        new T.Vector3(x * (0.932 + i * 0.055) - 0.006, 1.61 + 0.018 * i - 0.011 * s, -0.099 + i * 0.004),
      ])
      const width = i === 1 ? 0.0021 : 0.00086
      const geo = new T.TubeGeometry(curve, 20, width, 5)
      const { position: p, normal } = geo.attributes
      for (let j = 0; j < p.count; j++) {
        const drop = width * geo.attributes.uv.getX(j) ** 1.47
        p.setXYZ(j, p.getX(j) - drop * normal.getX(j), p.getY(j) - drop * normal.getY(j), p.getZ(j) - drop * normal.getZ(j))
      }
      add(fringe, geo, black)
    }
  }

  // The bun, comb and hairline are rigid. Batch by material instead of drawing each strand.
  const pieces = new Map<T.Material, T.BufferGeometry[]>()
  for (const mesh of head.children as T.Mesh<T.BufferGeometry, T.Material>[]) {
    if (mesh === face) continue
    if (!pieces.has(mesh.material)) pieces.set(mesh.material, [])
    mesh.updateMatrix()
    pieces.get(mesh.material)!.push(mesh.geometry.clone().applyMatrix4(mesh.matrix))
  }
  head.clear().add(face)
  for (const [material, parts] of pieces) head.add(new T.Mesh(mergeGeometries(parts), material))
  // A silver openwork comb sits ahead of the high ponytail.
  const filigree = new T.Group()
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const y = 1.849 + 0.009 * i
      pipe(filigree, [[-0.006, y + 0.01, 0.009], [-0.006 + 0.038 * s, y + 0.004 * i, 0.028],
        [-0.006 + 0.047 * s, y - 0.004, 0.059], [-0.006 + 0.036 * s, y - 0.005, 0.087]], 0.0021, steel)
    }
    pipe(filigree, [[-0.006, 1.855, 0.009], [-0.006 + 0.015 * s, 1.872, 0.009],
      [-0.006, 1.891, 0.024]], 0.0028, steel)
  }
  oval(filigree, -0.006, 1.872, 0.01, 0.009, 0.011, 0.007, steel)
  const comb = new T.Mesh(mergeGeometries((filigree.children as T.Mesh[]).map(m => {
    m.updateMatrix()
    return m.geometry.clone().applyMatrix4(m.matrix)
  })), materials.get(steel))
  head.add(comb)
  wardrobe.add('hairpin', comb, 'gift')
  const bangs = new T.Mesh(mergeGeometries((fringe.children as T.Mesh[]).map(m => m.geometry)), materials.get(black))
  bangs.position.set(0, 1.758, -0.11)
  bangs.geometry.translate(0, -bangs.position.y, -bangs.position.z)
  head.add(bangs)
  rig.mount('Head', head)
  rig.mount('Hips', waist)
  rig.mount('Chest', chest)

  function garments(motion: CharacterMotion) {
    const { time: t, wind: speed, bank, clothWind, lift, brake, dt, reset } = motion
    updateFace(t)
    bangs.rotation.x = -0.044 * speed - 0.03 * motion.dash + 0.018 * sin(t * 2.17)
    bangs.rotation.z = -0.05 * bank + 0.018 * sin(fabric.clock.value)
    pouch.rotation.x = -0.055 - 0.36 * speed + 0.049 * sin(t * 3.4)
    pouch.rotation.z = -0.076 + 0.09 * bank
    wind.value = speed
    fabric.update(dt, clothWind, bank, lift, brake, reset, motion.slip)
  }
  return { garments, pouch, wardrobe }
}
