import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { abode, abodeRoof, chess, furnace, herb, kiln, nursery, pool, retreats } from './sky-crags.ts'
import { ground } from './valley.ts'
import type { WorldUniforms } from './scenery.ts'

const { sin, cos, PI } = Math
const rock = 0x948984,
  slate = 0x5d6261,
  bronze = 0xb58a4b,
  timber = 0x67341e,
  jade = 0x396761

// One opaque pass for the shell and furnishings. Light spilling from the
// entrance, the well and the lamps is evaluated in the chamber's local frame.
function caveMaterial(uniforms: WorldUniforms, common: string) {
  return new T.ShaderMaterial({
    uniforms,
    side: T.DoubleSide,
    vertexShader: `
      attribute vec4 pigment;
      varying vec4 tint;
      varying vec3 p,q,n;
      void main(){
        q=position;
        p=(modelMatrix*vec4(position,1.)).xyz;
        n=normal;
        tint=pigment;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader:
      common +
      `
      varying vec3 q,n;
      varying vec4 tint;
      uniform sampler2D stone, crevices, fractures;
      uniform vec3 rider;
      float falloff(vec3 v,float k){return 1./(1.+k*dot(v,v));}
      void main(){
        vec3 normal=normalize(n);
        if(dot(normal,p-cameraPosition)>0.) normal=-normal;
        vec3 axis=abs(normal);
        vec2 uv=axis.y>.70?q.xz:vec2(axis.x>axis.z?q.z:q.x,q.y);
        float grain=texture2D(stone,uv*.29).g;
        float patina=texture2D(stone,uv*.077).r;
        vec3 color=tint.rgb;
        float originX=p.x-q.x;
        bool room=abs(originX - ${abode.x.toFixed(1)})<1.;
        bool ruin=abs(originX - ${kiln.x.toFixed(1)})<1.;
        float scale=ruin?.76:1.;
        vec3 loc=q/scale;
        float damp=fbm(uv*.054)+.41*grain;
        if(tint.a<.5 || tint.a>3.5){
          vec2 crack=texture2D(crevices,uv*.27).rg-.5;
          normal=normalize(normal+vec3(crack.x,crack.y,crack.x)*.73);
          float moss=smoothstep(.63,1.08,damp+.37*normal.y-.06*patina);
          color=mix(color,vec3(.22,.31,.14),moss*.73);
          vec2 split=texture2D(fractures,uv*vec2(.034,.069)+.031*grain).ba;
          color*=(.14+.83*grain+.81*patina+.62*fbm(uv*.24))*(.46+.32*split.x+.56*split.y);
          if(room && tint.a<.5){
            float rim=smoothstep(4.,10.,length(vec2(q.x,q.y))) * smoothstep(-2.,5.,q.z);
            color*=mix(vec3(1.),vec3(.55,.67,.53),rim);
          }
        }else color*=.77+.57*grain+.23*patina;
        float gate=length(vec2(loc.x,loc.z-5.)*vec2(1.,.62));
        float roof=smoothstep(6.,8.,loc.y);
        float inside=(room?1.:ruin?.65:0.)*(1.-roof)*
          (1.-smoothstep(10.,13.,length(vec2(loc.x,loc.z+7.6))));
        inside=max(inside,(room||ruin?1.:0.)*(1.-smoothstep(2.,4.,gate))*(1.-smoothstep(2.,6.,loc.z)));
        float sky=.37+.21*normal.y+.43*max(dot(normal,sun),0.)+.23*max(dot(normal,vec3(-.5,.4,.75)),0.);
        vec3 light=lighting(vec3(sky))*(1.-inside*.85);
        float flicker=1.+.067*sin(time*5.1)+.035*sin(time*13.);
        vec3 amber=vec3(1.,.48,.14)*flicker;
        if(room||ruin){
          vec3 post=vec3(abs(loc.x),loc.yz)-vec3(3.25,1.56,6.7);
          light+=amber*(1.46*falloff(post,.78)+.82*falloff(vec3(abs(loc.x),loc.yz)-vec3(2.9,2.5,1.9),.68));
        }
        if(room){
          vec3 d=q-vec3(${pool.x},.25,${pool.z});
          float glint=fbm(q.xz*.12+q.y*.06+vec2(.022,-.03)*time);
          light+=vec3(.06,.50,.56)*falloff(d,.112)*(.57+glint)*(1.-roof);
          light+=amber*(1.41*falloff(q-vec3(5.,1.24,-6.),.44)+1.48*falloff(q-vec3(-6.3,1.8,-3.3),.51));
          light+=vec3(.23,.32,.31)*(1.-smoothstep(.8,2.0,length(d.xz+d.y*vec2(-.22,.09))))*(.49+.7*glint);
        }else if(ruin){
          light+=amber*.82*falloff(q-vec3(0.,1.2,-4.5),.6);
        }
        if(room && q.y<.1){
          float table=length((q.xz-vec2(6.2,-7.1))*vec2(.61,.5));
          light*=.44+.56*smoothstep(.72,1.29,table);
          light*=.52+.48*smoothstep(.83,1.19,length((q.xz-vec2(${pool.x},${pool.z}))/vec2(1.64,1.35)));
        }
        color*=light;
        if(tint.a>3.5){
          float reveal=1.-smoothstep(12.,29.,length(rider-vec3(${abode.x},${abode.y},${abode.z + 6})));
          float r=length(vec2(q.x*.91,q.y-1.4))+.56*grain-.12*sin(time*2.+q.y*3.);
          float edge=r-reveal*8.;
          if(edge<0.)discard;
          color*=.56;
          color+=vec3(.28,.73,.68)*smoothstep(.0,.06,reveal)*(1.-smoothstep(.03,.31,edge));
        }
        if(tint.a>1.5 && tint.a<3.5) color+=tint.rgb*(tint.a>2.5?.87:.43)*flicker;
        vec3 foot=p-rider;
        color*=1.-.66*exp(-dot(foot,foot)*3.);
        gl_FragColor=vec4(aerialPerspective(color,p),1.);
      }`,
  })
}

export function makeRetreats(scene: T.Scene, uniforms: WorldUniforms, common: string, mountain: T.Material) {
  const material = caveMaterial(uniforms, common)
  const batches: { group: T.Group; details: T.Group }[] = []
  const pieces: T.BufferGeometry[] = []
  const cube = new T.BoxGeometry().toNonIndexed()
  const pebble = new T.IcosahedronGeometry(1, 0)
  const boulder = new T.IcosahedronGeometry(1, 1)
  const color = new T.Color()
  let seed = 9317
  function rnd() {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  function paint(g: T.BufferGeometry, hex: number, kind = 1) {
    const geo = g.index ? g.toNonIndexed() : g
    const count = geo.attributes.position.count
    const rgba = new Float32Array(4 * count)
    color.setHex(hex, T.LinearSRGBColorSpace)
    for (let i = 0; i < count; i++) {
      color.toArray(rgba, i * 4)
      rgba[i * 4 + 3] = kind
    }
    geo.deleteAttribute('uv')
    geo.setAttribute('pigment', new T.BufferAttribute(rgba, 4))
    pieces.push(geo)
  }
  function batch(parent: T.Object3D, parts = pieces) {
    const mesh = new T.Mesh(mergeGeometries(parts), material)
    for (const p of parts) p.dispose()
    parts.length = 0
    parent.add(mesh)
    return mesh
  }
  function box(x: number, y: number, z: number, w: number, h: number, d: number, col: number, yaw = 0, kind = 1) {
    paint(cube.clone().scale(w, h, d).rotateY(yaw).translate(x, y, z), col, kind)
  }
  function pot(x: number, y: number, z: number, top: number, base: number, h: number, col: number, sides = 12, kind = 1) {
    paint(new T.CylinderGeometry(top, base, h, sides).translate(x, y, z), col, kind)
  }
  function loop(x: number, y: number, z: number, r: number, t: number, col: number, upright = false) {
    paint(new T.TorusGeometry(r, t, 5, 24).rotateX(upright ? 0 : PI / 2).translate(x, y, z), col)
  }
  function crag(x: number, y: number, z: number, w: number, h: number, d: number, col = rock, angle = 0) {
    const g = (w + d > 2 ? boulder : pebble).clone()
    const pos = g.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const a = pos.getX(i),
        b = pos.getY(i),
        c = pos.getZ(i)
      const k = 1 + 0.12 * sin(7 * a + 5 * b + 8 * c + x) + 0.09 * sin(6 * b + z)
      pos.setXYZ(i, a * k + 0.13 * b, Math.sign(b) * Math.pow(Math.abs(b), 0.68) * k, c * k)
    }
    g.scale(w, h, d).rotateY(angle).translate(x, y, z).computeVertexNormals()
    paint(g, col, 0)
  }
  // Each rosette is built as one set of curved, folded leaf blades.
  function tuft(x: number, y: number, z: number, r: number, hex: number, count = 13, glow = 0) {
    const points = []
    for (let i = 0; i < count; i++) {
      const a = i * 2.4 + x + z,
        ux = cos(a),
        uz = sin(a),
        length = r * (0.6 + rnd() * 0.6)
      const w = 0.096 * length,
        rise = (0.44 + rnd() * 0.8) * length,
        span = length - rise * 0.42
      const root = [x, y, z],
        tip = [x + ux * span, y + rise * 0.67, z + uz * span]
      const u = x + ux * span * 0.46,
        v = z + uz * span * 0.46
      const mid = [u, y + rise * 0.69, v],
        left = [u - uz * w, y + rise * 0.59, v + ux * w],
        right = [u + uz * w, y + rise * 0.59, v - ux * w]
      points.push(...root, ...left, ...mid, ...mid, ...left, ...tip, ...root, ...mid, ...right, ...right, ...mid, ...tip)
    }
    const g = new T.BufferGeometry()
    g.name = 'foliage'
    g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
    g.computeVertexNormals()
    paint(g, hex, glow || 1)
  }
  function lantern(x: number, y: number, z: number, s: number) {
    for (const [dy, w, h, col] of [
      [0.12, 0.84, 0.24, slate],
      [0.59, 0.42, 0.78, rock],
      [1.03, 0.86, 0.15, slate],
      [1.15, 0.72, 0.1, bronze],
      [1.54, 0.51, 0.74, 0xffb54b],
      [1.94, 0.91, 0.13, slate],
      [2.08, 0.69, 0.16, slate],
      [2.2, 0.47, 0.11, bronze],
    ])
      box(x, y + s * dy, z, w * s, h * s, w * s, col, 0, col === 0xffb54b ? 3 : 1)
    for (const i of [-1, 1])
      for (const j of [-1, 1]) box(x + i * 0.26 * s, y + s * 1.54, z + j * 0.26 * s, 0.064 * s, 0.77 * s, 0.064 * s, timber)
    pot(x, y + 2.35 * s, z, 0.03 * s, 0.155 * s, 0.27 * s, bronze, 6)
  }

  function crown(s: number) {
    const top = new T.PlaneGeometry(1, 1, 72, 7)
    const pos = top.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const a = (2 * PI * (i % 73)) / 72,
        j = Math.floor(i / 73)
      const r = [0, 0.48, 0.79, 1, 1.08, 1.14, 1.04, 0.79][j]
      const f = (sin(7 * a) + 0.6 * sin(12 * a)) * (j > 3 ? 0.049 : 0.012)
      const y = [-0.045, -0.045, -0.04, -0.06, -0.28, -1.6, -4, -9][j]
      pos.setXYZ(i, 16 * cos(a) * r * (1 + f), y + (j > 3 ? f * 4 : 0), 21 * sin(a) * r * (1 + f))
    }
    top.scale(s, s, s)
    top.computeVertexNormals()
    paint(top, slate, 0)
    for (let i = 0; i < 70; i++) {
      const a = i * 2.4,
        r = 1 + rnd() * 0.12
      crag(
        16.3 * s * r * cos(a),
        (-1.2 + rnd()) * s,
        21 * s * r * sin(a),
        (1.2 + rnd() * 2) * s,
        (0.75 + rnd() * (sin(a) > 0.62 ? 1 : 3.7)) * s,
        (1.1 + rnd()) * s,
        rock,
        -a
      )
    }
    for (let i = 0; i < 194; i++) {
      const a = i * 2.4,
        r = 0.8 + rnd() * 0.21
      if (sin(a) > 0.88) continue
      tuft(16 * s * r * cos(a), -0.08, 21 * s * r * sin(a), (0.25 + rnd() * 0.85) * s, i % 3 ? 0x73843d : 0x456832, 8)
    }
  }

  function chamber(ruin: boolean) {
    // The first rings run up the inside, fold over the skylight rim,
    // and descend the outside of the crag. Leave the southern seam open.
    const rows = [
      [10.7, -1],
      [10.6, 1],
      [11, 3.6],
      [10.5, 5.5],
      [8, 6.4],
      [5, 6.8],
      [2.65, 7.4],
      [2.8, 9.15],
      [6, 10.1],
      [11, 9.4],
      [13, 7.8],
      [15, 4.9],
      [16, -2],
    ]
    const g = new T.PlaneGeometry(1, 1, 70, rows.length - 1)
    const pos = g.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const j = Math.floor(i / 71),
        t = (i % 71) / 70
      const gap = j < 3 ? 0.26 : j === 3 ? 0.18 : j === 11 ? 0.19 : j === 12 ? 0.33 : 0
      const a = gap + (2 * PI - 2 * gap) * t
      const [radius, y] = rows[j]
      const hole = j >= 5 && j <= 8
      const f = 0.47 * sin(9 * a + j) + 0.24 * sin(21 * a) + 0.19 * sin(12 * a - j)
      const cut = ruin && j >= 4 && j < 11 ? Math.max(0, cos(a + 0.56)) : 0
      const r = (!ruin && j === 6 ? 0.01 : radius + f) + cut * (j < 9 ? 8 : 0)
      pos.setXYZ(i, sin(a) * r - (hole ? 1.3 : 0), y + f * (j < 5 ? 0.44 : 1.4) - cut * 3, cos(a) * r - 7.6 - (hole ? 1.8 : 0))
    }
    g.computeVertexNormals()
    paint(g, rock, 0)
    for (let i = 0; i < 69; i++) {
      const a = 0.38 + ((2 * PI - 0.76) * i) / 69,
        r = 10.97 + rnd() * 0.45
      crag(
        r * sin(a),
        0.1 + rnd() * 4.7,
        r * cos(a) - 7.6,
        1.2 + rnd() * 1.8,
        1 + rnd() * 2.45,
        1.1 + rnd() * 0.61,
        i % 2 ? rock : slate,
        -a
      )
      if (i % 3 === 1) crag(11 * sin(a), 7.3 + rnd() * 1.4, 11 * cos(a) - 7.6, 2.9, 1.4 + rnd() * 1.3, 2.32, slate, -a)
    }
    for (const side of [-1, 1]) {
      for (let i = 0; i < 13; i++) {
        const w = 1.3 + 2.5 * rnd(),
          u = 3.62 + w + rnd() * 1.9
        crag(side * u, 1.1 + rnd() * 3.8, 2.4 + rnd() * 2.6, w, 3.7 + rnd(), 2.7 + rnd(), i % 3 ? rock : slate)
      }
      box(side * 3.1, 2.1, 3.8, 1.05, 5.6, 5.3, slate)
      for (const z of [1.75, 6.14]) {
        box(side * 2.67, 2.2, z, 0.53, 4.5, 0.68, timber)
        for (const y of [0.25, 0.6, 3.68, 3.94]) box(side * 2.67, y, z, 0.61, 0.12, 0.78, bronze)
        box(side * 2.67, 2.1, z + 0.35, 0.073, 2.8, 0.03, bronze)
      }
      for (let i = 0; i < 8; i++) {
        crag(side * (6.55 + rnd() * 5.6), 0.2 + rnd(), 7 + rnd() * 1.2, 1.7, 1 + rnd() * 1.3, 1.18, slate)
        tuft(side * (4.6 + rnd() * 5.8), -0.05, 8.5 + rnd(), 1.36, 0x899a41)
      }
      for (let i = 0; i < 18; i++) {
        const x = side * (3.8 + rnd() * 7),
          z = 7.6 + rnd() * 0.48,
          h = 1 + rnd() * 3.5
        for (let j = 0; j < h * 4; j++)
          tuft(x + 0.13 * sin(j), 6.9 - j * 0.24, z - 0.05 * j, 0.37, i % 2 ? 0x537234 : 0x8c963d, 5)
      }
      lantern(side * 3.25, 0, 6.7, 1)
      lantern(side * 2.89, 0, 1.8, 0.86)
    }
    if (!ruin) {
      // A veil of stone dissolves from the centre as the owner approaches.
      const veil = new T.PlaneGeometry(10.3, 6.67, 19, 19)
      const pos = veil.attributes.position
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i),
          y = pos.getY(i)
        pos.setZ(i, 1.23 - 0.075 * x * x + 0.37 * sin(x * 3 + y) + 0.31 * cos(2 * y - 0.22 * x))
      }
      veil.computeVertexNormals()
      paint(veil.translate(0, 2.48, 7.7), slate, 4)
      crag(0, 6.3, 4.3, 5.55, 1.78, 3.6)
      crag(-2.6, 7.8, 3.4, 4.7, 1.53, 3.4, slate)
      box(0, 4.55, 3.7, 5.8, 0.55, 5.65, slate)
      for (const z of [1.75, 6.2]) {
        box(0, 4.27, z, 7.05, 0.47, 0.76, timber)
        for (const y of [4.09, 4.47]) box(0, y, z + 0.39, 7.16, 0.067, 0.09, bronze)
      }
      box(0, 4.43, 6.73, 1.22, 1.22, 0.25, jade, 0)
      loop(0, 4.43, 6.91, 0.49, 0.046, bronze, true)
      for (let i = 0; i < 8; i++) {
        const a = (i * PI) / 4
        paint(
          cube
            .clone()
            .scale(0.15, 0.22, 0.04)
            .rotateZ(a)
            .translate(-sin(a) * 0.3, 4.43 + cos(a) * 0.3, 6.92),
          bronze
        )
      }
    } else {
      crag(4.1, 5.2, 4.3, 3.9, 1.22, 2.9)
      paint(cube.clone().scale(4.38, 0.54, 0.64).rotateZ(-0.14).translate(1.85, 4.15, 6.16), timber)
    }
    for (let i = 0; i < 22; i++) {
      const z = 17.8 - i * 1.02
      for (const side of [-1, 1]) {
        const w = 1.53 + rnd() * 0.35
        box(
          side * (w * 0.5 + 0.024) + 0.27 * sin(z * 0.4),
          -0.093,
          z,
          w,
          0.21,
          0.94 + rnd() * 0.056,
          i % 3 ? 0x948776 : 0x80746b,
          0.023 * sin(i),
          1
        )
      }
      if (i < 11)
        for (let j = 0; j < 12; j++) {
          const x = (j % 2 ? 1 : -1) * (2 + rnd() * 7.2)
          tuft(x, -0.072, z + rnd(), 0.14 + rnd() * 0.43, j % 3 ? 0x718737 : 0x93a34a, 8)
        }
    }
  }

  function shelf(group: T.Group) {
    // Fine stonework across the chamber floor and its recessed vestibule.
    for (let i = 0; i < 15; i++) {
      const x = (i - 7) * 1.38
      for (let j = 0; j < 14; j++) {
        const z = 1.55 - j * 1.32
        if (Math.hypot(x, z + 7.6) > 10.4) continue
        box(x, -0.12, z, 1.355, 0.226, 1.299, (i + j) % 3 ? 0x736c63 : 0x635f57)
      }
    }
    // Use the mountain's world-space stone and moss across the overhang.
    const roof = new T.PlaneGeometry(68, 44, 68, 44).rotateX(-PI / 2).translate(0, 0, -18)
    const pos = roof.attributes.position
    for (let i = 0; i < pos.count; i++) pos.setY(i, abodeRoof(pos.getX(i), pos.getZ(i)))
    roof.computeVertexNormals()
    roof.setAttribute('lit', new T.BufferAttribute(new Float32Array(pos.count).fill(.36), 1))
    roof.setAttribute('flowerCover', new T.BufferAttribute(new Float32Array(pos.count), 1))
    group.add(new T.Mesh(roof, mountain))
    for (const side of [-1, 1]) {
      for (let i = 0; i < 19; i++) {
        const x = side * (11 + rnd() * 6), z = 5 - i * 1.21
        crag(x, 1.6, z, 3.7, 3 + 3 * rnd(), 3.3, slate, .38 * sin(i))
      }
      for (let i = 0; i < 22; i++) {
        const x = side * (9.1 + rnd() * 10), z = 6 + rnd() * 3.6
        crag(x, -.16, z, 1.2 + 1.9 * rnd(), .57 + 1.4 * rnd(), 1.31, slate, rnd())
        tuft(x, .03, z + 1.21, 1 + rnd(), i % 2 ? 0x607633 : 0x405627)
      }
    }
    for (let i = 0; i < 19; i++) {
      const z = 18.8 + i * 1.02
      const wear = T.MathUtils.smoothstep(i, 2, 19)
      for (const side of [-1, 1]) {
        if (wear > .73 && side === (i % 2 ? -1 : 1)) continue
        const w = 1.52 - wear * (.51 + .63 * rnd())
        box(.69 * sin((z - 17) * .26) + side * (w * .53 + .07 * rnd()), -.09, z + .13 * wear * rnd(),
          w, .2 + .015 * rnd(), .99 - .42 * wear * rnd(), i % 3 ? 0x867b67 : 0x766f61, .04 * sin(i) + .25 * wear * (rnd() - .5))
      }
    }
    for (let i = 0; i < 615; i++) {
      const a = i * 2.4,
        r = 0.22 + 0.9 * Math.sqrt(rnd())
      const x = 25 * r * sin(a),
        z = 22 + 18 * r * cos(a)
      if (Math.abs(x) < 3.1 || z < 8) continue
      tuft(x, -0.08, z, 0.13 + rnd() * 0.42, i % 4 ? 0x88963e : 0x526c2e, 7)
    }
    for (let i = 0; i < 5; i++) {
      const a = (i - 2) * 0.58,
        x = 15 * sin(a),
        z = 17.1 - 7 * cos(a)
      if (i === 2) continue
      box(x, 1.43, z, 0.066, 2.86, 0.066, timber)
      pot(x, 2.96, z, 0, 0.11, 0.38, bronze, 6)
      box(x + 0.42, 2.21, z, 0.76, 1.12, 0.026, i % 2 ? 0x913424 : jade)
      for (const y of [1.73, 2.7]) box(x + 0.42, y, z, 0.76, 0.037, 0.04, bronze)
      loop(x + 0.42, 2.2, z + 0.03, 0.22, 0.024, bronze, true)
    }
    box(18, 1.44, 22, 0.08, 2.9, 0.08, timber)
    box(18.43, 2.21, 22, 0.76, 1.12, 0.034, jade)
    loop(18.43, 2.2, 22.03, 0.22, 0.024, bronze, true)
    for (const [u, v] of [[-19, 9], [-28, 23], [-21, 37], [22, 12], [28, 28], [14, 41]]) {
      for (let i = 0; i < 8; i++) {
        const x = u + 5 * sin(i * 2.4), z = v + 3 * cos(i * 2.4)
        if (Math.hypot(x / 25, (z - 23) / 17) < 1) continue
        const y = ground(abode.x + x, abode.z + z) - abode.y
        crag(x, y - .26, z, .7 + rnd() * 1.45, .39 + rnd() * 1.25, 1.14, slate, .63)
        tuft(x + .7, y, z + .8, .85 + rnd(), 0x526935)
      }
    }
  }

  function study() {
    // A staggered partition hides the spring from the entrance.
    for (const [x, w] of [
      [-7.8, 4.9],
      [4.15, 11.9],
    ]) {
      box(x, 3, -8.8, w, 6.4, 0.63, slate, 0, 0)
      for (const y of [0.3, 3.32, 3.62]) box(x, y, -8.8, w, 0.17, 0.91, timber)
      for (let i = 0; i < w; i++) box(x - w / 2 + 0.21 + i, 1.79, -8.4, 0.095, 3, 0.11, timber)
    }
    for (const x of [-5.41, -1.79]) {
      box(x, 1.85, -8.8, 0.32, 3.7, 0.99, timber)
      for (const y of [0.22, 3.4]) box(x, y, -8.8, 0.41, 0.28, 1.08, bronze)
    }
    box(-3.6, 4.85, -8.8, 4.3, 2.86, 0.72, slate, 0, 0)
    box(-3.6, 3.28, -8.8, 4.6, 0.33, 1.02, timber)
    for (let i = 0; i < 8; i++) {
      const x = i * 0.57 - 0.81
      pot(x, 0.93, -7.82, 0.032, 0.049, 1.9, timber, 6)
      tuft(x, 1.22, -7.82, 0.86, 0x5e9253)
      tuft(x, 0.67, -7.82, 0.76, 0x73984b)
      tuft(x, 1.8, -7.82, 0.48, 0x709643)
    }
    box(1.13, 0.34, -7.81, 4.96, 0.62, 0.86, 0x754534)
    box(1.13, 0.64, -7.81, 5, 0.07, 0.92, bronze)
    // Books and rolled slips sit on the dry side, across from the pool.
    for (const x of [5, 7.55]) for (const z of [-8.7, -5.53]) box(x, 0.43, z, 0.17, 0.87, 0.17, timber)
    box(6.28, 0.9, -7.1, 3.27, 0.2, 3.8, timber)
    box(6.28, 1, -7.1, 3.31, 0.045, 3.84, bronze)
    box(5.6, 1.04, -7.3, 1.39, 0.017, 1.86, 0xffda92)
    for (let i = 0; i < 12; i++)
      for (let j = 0; j < 5; j++) box(5.03 + i * 0.104, 1.052, -8 + j * 0.31, 0.023, 0.006, rnd() * 0.26, 0x4c3824)
    for (const z of [-8.27, -6.34])
      paint(new T.CylinderGeometry(0.077, 0.077, 1.68, 10).rotateZ(PI / 2).translate(5.6, 1.09, z), 0xc3954f)
    for (let i = 0; i < 5; i++) box(6.85, 1.1 + 0.115 * i, -7.83, 1.05, 0.108, 0.67, i % 2 ? 0x9d814e : jade, 0.15 * i)
    lantern(5.1, 1.02, -5.78, 0.39)
    for (const x of [7.93, 8.51]) for (const z of [-9.2, -5.1, -7.1]) box(x, 1.5, z, 0.096, 3, 0.12, timber)
    for (let i = 0; i < 5; i++) {
      const y = 0.15 + i * 0.7
      box(8.23, y, -7.15, 0.96, 0.1, 4.36, timber)
      for (let j = 0; j < 12; j++) {
        const z = -8.91 + 0.315 * j,
          h = 0.3 + rnd() * 0.26
        if ((i + j) % 3) box(8.1, y + 0.05 + h / 2, z, 0.56, h, 0.28, j % 2 ? 0x9e5438 : jade)
        else pot(8.1, y + 0.05 + h / 2, z, 0.09, 0.136, h, 0xe1ae6e)
        box(7.8, y + 0.22, z, 0.034, 0.065, 0.26, bronze)
      }
    }
    for (let i = 0; i < 3; i++) {
      const r = 1 - 0.24 * i
      pot(3.04, 0.067 + i * 0.042, -7.18, r, r + 0.08, 0.093, i % 2 ? 0x905732 : 0xbc9655, 32)
      loop(3.04, 0.13 + i * 0.042, -7.18, r - 0.15, 0.025, bronze)
    }
    lantern(-6.4, 0, -3.35, 1.13)
    for (let j = 0; j < 8; j++) {
      const z = -5 + j * 0.42
      pot(-7, 0.49, z, 0.157, 0.184, 1.04, jade)
      pot(-7, 1, z, 0.12, 0.183, 0.23, bronze)
    }
    // A thumb-sized green bottle with a gold stopper.
    pot(5.5, 1.24, -8.62, 0.13, 0.21, 0.37, 0x36bd86, 12, 2)
    pot(5.5, 1.51, -8.62, 0.076, 0.08, 0.2, jade)
    loop(5.5, 1.58, -8.62, 0.086, 0.028, bronze)
  }

  function spring() {
    // A trail of wet paw prints, and the remains of the yellow bait fruit.
    for (let i = 0; i < 23; i++) {
      const z = -11.6 + i * 0.29,
        x = -3.62 + 0.37 * sin(i * 0.31) + 0.12 * (i % 2 ? 1 : -1)
      pot(x, 0.01, z, 0.075, 0.067, 0.008, 0x254646, 7)
      for (let j = -1; j <= 1; j++) pot(x + j * 0.052, 0.01, z - 0.1 + 0.015 * Math.abs(j), 0.022, 0.022, 0.008, 0x4e847c, 6)
    }
    paint(boulder.clone().scale(0.155, 0.126, 0.138).translate(-4.1, 0.12, -12.4), 0xf6b022, 2)
    tuft(-4.1, 0.22, -12.4, 0.125, 0x76a23e, 5)
    for (let i = 0; i < 6; i++) pot(-4.22 + 0.23 * sin(i), 0.02, -12 + 0.04 * i, 0.034, 0.03, 0.04, 0xf3c958, 5, 2)
    for (let i = 0; i < 44; i++) {
      const a = i * 2.4,
        r = 1.42 + 0.7 * (0.5 + 0.5 * cos(i * 17))
      if (sin(a) > 0.53) continue
      const x = pool.x + r * 1.12 * cos(a),
        z = pool.z + r * sin(a)
      tuft(x, 0.02, z, 0.58 + 0.33 * cos(i * 5), 0x639244, 11)
      tuft(x, 0.24, z, 0.21, 0xb0df9e, 7, 2)
    }
    for (let i = 0; i < 29; i++) {
      const a = (i * 2 * PI) / 29,
        x = pool.x + pool.rx * cos(a),
        z = pool.z + pool.rz * sin(a)
      const h = 0.19 + 0.12 * rnd()
      crag(x, 0, z, 0.25 + rnd() * 0.13, h, 0.22, i % 3 ? slate : rock, -a)
      if (i % 3) tuft(x, h * 0.39, z, 0.27 + 0.53 * rnd(), i % 2 ? 0x569656 : 0x3f826c)
      if (i % 5 === 2) tuft(x, h * 0.52, z, 0.38, 0xb188f1, 9, 2)
    }
    for (let i = 0; i < 33; i++) {
      const x = pool.x + sin(i * 2.4) * (2.15 + 3 * rnd()),
        z = -15.58 - rnd()
      crag(x, 0.5, z, 1.18, 0.51 + rnd() * 3, 1.02)
      tuft(x, 0.4, z + 1.1, 1.1, 0x608541)
    }
    // Mineral ribs surrounding a narrow, luminous fissure.
    for (let i = 0; i < 13; i++) {
      const x = pool.x + (i - 6) * 0.35
      const h = 1.22 + 1.57 * rnd() - Math.abs(i - 6) * 0.13
      crag(x, h * 0.5, -15.1 + rnd() * 0.36, 0.53, h * 0.67, 0.56, i % 3 ? 0x507f76 : 0x547967)
    }
    crag(pool.x, 1.54, -15.13, 1.15, 0.52, 1.04)
    for (let i = 0; i < 6; i++) {
      const a = i * 2.4,
        r = 0.53 + rnd() * 0.44
      const x = pool.x + cos(a) * r,
        z = pool.z + sin(a) * r * 0.68
      if (i % 2) tuft(x, 0.206, z, 0.23, 0xffc6ee, 8, 2)
      pot(x, 0.207, z, 0.14, 0.13, 0.021, jade, 10)
    }
  }

  function cauldron() {
    const { x, z } = furnace
    pot(x, 0.13, z, 1.76, 1.85, 0.35, slate, 8)
    for (let j = 0; j < 3; j++) {
      const a = (j * PI * 2) / 3
      pot(x + 0.71 * cos(a), 0.65, z + 0.71 * sin(a), 0.22, 0.14, 0.85, bronze, 6)
    }
    pot(x, 1, z, 1.16, 0.72, 0.54, jade, 18)
    pot(x, 1.53, z, 1.04, 1.16, 0.61, 0x325054, 18)
    for (const y of [0.84, 1.23, 1.63, 1.82]) loop(x, y, z, y < 1 ? 0.94 : 1.14, 0.072, bronze)
    for (const side of [-1, 1]) loop(x + 1.12 * side, 1.85, z, 0.39, 0.092, bronze, true)
    pot(x, 1.86, z, 0.91, 0.91, 0.04, 0xff5913, 20, 3)
    for (let i = 0; i < 18; i++) {
      const a = (i * PI) / 9
      box(x + 1.15 * sin(a), 1.42, z + 1.15 * cos(a), 0.17, 0.18, 0.05, bronze, a)
    }
    for (let i = 0; i < 43; i++) {
      const r = 0.87 * Math.sqrt(i / 43),
        a = i * 2.4
      paint(
        pebble
          .clone()
          .scale(0.18, 0.09, 0.16)
          .translate(x + sin(a) * r, 1.9, z + cos(a) * r),
        i % 4 ? 0x411a12 : 0xfe5a1d,
        i % 4 ? 1 : 2
      )
    }
    paint(new T.CylinderGeometry(0.23, 1.22, 0.53, 18).rotateZ(-1.12).translate(-2.53, 0.96, z - 1.9), jade)
    for (let i = 0; i < 18; i++) {
      const a = i * 0.39,
        r = 5.8 + rnd() * 1.62
      if (sin(a) > 0.61) continue
      crag(r * cos(a), 0, r * sin(a) - 5.2, 0.81, 0.43 + rnd(), 0.83)
      tuft(r * cos(a), 0.15, r * sin(a) - 4.4, 0.79, 0x85913e)
    }
  }

  function terrace() {
    const { x, z } = herb
    for (let i = 0; i < 4; i++) {
      const r = 1.52 - i * 0.12
      pot(x, 0.11 + i * 0.19, z, r, r + 0.09, 0.25, i === 2 ? bronze : slate, 8)
    }
    pot(x, 0.82, z, 1.06, 1.06, 0.05, 0x544032, 18)
    for (let i = 0; i < 13; i++) {
      const a = i * 2.4
      tuft(0.86 * cos(a), 0.81, z + 0.86 * sin(a), 0.47, 0x8e8643, 8)
    }
    tuft(x, 0.81, z, 1.32, 0xa58d49)
    for (const sign of [-1, 1]) {
      lantern(sign * 4, 0, -5.3, 0.92)
      for (let j = 0; j < 9; j++) {
        const k = j * 0.53
        crag(sign * (3.7 + k * 0.52), 0, -8 + k, 0.95, 0.39 + rnd(), 1.2)
        tuft(sign * (3.6 + k * 0.52), 0.42, -7 + k, 1.26, 0x5c802f)
      }
      for (let j = 0; j < 6; j++) {
        const sz = 0.5 + 0.33 * rnd()
        const u = sign * (2.51 + 3.16 * rnd()),
          v = -1.8 - j * 0.83
        tuft(u, 0, v, sz, 0x698331)
        tuft(u, 0.35, v, 0.43, 0xef9348, 10, 2)
      }
    }
    for (let i = 0; i < 8; i++) box(0.31 * sin(i), -0.11, i * 1.14, 2.34, 0.24, 1.084, 0x9c9187, 0.09 * cos(i))
  }

  function orchid() {
    tuft(0, 0, 0, 1.43, 0x6cdb76)
    for (let i = 0; i < 4; i++) {
      const a = i * 2.4,
        u = cos(a) * 0.48,
        v = sin(a) * 0.48,
        h = 1.94 - 0.29 * i
      pot(u, h / 2, v, 0.028, 0.052, h, 0x85cb4a, 6)
      for (let j = 0; j < 3; j++) {
        const b = 2 * j
        paint(
          boulder
            .clone()
            .scale(0.13, 0.26, 0.06)
            .rotateX(0.89)
            .rotateY(b)
            .translate(u + 0.21 * sin(b), 0.3 + j * 0.22, v + 0.21 * cos(b)),
          0x5c9533
        )
      }
      for (let j = 0; j < 12; j++) {
        const b = (j * PI) / 3 + 0.48 * i + (j > 5 ? 0.39 : 0)
        const d = j > 5 ? 0.15 : 0.29
        paint(
          boulder
            .clone()
            .scale(0.143, 0.24, 0.057)
            .rotateX(j > 5 ? 0.52 : 1.26)
            .rotateY(b)
            .translate(u + d * sin(b), h + (j > 5 ? 0.12 : 0), v + d * cos(b)),
          j > 5 ? 0xffb4fc : 0xab6dfb,
          2
        )
      }
      pot(u, h + 0.27, v, 0.074, 0.132, 0.12, 0xffd675, 7, 3)
    }
  }

  function gameBoard() {
    pot(0, 0.38, -4, 0.77, 0.88, 0.76, slate, 8)
    box(0, 0.86, -4, 2.23, 0.2, 2.23, 0xc49756)
    for (let i = -6; i <= 6; i++) {
      box(i * 0.15, 0.967, -4, 0.012, 0.008, 1.82, timber)
      box(0, 0.967, -4 + i * 0.15, 1.82, 0.008, 0.012, timber)
    }
    for (const sign of [-1, 1]) {
      pot(0, 0.24, -4 + sign * 1.82, 0.48, 0.4, 0.48, rock)
      for (let i = 0; i < 11; i++)
        pot(
          sign * (((5 * i) % 9) - 3) * 0.15,
          0.99,
          -4 + sign * (1 + ((i * 4) % 5)) * 0.15,
          0.067,
          0.07,
          0.051,
          sign > 0 ? 0xf4e8ca : 0x191712
        )
      lantern(sign * 4.3, 0, -5.4, 0.82)
    }
  }
  let flowers!: T.Mesh
  for (const site of [abode, ...retreats]) {
    const group = new T.Group()
    group.position.set(site.x, site.y, site.z)
    scene.add(group)
    if (site === abode) shelf(group)
    else crown(site.scale)
    if (site === abode || site === kiln) {
      const start = pieces.length
      chamber(site === kiln)
      if (site === kiln) for (let i = start; i < pieces.length; i++) pieces[i].scale(site.scale, site.scale, site.scale)
    }
    // Keep silhouettes and the visible entrance at full range. Tiny blades
    // share the nearby batch with furniture and leave the draw list together.
    const shell = pieces.splice(0)
    for (const g of shell) if (g.name === 'foliage') pieces.push(g)
    batch(group, shell.filter((g) => g.name !== 'foliage'))
    const details = new T.Group()
    group.add(details)
    batches.push({ group, details })
    if (site === abode) {
      study()
      spring()
      springWater(details, uniforms, common)
    } else if (site === chess) gameBoard()
    else if (site === kiln) cauldron()
    else terrace()
    batch(details)
    if (site === nursery) {
      orchid()
      flowers = batch(details)
      flowers.position.set(herb.x, 0.85, herb.z)
    }
  }
  let wateredAt = Infinity
  function flower(time: number) {
    wateredAt = time
  }
  function update(camera: T.Vector3, time: number) {
    for (const { group, details } of batches) {
      const distance = camera.distanceToSquared(group.position)
      details.visible = distance < 170 ** 2
      group.visible = distance < 910 ** 2
    }
    const f = T.MathUtils.smoothstep(time - wateredAt, 0, 2.8)
    flowers.visible = f > 0
    flowers.scale.set(0.09 + 0.91 * f, f, 0.09 + 0.91 * f)
    flowers.rotation.z = 0.042 * sin(time * 1.7)
  }
  return { flower, update }
}

// The spring sits above the lake. Give it its own ripples and a narrow
// falling thread of water, without a second reflection camera.
function springWater(parent: T.Group, uniforms: WorldUniforms, common: string) {
  const { x, z, rx, rz } = pool
  const basin = new T.CircleGeometry(1, 52)
    .rotateX(-PI / 2)
    .scale(rx, 1, rz)
    .translate(x, 0.19, z)
  const fall = new T.PlaneGeometry(0.49, 1.53, 8, 14)
  const v = fall.attributes.position
  for (let i = 0; i < v.count; i++) {
    const t = 1 - fall.attributes.uv.getY(i)
    v.setXYZ(i, x + v.getX(i) * (0.6 + t), 1.72 - 1.54 * t * t, z - 1.52 + 1.13 * t)
  }
  for (const g of [fall, basin]) {
    g.setAttribute('sheet', new T.BufferAttribute(new Float32Array(g.attributes.position.count).fill(+(g === fall)), 1))
  }
  const water = new T.Mesh(
    mergeGeometries([basin, fall]),
    new T.ShaderMaterial({
      uniforms,
      side: T.DoubleSide,
      transparent: true,
      vertexShader: `
      varying vec3 p;
      attribute float sheet;
      varying vec2 st;
      varying float falling;
      void main(){
        p=(modelMatrix*vec4(position,1.)).xyz;
        st=uv;
        falling=sheet;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
      fragmentShader:
        common +
        `
      varying vec2 st;
      varying float falling;
      void main(){
        vec2 q=st-.5;
        vec2 swirl=texture2D(noiseMap,q*.43+vec2(.015,-.05)*time).rg-.5;
        float d=length(q-vec2(0.,.18)+swirl*.037);
        float wave=sin(d*91.-time*6.)*.5+.5;
        float shimmer=fbm(q*.63+swirl*.07);
        vec3 c=mix(vec3(.04,.36,.37),vec3(.19,.92,.86),shimmer);
        c+=vec3(.51,.96,1.)*wave*(.12+.78*exp(-7.*d))+.48*pow(shimmer,5.);
        float a=.98;
        if(falling>.5){
          float f=fbm(vec2(st.x*.69,st.y*.083+time*.22));
          c=vec3(.67,.94,1.)*(.63+f);
          a=smoothstep(.2,.71,f)*(1.-smoothstep(.26,.51,abs(q.x+.11*swirl.x)));
        }
        gl_FragColor=vec4(c,a);
      }`,
    })
  )
  water.material.forceSinglePass = true
  parent.add(water)
  const dots = []
  for (let i = 0; i < 103; i++) dots.push(x + 2.42 * sin(i * 2.4), i * 0.073, z + 1.8 * cos(i * 2.4))
  const grains = new T.BufferGeometry()
  grains.setAttribute('position', new T.Float32BufferAttribute(dots, 3))
  const mist = new T.Points(
    grains,
    new T.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `
      uniform float time;
      varying float glow;
      void main(){
        float t=fract(position.y+.086*time);
        vec3 p=position;
        p.x+=.57*sin(position.y*12.+time);
        p.y=.21+3.12*t;
        vec4 v=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*v;
        gl_PointSize=clamp((28.+23.*sin(19.*position.y))/-v.z,1.,43.);
        glow=sin(3.14159*t)*smoothstep(.5,1.8,-v.z);
      }`,
      fragmentShader: `
      varying float glow;
      void main(){
        float r=length(gl_PointCoord-.5);
        gl_FragColor=vec4(.44,.98,.78,glow*(1.-smoothstep(.01,.45,r)));
      }`,
    })
  )
  parent.add(mist)
}
