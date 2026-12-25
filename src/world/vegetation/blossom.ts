import type { WorldUniforms } from '../scenery.ts'
import * as T from 'three'
import { beds, terrace } from '../garden.ts'

export function makeBlossoms(garden: T.Object3D, { time, rider, weather }: WorldUniforms) {
  const arrival = { value: -100 }
  const uniforms = { time, rider, arrival, weather }
  let seed = 271
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647

  // Each clump is one instance. Use separate batches for foliage and the less frequent flowers.
  const roots = [],
    flowers = [], leavesByBed: number[] = [], flowersByBed: number[] = []
  for (const bed of beds) {
    for (let i = 0; i < 64; i++) {
      const x = bed.x + ((i % 8) - 3.5) * 0.64 + (random() - 0.5) * 0.42
      const z = bed.z + (Math.floor(i / 8) - 3.5) * 0.59 + (random() - 0.5) * 0.35
      const h = 0.65 + 0.45 * random() + 0.045 * bed.kind
      const spin = 2 * Math.PI * random()
      roots.push(x, z, h, spin)
      const soil = terrace(bed.level) + .328
      leavesByBed.push(soil,bed.kind)
      if (random() < (bed.kind ? .42 : .07)) {
        flowers.push(x,z,h,spin)
        flowersByBed.push(soil,bed.kind)
      }
    }
  }

  function plant(anchors: number[], flowering: boolean) {
    const vertices = [],
      details = [],
      indices = []
    // Leaves and petals have a curved midrib and taper to the tip.
    function blade(a: number, radius: number, height: number, width: number, part: number) {
      const ca = Math.cos(a),
        sa = Math.sin(a)
      for (let j = 0; j <= 4; j++) {
        const t = j / 4,
          bulge = Math.sin(Math.PI * t)
        for (const side of [-1, 0, 1]) {
          const r = radius * (part ? t ** 0.88 : t ** 1.26)
          const w = side * width * bulge ** (part ? 0.46 : 0.67)
          const y = part
            ? 0.82 + height * t * t - 0.016 * bulge + Math.abs(w) * 0.32
            : height * (1.68 * t - 0.68 * t * t) + 0.145 * bulge - 0.4 * Math.abs(w)
          vertices.push(ca * r - sa * w, y, sa * r + ca * w)
          details.push(part, t, side)
          if (j > 0 && side !== -1) {
            const n = vertices.length / 3 - 1
            indices.push(n - 4, n - 1, n, n - 4, n, n - 3)
          }
        }
      }
    }
    if (flowering) {
      for (let i = 0; i < 12; i++) {
        const inner = i >= 7
        blade(
          (i * 2 * Math.PI) / (inner ? 5 : 7) + (inner ? 0.4 : 0),
          inner ? 0.11 : 0.19,
          inner ? 0.153 : 0.104,
          inner ? 0.057 : 0.078,
          1
        )
      }
      for (let i = 0; i < 5; i++) blade((i * 2 * Math.PI) / 5, 0.05, 0.074, 0.021, 2)
      for (let j = 0; j <= 5; j++) {
        const a = (j * 2 * Math.PI) / 5,
          n = vertices.length / 3
        for (const t of [0, 1]) {
          vertices.push(0.011 * Math.cos(a), 0.83 * t, 0.011 * Math.sin(a))
          details.push(0, t, 1)
        }
        if (j > 0) indices.push(n - 2, n - 1, n, n - 1, n + 1, n)
      }
    } else {
      for (let i = 0; i < 10; i++)
        blade(i * 2.4, 0.55 - i * 0.031, 0.23 + i * 0.051 + random() * 0.07, 0.07 + random() * 0.051, 0)
    }
    const g = new T.InstancedBufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
    g.setAttribute('leaf', new T.Float32BufferAttribute(details, 3))
    g.setAttribute('root', new T.InstancedBufferAttribute(new Float32Array(anchors), 4))
    g.setAttribute('plot', new T.InstancedBufferAttribute(new Float32Array(flowering ? flowersByBed : leavesByBed), 2))
    g.setIndex(indices)
    g.instanceCount = anchors.length / 4
    g.boundingSphere = new T.Sphere(new T.Vector3(), 29)
    const m = new T.ShaderMaterial({
      uniforms,
      side: T.DoubleSide,
      vertexShader: `
      uniform float time,arrival;
      uniform vec4 weather;
      attribute vec2 plot;
      uniform vec3 rider;
      attribute vec4 root;
      attribute vec3 leaf;
      varying vec3 tint;
      varying float tip,edge;
      void main(){
        vec3 base=vec3(root.x,plot.x,root.y);
        vec3 worldRoot=(modelMatrix*vec4(base,1.)).xyz;
        float d=distance(worldRoot,rider);
        float a=root.w;
        float sun=.5+.5*cos(a);
        float delay=distance(root.xy,vec2(0.,11.39))+.34*sin(a);
        float front=3.95*(time-arrival)-delay;
        float wave=smoothstep(-.6,1.5,front)*(1.-smoothstep(8.,19.,front));
        float open=max(1.-smoothstep(1.6,6.,d),wave);
        float light=exp(-abs(front-1.3)*.42);
        vec3 p=position;
        float t=leaf.y;
        tip=t;
        edge=leaf.z;
        if(leaf.x>.5) {
          float f=mix(.12+.32*sun,1.,open);
          p.xz*=f;
          p.y+=.126*t*(1.-f);
          vec3 petals=plot.y==1.?vec3(1.,.51,.09):plot.y==2.?vec3(.84,.32,.46):
            plot.y==3.?vec3(.64,.42,.88):vec3(.71,.88,.94);
          petals=mix(petals,vec3(.99,.95,.76),.27*sun);
          tint=mix(petals*.58,vec3(1.,.99,.93),t*.81)*(.70+.32*f)*(.96+.07*sin(position.x*45.+a));
          if(leaf.x>1.5) tint=vec3(1.,.62,.13);
          tint+=light*vec3(.22,.137,.051);
        }else {
          float hue=.48+.21*sin(root.y+root.x*.76+a)+.28*cos(plot.y*2.);
          vec3 high=mix(vec3(.22,.42,.26),vec3(.68,.76,.23),hue);
          p.xz*=.75+.26*cos(plot.y*1.25);
          p.y*=1.+.13*sin(2.*plot.y);
          float facing=cos(a+position.x*7.+position.z*3.);
          tint=mix(vec3(.042,.115,.095),high,t*(.67+.18*sun+.21*facing));
          tint+=vec3(1.,.81,.15)*t*(.155*light+.072*open);
        }
        tint*=vec3(1.,.97,.9)*(.93-.43*weather.z-.22*weather.w);
        if(plot.y==0.) tint+=vec3(.23,.51,.38)*t*t*weather.z*(.66+.3*sin(a+time));
        p.xz=mat2(cos(a),sin(a),-sin(a),cos(a))*p.xz;
        p.xz+=p.y*p.y*vec2(.074*sin(time*1.9+root.y+root.x*.6)+.08*cos(a),.053*sin(a+time*1.5));
        p.y*=root.z;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(base+p,1.);
      }`,
      fragmentShader: `
      varying vec3 tint;
      varying float tip,edge;
      void main(){
        float ridge=1.-smoothstep(.0,.078,abs(edge));
        float vein=sin((tip-abs(edge)*.132)*75.);
        gl_FragColor=vec4(tint*(1.-.11*edge+.039*vein+.092*ridge),1.);
      }`,
    })
    const clumps = new T.Mesh(g, m)
    // Beyond the garden, retain the outer whorl and skip the thin stems and inner leaves.
    const distantCount = (flowering ? 7 : 5) * 4 * 2 * 6
    clumps.onBeforeRender = () => {
      g.setDrawRange(
        0,
        rider.value.distanceToSquared(garden.position) > 59 * 59 ? distantCount : indices.length
      )
    }
    garden.add(clumps)
  }
  plant(roots, false)
  plant(flowers, true)

  const dust = new T.BufferGeometry()
  const seeds = []
  for (let i = 0; i < 270; i++) {
    const x = (i % 2 ? 1 : -1) * (1.28 + random() * 4.41)
    seeds.push(x, random() * 6.28, 4 + random() * 11)
  }
  dust.setAttribute('position', new T.Float32BufferAttribute(seeds, 3))
  const motes = new T.Points(
    dust,
    new T.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `
      uniform float time,arrival;
      varying float glow;
      void main(){
        float seed=position.y;
        float age=time-arrival-distance(position.xz,vec2(0.,11.39))*.25-seed*.083;
        float t=clamp(age,0.,5.);
        vec3 p=vec3(position.x+.42*sin(t*1.8+seed),1.18+t*(.27+.075*seed),position.z+.42*cos(seed+t));
        p.y+=1.36*(1.-smoothstep(6.,9.4,p.z));
        vec4 v=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*v;
        glow=smoothstep(0.,.6,t)*(1.-smoothstep(1.,5.,t))*(.72+.28*cos(seed+t*5.));
        gl_PointSize=clamp((41.+seed*6.)/max(1.,-v.z),2.,25.)*glow;
      }`,
      fragmentShader: `
      varying float glow;
      void main(){
        float r=length(gl_PointCoord-.5);
        gl_FragColor=vec4(vec3(1.,.79,.32)+.4*exp(-32.*r),glow*(.32*exp(-12.*r*r)+exp(-16.*r)));
      }`,
    })
  )
  garden.add(motes)
  // Two pairs of wings hinge along a narrow body, then drift out over the beds.
  const wings = new T.InstancedBufferGeometry()
  const xy = [],
    coords = []
  for (const side of [-1, 1]) {
    for (const front of [false, true]) {
      for (let i = 0; i < 14; i++) {
        for (const u of [-1, i, i + 1]) {
          const angle = (u * Math.PI) / 7
          const x = u < 0 ? 0 : (front ? 0.082 : 0.055) * (1 + Math.cos(angle))
          const z = u < 0 ? 0 : (front ? -0.52 : 0.69) * x + (front ? 0.063 : 0.051) * Math.sin(angle)
          xy.push(side * x, 0, z)
          coords.push(u < 0 ? 0 : 1, front ? 1 : 0)
        }
      }
    }
  }
  const origins = []
  for (let i = 0; i < 14; i++) {
    origins.push((i % 2 ? 1 : -1) * (1.64 + random() * 2.9), 4.5 + random() * 8, random() * 6.28)
  }
  wings.setAttribute('position', new T.Float32BufferAttribute(xy, 3))
  wings.setAttribute('uv', new T.Float32BufferAttribute(coords, 2))
  wings.setAttribute('origin', new T.InstancedBufferAttribute(new Float32Array(origins), 3))
  wings.instanceCount = origins.length / 3
  wings.boundingSphere = new T.Sphere(new T.Vector3(0, 2, 6), 14)
  const butterflies = new T.Mesh(
    wings,
    new T.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      vertexShader: `
      uniform float time,arrival;
      attribute vec3 origin;
      varying vec4 color;
      void main(){
        float a=origin.z;
        float t=clamp(time-arrival-.45-a*.27,0.,8.);
        float flap=.55+.94*sin(t*(34.+a)+a+uv.y*.12);
        float heading=1.13*sin(a+2.3*t);
        vec3 p=position*(.72+.23*sin(a));
        p.y=abs(p.x)*sin(flap);
        p.x*=cos(flap);
        p.xz=mat2(cos(heading),sin(heading),-sin(heading),cos(heading))*p.xz;
        p+=vec3(origin.x+.66*sin(t*1.86+a),1.24+.33*t+.62*(1.-exp(-t))+.18*sin(t*3.4+a),origin.y-t*.88+.53*cos(t*1.86+a));
        p.y+=1.36*(1.-smoothstep(6.,9.4,p.z))+1.36*(1.-smoothstep(-.3,2.8,p.z));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
        vec3 glow=origin.x<0.?vec3(.54,.96,1.):vec3(1.,.81,.31);
        color=vec4(mix(glow,vec3(1.,1.,.91),uv.x),smoothstep(0.,.4,t)*(1.-smoothstep(5.,8.,t)));
      }`,
      fragmentShader: `varying vec4 color; void main(){gl_FragColor=color;}`,
    })
  )
  garden.add(butterflies)
  return (t: number) => {
    arrival.value = t
  }
}
