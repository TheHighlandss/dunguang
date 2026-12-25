import type { WorldUniforms } from '../scenery.ts'
import * as T from 'three'
import { ancientTree, ground, noise } from '../valley.ts'
import { bankX, bankZ, boughTop } from '../ravine.ts'

// One tapered mesh for the roots, bole and forks. The canopy uses the
// same cutout texture as the other deciduous trees, in a single draw.
export function makeAncientTree(scene: T.Scene, uniforms: WorldUniforms, common: string, trees: T.Group, byStream = false) {
  let seed = byStream ? 763 : 4811
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const { x, z } = byStream ? { x: bankX(0, 25), z: bankZ(0, 25) } : ancientTree
  const base = ground(x, z)
  const root = new T.Group()
  root.position.set(x, base, z)
  scene.add(root)
  const point = (x: number, y: number, z: number) => new T.Vector3(x, y, z)
  const offset = (p: T.Vector3, a: number, r: number, h: number) => point(p.x + r * Math.cos(a), p.y + h, p.z + r * Math.sin(a))
  const vertices: number[] = [], uv: number[] = [], indices: number[] = []
  function limb(knots: T.Vector3[], radii: number[], sides: number) {
    const path = new T.CatmullRomCurve3(knots)
    const n = (knots.length - 1) * 4
    const { normals, binormals } = path.computeFrenetFrames(n, false)
    const length = path.getLength()
    const start = vertices.length / 3
    for (let i = 0; i <= n; i++) {
      const t = i / n
      const p = path.getPointAt(t)
      const j = Math.min(Math.floor(i / 4), radii.length - 2)
      const r = T.MathUtils.lerp(radii[j], radii[j + 1], i / 4 - j)
      for (let k = 0; k <= sides; k++) {
        const angle = 2 * Math.PI * k / sides + t * 0.41
        const w = r * (1 + 0.106 * Math.sin(angle * 5 + t * 2) + 0.11 * noise(k % sides, t * 5))
        const v = p.clone().addScaledVector(normals[i], w * Math.cos(angle))
          .addScaledVector(binormals[i], w * Math.sin(angle))
        vertices.push(v.x, v.y, v.z)
        uv.push((k / sides) * Math.ceil(radii[0] * 1.8), t * length * 0.27)
        if (i && k) {
          const b = start + i * (sides + 1) + k, a = b - sides - 1
          indices.push(a - 1, a, b, a - 1, b, b - 1)
        }
      }
    }
    return path
  }
  const bole = limb([
    point(0,-1.6,0), point(-0.8,4,0), point(0.4,11,1.1), point(2.4,17,0),
    point(-0.4,24,-1.5), point(-1,32,0), point(2.5,40,1.6), point(-1,49,0),
  ], [5.5,3.62,3.2,2.46,2.1,1.58,0.93,0.2], 26)
  for (let i = 0; i < 14; i++) {
    const a = i * 2.4, p = point(0,0,0)
    const tip = offset(p, a, 7 + random() * 6, -1)
    tip.y += ground(x + tip.x, z + tip.z) - base
    limb([point(-0.5,5 + random() * 4,0), offset(p,a,3.1,2.4), offset(p,a + 0.18,5.4,0.27), tip],
      [1.42,1.14,0.61,0.035], 9)
  }
  if (byStream) {
    // Work in the same metres as the rider surface, then express the knots
    // in the scaled trunk's coordinates to share its bark and wind passes.
    root.scale.set(1.45, 1.51, 1.45)
    const knot = (s: number, y: number, v: number) => point(
      (bankX(s, v) - x) / root.scale.x, (y - base) / root.scale.y, (bankZ(s, v) - z) / root.scale.z)
    const start = vertices.length / 3
    const span = 54, sides = 22
    for (let j = 0; j <= span; j++) {
      const v = j - 27
      const top = boughTop(v)
      const spread = 1 + Math.pow(v / 26, 4)
      for (let k = 0; k <= sides; k++) {
        const a = k * Math.PI * 2 / sides
        const s = 3.2 * spread * Math.sin(a) + .26 * Math.sin(.36 * v)
        const lower = Math.min(0, Math.cos(a) * 1.22 - 1)
        const y = top + lower * (2.5 + .35 * noise(k % sides, v * .27)) * spread
        const p = knot(s, y, v)
        vertices.push(p.x, p.y, p.z)
        uv.push(k * .34, j * .23)
        if (j && k) {
          const b = start + j * (sides + 1) + k, a = b - sides - 1
          indices.push(a - 1, b, a, a - 1, b - 1, b)
        }
      }
    }
    // Buttresses and fine aerial roots meet different points on the banks.
    for (const sign of [-1, 1]) {
      for (let j = 0; j < 7; j++) {
        const end = (j - 3) * 4
        limb([knot(0, 20, sign * 10), knot(end * .2, 16, sign * 15),
          knot(end * .54, 6, sign * 19), knot(end, 1.8, sign * 26), knot(end * 1.3, -.5, sign * 31)],
          [1.25,1.5,.95,.6,.08],9)
      }
    }
    for (let i = 0; i < 10; i++) {
      const sign = i % 2 ? -1 : 1
      const knots = Array.from({length: 10}, (_, j) => {
        const v = -25 + j * 5.6
        return knot(sign * (3.2 + .66 * Math.sin(i * 6 + j * 1.1)),
          boughTop(v) - 1.93 + Math.sin(j + i * 4.54) * 1.53, v)
      })
      limb(knots, knots.map((_, j) => .24 + .45 * Math.abs(noise(i,j))), 7)
    }
    for (let i = 0; i < 76; i++) {
      const v = (random() - .5) * 39, s = (i % 2 ? -1 : 1) * (1.7 + random())
      const y = boughTop(v) - 1.5
      const length = 2 + random() * (Math.abs(v) > 10 ? 9 : 4)
      limb([knot(s, y, v), knot(s - .3, y - length * .6, v + .18),
        knot(s, y - length, v + .45)], [.091,.059,.014], 4)
    }
  }
  const clusters = []
  for (let i = 0; i < 18; i++) {
    const a = 2.4 * i + random() * 0.37
    const start = bole.getPointAt(0.17 + i * 0.047)
    const reach = (26 + random() * 11) * (1 - 0.54 * Math.pow(i / 17, 2))
    const end = offset(start, a, reach, 10 + random() * 8)
    const branch = limb([start, offset(start,a - 0.33,reach * 0.28,6.1),
      offset(start,a + 0.13,reach * 0.56,7), offset(end,a,-reach * 0.16,-3.6), end],
      [1.7 - i * 0.063,1.02 - i * 0.032,0.76,0.45,0.09], 12)
    for (let j = 0; j < 6; j++) {
      const fork = branch.getPointAt(0.38 + j * 0.112)
      const dir = a + (j % 2 ? -1 : 1) * (0.5 + random() * 1.3)
      const tip = offset(fork, dir, 3.6 + random() * 6, 2.1 + random() * 5)
      const elbow = offset(fork, dir + 0.33, 3.2, 2.35)
      limb([fork, elbow, tip], [0.42,0.26,0.035], 7)
      clusters.push(tip)
      for (let k = 0; k < 2; k++) {
        const offshoot = offset(elbow, dir + (k ? -1.12 : 1.12), 4.1, 1.4 + random() * 3)
        limb([elbow, offshoot], [0.21,0.03], 5)
        clusters.push(offshoot)
      }
    }
  }
  const bark = new T.BufferGeometry()
  bark.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  bark.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  bark.setIndex(indices)
  bark.computeVertexNormals()
  const textures: Record<string, T.Texture> = {}
  trees.traverse((mesh) => {
    if (mesh instanceof T.Mesh) textures[mesh.material.name] = mesh.material.map
  })
  const wood = new T.ShaderMaterial({
    side: T.DoubleSide, uniforms: { ...uniforms, bark: { value: textures.bark } },
    vertexShader: `
      varying vec3 p, n;
      varying vec2 tc;
      void main(){
        p=(modelMatrix*vec4(position,1.)).xyz;
        n=normal; tc=uv;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader: common + `
      varying vec3 n;
      varying vec2 tc;
      uniform sampler2D bark;
      void main(){
        float ridge=fbm(tc*vec2(.51,.093));
        vec2 uv=tc+vec2(.072*ridge,0.);
        float grain=texture2D(bark,uv).g;
        float fibre=fbm(uv*vec2(2.2,.21));
        float barkLight=.62+.38*smoothstep(.22,.6,fibre);
        vec3 N=normalize(n);
        vec3 bump=normalize(N+cross(N,vec3(0.,1.,0.))*(fibre-.5)*1.7);
        float side=.52+.26*bump.y+.58*max(0.,dot(bump,sun));
        vec3 col=vec3(.43,.314,.23)*(.37+1.91*grain)*side*(.58+ridge)*barkLight;
        float moss=smoothstep(.41,.73,.57*ridge+.43*fibre+.29*N.y);
        col=mix(col,vec3(.21,.282,.106)*side*(.7+grain),moss*.72);
        ${byStream ? `
          float creases=texture2D(bark,uv*vec2(3.7,1.52)).g;
          float lichen=fbm(p.xz*.079+p.y*.034);
          float damp=smoothstep(.43,.68,lichen+.21*N.y-.085*ridge);
          col*=.84+.54*creases;
          col=mix(col,vec3(.174,.245,.081)*side*(.52+1.76*creases),.74*damp);
        ` : ''}
        gl_FragColor=vec4(haze(col,p),1.);
      }`,
  })
  root.add(new T.Mesh(bark,wood))
  const leaf = new T.ShaderMaterial({
    side: T.DoubleSide, uniforms: { ...uniforms, leaf: { value: textures.oak } },
    vertexShader: `
      varying vec3 p,tint;
      varying vec2 tc;
      uniform float time;
      void main(){
        tc=uv;
        vec3 v=(instanceMatrix*vec4(position,1.)).xyz;
        float wave=sin(v.x*.2+v.z*.133-time*1.73)+.45*sin(time*3.7+v.z*.68);
        v.xz+=vec2(.23,.12)*wave*uv.y;
        p=(modelMatrix*vec4(v,1.)).xyz;
        tint=instanceColor*(.78+.29*uv.y+.042*wave);
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader: common + `
      varying vec2 tc;
      varying vec3 tint;
      uniform sampler2D leaf;
      void main(){
        vec4 tex=texture2D(leaf,tc,-.33);
        if(tex.a<.37)discard;
        vec3 ray=normalize(p-cameraPosition);
        float through=pow(max(0.,dot(ray,sun)),6.)*(1.-weather.z)*(1.-weather.w);
        vec3 color=tint*(.29+1.53*tex.g)*vec3(.98,.89,.83);
        color+=vec3(.39,.28,.063)*through*tex.g;
        gl_FragColor=vec4(haze(color,p),1.);
      }`,
  })
  const density = byStream ? 29 : 62
  const leaves = new T.InstancedMesh(new T.PlaneGeometry(1,1), leaf, clusters.length * density)
  const dummy = new T.Object3D(), col = new T.Color()
  let i = 0
  for (const tip of clusters) {
    const green = random() * 0.45 + 0.009 * tip.y
    for (let j = 0; j < density; j++) {
      const a = random() * 2 * Math.PI
      const r = Math.sqrt(random()) * 6.4
      const h = (random() * 2 - 0.7) * Math.sqrt(42 - r * r) * 0.63
      dummy.position.copy(offset(tip, a, r, h))
      dummy.rotation.set(random() * 2.32 - 1.16, a, random() * 2.9 - 1.45, 'YXZ')
      const size = 3.08 + 3.1 * random()
      dummy.scale.set(size, size, 1)
      dummy.updateMatrix()
      leaves.setMatrixAt(i, dummy.matrix)
      const light = (0.77 + 0.091 * h + 0.25 * random()) * (0.72 + tip.y * 0.006)
      col.setRGB(0.105 + 0.58 * green * green, 0.292 + 0.46 * green, 0.139 + green * 0.108).multiplyScalar(light)
      leaves.setColorAt(i++, col)
    }
  }
  root.add(leaves)
  return (eye: T.Vector3) => {
    root.visible = Math.hypot(eye.x - x, eye.z - z) < 785
  }
}
