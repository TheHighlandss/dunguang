import * as T from 'three'
import { drape } from './drape.js'
import { fitRig } from './pose.js'

const tau = Math.PI * 2
const { sin, cos } = Math
const { lerp, smoothstep } = T.MathUtils
const ink = 0x162735,
  silk = 0x48748a,
  trim = 0xb1a277,
  leather = 0x35272a

export function dress(body, person) {
  const { skeleton, joints, animate } = fitRig(body, person)
  const waist = new T.Group(),
    head = new T.Group(),
    chest = new T.Group()
  const fabric = drape(body, head, waist, chest)
  const wind = { value: 0 }
  const materials = new Map()
  function brocade(color, hem, flow) {
    const id = [color, hem, flow].join(':')
    if (materials.has(id)) return materials.get(id)
    const mat = new T.ShaderMaterial({
      uniforms: {
        time: fabric.clock,
        wind,
        hemCurve: { value: fabric.hem },
        cloth: { value: new T.Color(color).convertLinearToSRGB() },
        hem: { value: hem },
        flow: { value: flow },
      },
      side: T.DoubleSide,
      vertexShader: `
        #include <skinning_pars_vertex>
        uniform float time,wind,flow;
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
          vec3 transformed=position;
          #include <skinning_vertex>
          float a=uv.x*6.283185;
          float s=1.-uv.y;
          float wave=sin(time+uv.y*6.+a*2.);
          if(flow>.12){
            // Back panels open independently. The apron remains over the knees.
            float freeEdge=smoothstep(-.154,.208,position.z);
            float lift=flow*mix(.04,1.,freeEdge);
            vec3 offset=fabricPoint(s,position.x);
            transformed+=offset*lift;
            float loose=s*s*flow;
            transformed.x+=loose*(position.x*wind*(.43+.32*freeEdge)+.045*wave);
            transformed.y+=loose*(.028*cos(time*.87+a*4.)+.043*wind*wave);
            transformed.z+=loose*(.033*sin(time*1.32+a*5.)+.062);
          }else if(flow>0.){
            vec3 center=(skinMatrix*vec4(sleeve.xyz,1.)).xyz;
            float hang=smoothstep(.38,1.7,sleeve.w);
            float weight=smoothstep(-.072,.106,center.y-transformed.y);
            float flutter=sin(time*1.12+sleeve.w*2.5+sign(position.x));
            transformed.y-=hang*weight*(.036+.118*wind+.019*flutter);
            transformed.z+=hang*weight*(.038+.091*wind+.023*flutter);
          }
          vec4 view=modelViewMatrix*vec4(transformed,1.);
          eye=-view.xyz;
          n=normalMatrix*objectNormal;
          tc=uv;
          shade=.88+.12*cos(12.*a+uv.y*2.2)+.065*sin(5.*a-uv.y*4.);
          // Occlusion under the mantle and belt.
          float belt=exp(-12.*abs(position.y-1.07));
          float mantle=exp(-11.*abs(position.y-1.405));
          shade*=1.-.23*belt-.19*mantle;
          gl_Position=projectionMatrix*view;
        }`,
      fragmentShader: `
        uniform vec3 cloth;
        uniform float hem,flow;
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
          normal=normalize(mix(normal,face,.76*min(1.,flow*6.)*(1.-tc.y)));
          vec3 l=mat3(viewMatrix)*normalize(vec3(.44,.57,-.91));
          float facing=clamp(dot(normal,v),0.,1.);
          float edge=pow(1.-facing,2.6);
          float sun=max(0.,dot(l,normal));
          float diffuse=.59+.29*normal.y+.38*sun+.14*normal.z;
          float glint=pow(max(.0,dot(normal,normalize(vec3(-.72,.61,.25)))),7.)*.16;
          float a=tc.x*6.283185,y=tc.y;
          float wave=cos(a*12.+.48*sin(a*24.));
          float threads=line(y-.064-.024*wave,.0025)+line(y-.079-.024*wave,.0025);
          float border=flow>.3?min(tc.x,1.-tc.x):.5;
          float embroidery=line(y-.011,.006)+line(y-.112,.003)+threads*.41;
          embroidery+=line(border-.005,.0025)+.55*line(border-.014,.0014);
          float motif=cos(18.*a+3.3*sin(9.*a+14.*y)+13.*y);
          embroidery+=.46*line(motif-.69,.066)*(1.-smoothstep(.11,.28,y));
          vec3 gold=vec3(.87,.79,.605)*(.52+.51*diffuse);
          float weave=.028*sin(56.*a+6.*sin(y*9.))+.036*motif;
          vec3 base=cloth*(shade*diffuse+.078+weave+.051*sin(18.*a+y*21.))+vec3(.66,.84,1.)*glint;
          float band=1.-smoothstep(.11,.119,y);
          base*=1.-.18*hem*max(band,1.-smoothstep(.014,.02,border));
          float damask=smoothstep(.63,.94,motif)*smoothstep(.04,.1,y)*(1.-smoothstep(.14,.38,y));
          base+=vec3(.091,.091,.077)*damask*hem;
          vec3 col=mix(base,gold,min(.8,embroidery*hem));
          col+=edge*vec3(.76,.78,.73)*(.11+.41*sun);
          gl_FragColor=vec4(col,1.);
        }`,
    })
    materials.set(id, mat)
    return mat
  }

  // Cross sections run from the free hem to the seam. Adjacent rings blend
  // between two bones, including at the bent elbow and the cuff.
  function robe(rows, color, folds, hem, flow, joint = 'Hips', split = 0) {
    const geo = new T.PlaneGeometry(1, 1, 88, (rows.length - 1) * 4)
    const { position, uv } = geo.attributes
    const ring = new T.BufferAttribute(new Float32Array(position.count * 4), 4)
    const indices = new Uint16Array(position.count * 4),
      weights = new Float32Array(position.count * 4)
    for (let i = 0; i < position.count; i++) {
      const u = uv.getX(i),
        v = uv.getY(i),
        level = v * (rows.length - 1)
      const k = Math.min(Math.floor(level), rows.length - 2)
      const [y, w, d, z, x = 0, ax, ay, az, travel] = rows[k].map((value, j) =>
        lerp(value, rows[k + 1][j], level - k)
      )
      const gap = split * (1 - v) ** 1.3
      const a = Math.PI / 2 + gap + u * (tau - 2 * gap) + 0.14 * (1 - v)
      const pleat =
        1 +
        folds *
          (sin(12 * a + v * 2.2) +
            0.44 * cos(19 * a + v * 3.4) +
            0.56 * sin(7 * a - 3 * v) +
            0.62 * cos(4 * a + v * 13)) *
          (1 - 0.36 * v)
      const loose = flow * (1 - v) ** 2
      const radial = w * cos(a) * pleat
      const depth = d * sin(a) * pleat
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
      }
      const [first, second = first, weight = 0] = typeof joint === 'string' ? [joint] : joint(v, y)
      indices[4 * i] = joints[first].index
      indices[4 * i + 1] = joints[second].index
      weights[4 * i] = 1 - weight
      weights[4 * i + 1] = weight
    }
    geo.setAttribute('sleeve', ring)
    geo.setAttribute('skinIndex', new T.Uint16BufferAttribute(indices, 4))
    geo.setAttribute('skinWeight', new T.Float32BufferAttribute(weights, 4))
    geo.computeVertexNormals()
    const mesh = new T.SkinnedMesh(geo, brocade(color, hem, flow))
    mesh.bind(skeleton, new T.Matrix4())
    mesh.frustumCulled = false
    body.add(mesh)
  }
  const sphere = new T.SphereGeometry(1, 20, 14)
  function add(parent, geo, color, x = 0, y = 0, z = 0) {
    if (!materials.has(color))
      materials.set(
        color,
        new T.MeshPhongMaterial({ color, specular: color === trim ? 0xffe1a8 : 0x48414a, shininess: 32 })
      )
    const mesh = new T.Mesh(geo, materials.get(color))
    mesh.position.set(x, y, z)
    parent.add(mesh)
    return mesh
  }
  function oval(parent, x, y, z, w, h, d, c) {
    add(parent, sphere, c, x, y, z).scale.set(w, h, d)
  }
  function pipe(parent, points, r, c) {
    add(
      parent,
      new T.TubeGeometry(new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p))), 16, r, 6, false),
      c
    )
  }

  // The shorter inner layer stays around the legs as the outer coat fans out.
  for (const s of [-1, 1]) {
    const side = s < 0 ? 'Left' : 'Right'
    const leg = side + 'Leg',
      thigh = side + 'UpLeg'
    const at = (name, y, w, d) => {
      const p = joints[side + name].origin
      return [y, w, d, p.z, p.x]
    }
    const foot = side + 'Foot',
      ankle = joints[foot].origin
    const boot = (y, w, d, forward) => [y, w, d, ankle.z - forward, ankle.x + s * forward * 0.25]
    robe(
      [boot(0.023, 0.059, 0.142, 0.061), boot(0.034, 0.067, 0.15, 0.062), boot(0.053, 0.067, 0.15, 0.062)],
      0x412f27,
      0.007,
      0,
      0,
      foot
    )
    robe(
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
      [at('Foot', 0.128, 0.064, 0.083), at('Foot', 0.282, 0.071, 0.075), at('Leg', 0.45, 0.083, 0.087)],
      0x231f23,
      0.027,
      0.51,
      0,
      leg
    )
    robe(
      [
        at('Leg', 0.336, 0.075, 0.089),
        at('Leg', 0.56, 0.099, 0.105),
        at('UpLeg', 0.81, 0.11, 0.12),
        at('UpLeg', 0.977, 0.092, 0.099),
      ],
      ink,
      0.054,
      0.24,
      0,
      (v, y) => [leg, thigh, smoothstep(y, 0.441, 0.623)]
    )
  }
  robe(
    [
      [0.23, 0.211, 0.319, 0.027],
      [0.41, 0.195, 0.283, 0.028],
      [0.67, 0.176, 0.24, 0.01],
      [1.062, 0.155, 0.136, 0],
    ],
    0x152335,
    0.062,
    0.37,
    0.23
  )
  robe(
    [
      [0.198, 0.236, 0.302, 0.043],
      [0.49, 0.241, 0.305, 0.034],
      [0.76, 0.191, 0.216, 0.015],
      [1.061, 0.161, 0.133, 0],
    ],
    0x213c4a,
    0.063,
    0.92,
    0.62,
    'Hips',
    0.73
  )
  robe(
    [
      [0.267, 0.292, 0.33, 0.079],
      [0.433, 0.277, 0.319, 0.084],
      [0.684, 0.241, 0.226, 0.049],
      [0.926, 0.19, 0.158, 0.011],
      [1.11, 0.153, 0.117, 0],
    ],
    silk,
    0.082,
    0.98,
    0.93,
    'Hips',
    0.98
  )
  const torso = (v, y) =>
    y < 1.226
      ? ['Hips', 'Spine01', smoothstep(y, 1.082, 1.226)]
      : ['Spine01', 'Spine', smoothstep(y, 1.226, 1.398)]
  robe(
    [
      [1, 0.149, 0.118, 0],
      [1.12, 0.161, 0.135, 0],
      [1.245, 0.186, 0.139, -0.01],
      [1.352, 0.21, 0.141, -0.014],
      [1.439, 0.23, 0.12, 0.002],
      [1.493, 0.148, 0.098, 0.005],
      [1.52, 0.072, 0.064, 0.009],
    ],
    0x416478,
    0.056,
    0.38,
    0,
    torso
  )
  robe(
    [
      [1.001, 0.174, 0.146, 0.006],
      [1.049, 0.179, 0.152, 0.007],
      [1.09, 0.174, 0.148, 0.002],
      [1.121, 0.172, 0.14, 0],
    ],
    leather,
    0.016,
    0.93,
    0
  )
  for (const y of [1.022, 1.099])
    robe(
      [
        [y, 0.178, 0.152, 0.01],
        [y + 0.008, 0.178, 0.152, 0.01],
      ],
      trim,
      0.011,
      0,
      0
    )
  for (let i = -3; i <= 3; i++) {
    const a = i * 0.386
    const buckle = add(
      waist,
      new T.BoxGeometry(0.045, 0.051, 0.014),
      i === 0 ? trim : 0x705a42,
      sin(a) * 0.178,
      1.063,
      cos(a) * 0.154 + 0.011
    )
    buckle.rotation.y = a
  }
  oval(waist, 0, 1.063, 0.177, 0.022, 0.022, 0.009, 0x377e70)

  // The local origin is the mouth of the bag, fixed to the belt even when
  // the hips turn or the body crouches.
  const pouch = new T.Group()
  pouch.position.set(-0.19, 1.041, 0.176)
  pouch.rotation.y = -0.62
  waist.add(pouch)
  const cord = 0xb98948
  const bag = new T.LatheGeometry(
    [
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
    ].map(([r, y]) => new T.Vector2(r, y)),
    32
  )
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
    pipe(
      pouch,
      [
        [0.05 * side, -0.037, 0],
        [0.057 * side, 0.03, -0.045],
        [0.042 * side, 0.054, -0.105],
      ],
      0.007,
      leather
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
  for (const s of [-1, 1]) {
    const side = s < 0 ? 'Left' : 'Right',
      arm = side + 'Arm',
      forearm = side + 'ForeArm'
    const a = joints[arm].origin,
      b = joints[forearm].origin,
      c = joints[side + 'Hand'].origin
    const upper = b.clone().sub(a).normalize(),
      lower = c.clone().sub(b).normalize()
    function sleeveRow(t, w, d) {
      const p = t < 1 ? a.clone().lerp(b, t) : b.clone().lerp(c, t - 1)
      const axis = upper.clone().lerp(lower, smoothstep(t, 0.72, 1.2)).normalize()
      return [p.y, w, d, p.z, p.x, axis.x, axis.y, axis.z, t]
    }
    const sleeves = (v, y) =>
      y < b.y
        ? [forearm, arm, 0.48 * smoothstep(y, b.y - 0.072, b.y)]
        : y < a.y - 0.012
        ? [forearm, arm, 0.48 + 0.52 * smoothstep(y, b.y, b.y + 0.062)]
        : [arm, 'Spine', smoothstep(y, a.y - 0.012, a.y + 0.046)]
    robe(
      [sleeveRow(2.04, 0.065, 0.067), sleeveRow(1.59, 0.085, 0.093), sleeveRow(1.25, 0.082, 0.096)],
      ink,
      0.031,
      0.91,
      0,
      forearm
    )
    robe(
      [
        sleeveRow(1.72, 0.101, 0.126),
        sleeveRow(1.57, 0.109, 0.137),
        sleeveRow(1.19, 0.095, 0.115),
        sleeveRow(0.96, 0.102, 0.133),
        sleeveRow(0.53, 0.097, 0.114),
        sleeveRow(0.16, 0.108, 0.114),
        sleeveRow(-0.11, 0.079, 0.076),
        sleeveRow(-0.228, 0.025, 0.038),
      ],
      0x507e91,
      0.047,
      0.94,
      0.088,
      sleeves
    )
    robe(
      [sleeveRow(1.77, 0.106, 0.133), sleeveRow(1.68, 0.114, 0.144), sleeveRow(1.53, 0.115, 0.141)],
      ink,
      0.031,
      0.8,
      0.088,
      forearm
    )
    pipe(
      chest,
      [
        [s * 0.091, 1.501, 0.095],
        [s * 0.178, 1.436, 0.133],
        [s * 0.157, 1.391, 0.14],
        [s * 0.071, 1.335, 0.163],
      ],
      0.006,
      0x9daaa1
    )
  }
  robe(
    [
      [1.331, 0.229, 0.156, 0.009],
      [1.42, 0.266, 0.143, 0.013],
      [1.487, 0.171, 0.119, 0.01],
      [1.534, 0.091, 0.092, 0],
    ],
    ink,
    0.026,
    0.68,
    0,
    'Spine'
  )
  robe(
    [
      [1.488, 0.141, 0.114, 0.008],
      [1.53, 0.097, 0.099, 0.008],
      [1.605, 0.087, 0.093, 0],
    ],
    0x344854,
    0.016,
    0.94,
    0,
    'neck'
  )

  for (const s of [-1, 1]) {
    pipe(
      chest,
      [
        [0, 1.488, 0.113],
        [0.083 * s, 1.45, 0.144],
        [0.178 * s, 1.414, 0.124],
        [0.241 * s, 1.423, 0.071],
      ],
      0.005,
      trim
    )
    pipe(
      chest,
      [
        [0.018 * s, 1.376, 0.158],
        [0.113 * s, 1.383, 0.155],
        [0.194 * s, 1.412, 0.107],
      ],
      0.004,
      0x57716d
    )
  }
  const black = 0x141118
  oval(head, -0.005, 1.721, -0.015, 0.102, 0.127, 0.118, black)
  oval(head, -0.005, 1.837, 0.022, 0.065, 0.079, 0.069, black)
  for (let i = 0; i < 21; i++) {
    const a = (i * Math.PI) / 20,
      x = 0.098 * cos(a)
    pipe(
      head,
      [
        [x, 1.622, 0.002],
        [x, 1.739, 0.004 + 0.092 * sin(a)],
        [x * 0.54, 1.823, 0.062],
        [x * 0.23, 1.866, 0.052],
      ],
      0.008,
      i % 3 ? 0x15131a : 0x211f23
    )
  }
  for (let j = 0; j < 3; j++)
    oval(head, -0.004, 1.815 + j * 0.009, 0.023, 0.068, 0.009, 0.073, j === 1 ? 0x5d4931 : trim)
  pipe(
    head,
    [
      [-0.11, 1.813, 0.05],
      [0, 1.838, 0.048],
      [0.142, 1.887, 0.051],
    ],
    0.006,
    trim
  )
  oval(head, 0.139, 1.886, 0.051, 0.014, 0.014, 0.021, 0x517e74)

  joints.Head.bone.attach(head)
  joints.Hips.bone.attach(waist)
  joints.Spine.bone.attach(chest)

  function garments(t, turn, speed, lift, brake, dt, reset, dash, launch) {
    animate(t, turn, speed, lift, brake, dash, launch)
    pouch.rotation.x = -0.055 - 0.36 * speed + 0.049 * sin(t * 3.4)
    pouch.rotation.z = -0.076 + 0.09 * turn
    wind.value = speed
    fabric.update(dt, speed + 0.22 * dash, turn, lift, brake, reset)
  }
  return { garments, pouch }
}
