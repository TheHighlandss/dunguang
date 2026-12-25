import type { WorldUniforms } from '../scenery.ts'
import type { ChunkStream, Tile } from '../../core/chunks.ts'
import * as T from 'three'
import { type Site, cliff, meadow, glade, gladeRadius, ancientTree, flowerPatch, ground, fieldPoint, noise } from '../valley.ts'
import { bankX, bankZ, bough, boughTop, ravineTrail, stream } from '../ravine.ts'

// One cutout atlas for several clusters of fine grass, wild chrysanthemums
// and seed heads. It is painted at load time, not redrawn when the wind blows.
function paintFlowers(random: () => number) {
  const canvas = document.createElement('canvas')
  canvas.width = 2048
  canvas.height = 512
  const ink = canvas.getContext('2d')!
  for (let kind = 0; kind < 4; kind++) {
    ink.save()
    ink.translate(512 * kind, 0)
    const n = kind === 0 ? 96 : 45
    for (let i = 0; i < n; i++) {
      const x = 78 + random() * 356,
        h = (0.16 + 0.84 * random()) * (kind === 0 ? 470 : 251),
        lean = (random() - 0.5) * 187
      ink.beginPath()
      ink.moveTo(x, 514)
      ink.quadraticCurveTo(x + lean * 0.21, 512 - h * 0.7, x + lean, 512 - h)
      ink.quadraticCurveTo(x + lean * 0.21 + 7, 512 - h * 0.7, x + 5 + random() * 9, 514)
      const grad = ink.createLinearGradient(x, 512, x, 512 - h)
      grad.addColorStop(0, '#313d1c')
      grad.addColorStop(1, ['#d1b65c', '#d7ca72', '#b4af49', '#85a454', '#adb850'][i % 5])
      ink.fillStyle = grad
      ink.fill()
    }
    for (let j = 0; j < (kind === 0 ? 0 : kind === 3 ? 3 : 6); j++) {
      const x = 47 + j * (kind === 3 ? 160 : 74) + random() * 36
      const y = j === 1 ? 70 : 88 + random() * 212,
        r = kind === 3 ? 36 + random() * 19 : 18 + random() * 16
      ink.strokeStyle = '#939343'
      ink.lineWidth = 4.4
      ink.beginPath()
      ink.moveTo(x * 0.69 + 80, 515)
      ink.quadraticCurveTo(x + 35, 320, x, y)
      ink.stroke()
      ink.save()
      ink.translate(x, y)
      if (kind === 3) {
        const grad = ink.createRadialGradient(0, 0, 0, 0, 0, r)
        grad.addColorStop(0, '#dbbd77')
        grad.addColorStop(0.77, '#fff9e4b0')
        grad.addColorStop(1, '#ffffea1c')
        ink.fillStyle = grad
        ink.beginPath()
        ink.arc(0, 0, r, 0, 7)
        ink.fill()
        for (let k = 0; k < 157; k++) {
          ink.rotate(2.4)
          const d = r * (0.53 + 0.47 * random())
          ink.strokeStyle = '#fff8dbb0'
          ink.lineWidth = 1.05
          ink.beginPath()
          ink.moveTo(0, 3)
          ink.lineTo(0, d)
          ink.stroke()
          ink.fillStyle = '#fffdf1ed'
          ink.beginPath()
          ink.ellipse(0, d, 2.76, 1.63, 0, 0, 7)
          ink.fill()
        }
      } else {
        ink.rotate(random() * 0.8 - 0.4)
        ink.scale(1, 0.51 + random() * 0.49)
        for (let k = 0; k < 18; k++) {
          ink.rotate(Math.PI / 9)
          ink.fillStyle = kind === 1 ? (k % 2 ? '#ffe58a' : '#ffbf22') : k % 2 ? '#fffdf4' : '#fff3d0'
          ink.beginPath()
          ink.ellipse(0, r * 0.62, r * 0.112, r * (0.43 + random() * 0.12), 0, 0, 7)
          ink.fill()
        }
        ink.beginPath()
        ink.arc(0, 0, r * 0.36, 0, 7)
        ink.fillStyle = kind === 1 ? '#c77c10' : '#efa823'
        ink.fill()
      }
      ink.restore()
    }
    ink.restore()
  }
  const texture = new T.CanvasTexture(canvas)
  texture.anisotropy = 4
  return texture
}

// Close to the gathering spot individual petals catch the light even from above.
// The rest of the plateau keeps its cheaper, camera-facing flower clusters.
function makeBlossoms(random: () => number, time: T.IUniform<number>, weather: T.IUniform<T.Vector4>) {
  const position: number[] = [],
    tint: number[] = [],
    indices = []
  function vertex(x: number, y: number, z: number, r: number, g: number, b: number) {
    position.push(x, y, z)
    tint.push(r, g, b)
  }
  for (let k = 0; k < 15; k++) {
    const a = (k * Math.PI * 2) / 15
    const i = position.length / 3
    const rise = 0.009 + 0.013 * random()
    for (const [r, w, h, light] of [
      [0.008, 0, 0, 0.62],
      [0.033, -0.008, 0.003, 0.94],
      [0.033, 0.008, 0.003, 0.88],
      [0.046, -0.005, rise, 1],
      [0.047, 0.005, rise, 1],
    ]) {
      vertex(
        r * Math.cos(a) - w * Math.sin(a),
        h,
        r * Math.sin(a) + w * Math.cos(a),
        light,
        light,
        light ** 1.6 * 0.95
      )
    }
    indices.push(i, i + 1, i + 2, i + 1, i + 2, i + 3, i + 2, i + 3, i + 4)
  }
  const center = position.length / 3
  vertex(0, 0.013, 0, 0.99, 0.76, 0.18)
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6
    vertex(0.016 * Math.sin(a), 0.001, 0.016 * Math.cos(a), 0.82, 0.48, 0.06)
    indices.push(center, center + i + 1, center + 1 + ((i + 1) % 12))
  }
  const base = position.length / 3
  for (const w of [-0.002, 0.002]) {
    vertex(w, 0, 0, 0.54, 0.56, 0.18)
    vertex(w, -0.85, 0, 0.19, 0.26, 0.08)
  }
  indices.push(base, base + 1, base + 2, base + 1, base + 2, base + 3)
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  g.setAttribute('tint', new T.Float32BufferAttribute(tint, 3))
  g.setIndex(indices)
  const mat = new T.ShaderMaterial({
    uniforms: { time, weather },
    side: T.DoubleSide,
    vertexShader: `
      uniform vec4 weather;
      uniform float time;
      attribute vec3 tint;
      varying vec3 petal;
      void main(){
        vec3 p=(instanceMatrix*vec4(position,1.)).xyz;
        float breeze=sin(.84*p.x+.42*p.z-time*1.67);
        p.x+=.046*breeze*smoothstep(-.79,0.,position.y);
        petal=tint*(.92+.14*breeze+.07*cos(p.z*16.))*(1.-weather.w*.23-weather.z*vec3(.58,.5,.26));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader: `
      varying vec3 petal;
      void main(){gl_FragColor=vec4(petal,1.);}`,
  })
  const flowers = new T.InstancedMesh(g, mat, 1800)
  const stem = new T.Object3D()
  for (let i = 0; i < flowers.count; i++) {
    const angle = random() * Math.PI * 2,
      r = 0.49 + random() * 4.6
    const x = flowerPatch.x + Math.sin(angle) * r,
      z = flowerPatch.z + Math.cos(angle) * r
    stem.position.set(x, ground(x, z) + 0.53 + random() * 0.32, z)
    stem.rotation.set((random() - 0.5) * 0.83, angle, (random() - 0.5) * 0.78)
    stem.scale.setScalar(0.85 + random() * 0.63)
    stem.updateMatrix()
    flowers.setMatrixAt(i, stem.matrix)
  }
  return flowers
}

export function makeMeadow(scene: T.Scene, { time, rider, weather }: WorldUniforms, chunks: ChunkStream) {
  let seed = 70231
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const p = new T.Vector3()
  const tile = 32
  function cover(site: Site, count: number, material: T.Material, cx = 0, cz = 0) {
    const anchors = [],
      details = []
    const field = site === glade
    const w = field ? tile / 2 : site.width, d = field ? tile / 2 : site.depth
    for (let i = 0; i < count; i++) {
      if (site === bough) {
        // A strip of sedges on either bank, with moss along the tree root.
        const s = cx + (random() - .5) * 66
        const v = stream(s) + (i % 2 ? 1 : -1) * (10 + random() * 22)
        const x = bankX(s, v), z = bankZ(s, v)
        const y = ground(x, z), patch = noise(.144 * x, .144 * z)
        if (y < .15 || y > 10 || patch < -.58) continue
        let h = (.47 + random() * .55) * (1 + .39 * patch)
        if (s >= -165 && s <= (i%2 ? 235 : 180)) {
          const path = Math.abs(v - ravineTrail(s, i%2 ? 1 : -1))
          const verge = Math.min(path, Math.abs(s-26))
          h *= .06 + .94*T.MathUtils.smoothstep(verge + patch*.3, .88, 2.3)
        }
        anchors.push(x, y - .17 * h, z, h)
        details.push(0, random(), patch, -2)
        continue
      }
      const x = cx + (random() - 0.5) * 2 * w,
        z = cz + (random() - 0.5) * 2 * d
      const patch = noise(0.144 * x, 0.144 * z)
      let kind = 0
      if (field) {
        const r = gladeRadius(x + glade.x, z + glade.z)
        if (r > 0.986 + patch * 0.025 || Math.hypot(x + glade.x - ancientTree.x, z + glade.z - ancientTree.z) < 5) continue
        const weight = random() + patch * 0.38 + noise(x * 0.04, z * 0.04) * 0.22
        kind = weight < 0.18 || r > 0.957 ? 0 : weight < 0.21 ? 1 : weight < 0.97 ? 2 : 3
      } else {
        const dockPath = Math.hypot(
          x - T.MathUtils.clamp(x, -38, -5),
          z + 17 + T.MathUtils.smoothstep(x, -28, -5) * 12
        )
        if (dockPath < 1.4 + patch * 0.61 || (Math.abs(x + 5) < 3 && z < -27) || Math.hypot(x, z - 16) < 3.91)
          continue
      }
      fieldPoint(x, z, p, site)
      const size = (0.64 + random() * 0.49) * (0.89 + 0.20 * noise(x * 0.12, z * 0.16)) * (kind === 0 ? 0.79 : 1)
      anchors.push(p.x, p.y - 0.055, p.z, size)
      details.push(kind, random(), patch, field ? i / count : -1)
    }
    if (site === bough && cx === 0) {
      for (let i = 0; i < 1200; i++) {
        const v = random() * 42 - 21, s = (i % 2 ? 1 : -1) * (1.53 + random() * .87)
        anchors.push(bankX(s, v), boughTop(v) - .23, bankZ(s, v), .41 + random() * .53)
        details.push(0, random(), .3 * noise(s, v), -2)
      }
    }
    // Continue the ferry meadow up to the path without changing the seed
    // used to plant the glade. Both banks share the existing grass draw.
    if (site === meadow) {
      const previous = seed
      for (let i = 0; i < 6100; i++) {
        const x = random() * 35 - 20, back = random() * 31, z = cliff.z + back
        const patch = noise(x * 0.45, back * 0.36)
        const edge = Math.min(Math.abs(x) - 1.78, Math.hypot(Math.min(0, x), back - 5.55) - 1.08)
        if (edge < 0.1 + patch * 0.32 || patch + random() < -0.22) continue
        const size = (0.26 + 0.44 * random() + 0.15 * patch) * (0.5 + 0.5 * T.MathUtils.smoothstep(edge, 0, 2))
        anchors.push(x, ground(x, z) - size * 0.17, z, size)
        details.push(0, random(), patch, -1)
      }
      seed = previous
    }
    if (!anchors.length) return
    // Keep the original seeded distribution. Crossing the valley must never
    // repeat the per-flower noise and terrain sampling on the flight thread.
    const cluster = new Float32Array(anchors), variant = new Float32Array(details)
    const sphere = new T.Sphere(new T.Vector3(site.x + cx, site.y, site.z + cz), Math.hypot(w, d) + 4)
    if (site === meadow) sphere.set(new T.Vector3(35, cliff.y, meadow.z), 70)
    if (site === bough) sphere.set(new T.Vector3(bankX(cx, stream(cx)), 8, bankZ(cx, stream(cx))), 87)
    function build() {
      const g = new T.InstancedBufferGeometry()
      g.setAttribute('position', new T.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, -0.5, 1, 0, 0.5, 1, 0], 3))
      g.setAttribute('cluster', new T.InstancedBufferAttribute(cluster, 4))
      g.setAttribute('variant', new T.InstancedBufferAttribute(variant, 4))
      g.setIndex([0, 1, 2, 2, 1, 3])
      g.instanceCount = cluster.length / 4
      g.boundingSphere = sphere
      return g
    }
    if (field) return chunks.add(material, sphere.center, sphere.radius + 207, build, { focus: rider.value })
    if (site === bough) return chunks.add(material, sphere.center, sphere.radius + 116, build)
    const mesh = new T.Mesh(build(), material)
    scene.add(mesh)
    return mesh
  }
  const m = new T.ShaderMaterial({
    uniforms: { time, rider, weather, atlas: { value: paintFlowers(random) } },
    side: T.DoubleSide,
    alphaToCoverage: true,
    vertexShader: `
      attribute vec4 cluster;
      uniform vec4 weather;
      attribute vec4 variant;
      uniform vec3 rider;
      uniform float time;
      varying vec2 coord;
      varying vec3 tint;
      varying float mist;
      void main(){
        vec3 p=cluster.xyz;
        float y=position.y;
        vec3 eye=cameraPosition-p;
        float dist=length(eye);
        vec3 side=normalize(vec3(eye.z,.001,-eye.x));
        vec3 above=normalize(cross(eye,side));
        vec3 up=mix(vec3(0.,1.,0.),above,.67*smoothstep(.26,.94,eye.y/dist));
        float gust=sin(p.x*.17+p.z*.065-time*1.56+sin(p.z*.28+time*.6));
        float wind=gust+.34*sin(time*2.7+p.x*.72-p.z*.43+variant.y);
        vec2 away=p.xz-rider.xz;
        vec2 bend=away*(1.-smoothstep(.0,.99,length(away)));
        float size=1.;
        if(variant.w < -1.5) {
          size=1.-smoothstep(69.,113.,dist);
          side*=1.14+.36*variant.y;
          up*=.87;
        }
        else if(variant.w>=0.){
          float reach=variant.w<.04?197.:(variant.w<.19?93.:46.);
          float fade=1.-smoothstep(reach*.71,reach,dist);
          size=(1.+1.18*smoothstep(26.,90.,dist))*fade;
        }
        p+=cluster.w*size*(position.x*side*1.28+y*up);
        p.xz+=(bend*.54+vec2(.095*wind,.032*wind))*y;
        coord=vec2((variant.x+position.x+.5)*.25,y);
        float light=.70+.135*variant.y+.188*variant.z+.054*wind;
        tint=vec3(1.,.998,.93)*light*mix(.47,1.26,sqrt(y));
        if(variant.w < -1.5){
          tint*=mix(vec3(.45,.8,.63),vec3(.96,1.03,.68),.5+.39*variant.z);
          mist=-1.;
        } else {
          mist=variant.w<0.?0.:smoothstep(29.,112.,dist);
        }
        tint*=vec3(1.)-weather.z*vec3(.62,.46,.29)-weather.w*vec3(.22,.13,.08);
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader: `
      uniform sampler2D atlas;
      varying vec2 coord;
      varying vec3 tint;
      varying float mist;
      void main(){
        vec4 c=texture2D(atlas,coord);
        // Tuck the edges of the grass clumps into sloped ground.
        if(mist<0.){
          float edge=abs(coord.x*8.-1.);
          c.a*=smoothstep(.015,.29,coord.y-.22*edge*edge);
        }
        if(c.a<.29)discard;
        vec3 color=mix(c.rgb*tint,vec3(.91,.89,.74)*tint,.92*max(0.,mist));
        gl_FragColor=vec4(color,smoothstep(.29,.73,c.a));
      }`,
  })
  const grass = cover(meadow, 15600, m) as T.Mesh
  // Each prefix of the scattered instances covers its entire tile. At
  // distance we can thin it without losing contiguous swathes of white.
  const flowers: Tile[] = []
  for (let i = -6; i <= 6; i++) {
    for (let j = -5; j <= 5; j++) {
      const mesh = cover(glade, 5600, m, ancientTree.x - glade.x + i * tile, ancientTree.z - glade.z + j * tile)
      if (mesh && 'gap' in mesh) flowers.push(mesh)
    }
  }
  const seeds = new T.BufferGeometry(),
    locations = []
  for (let i = 0; i < 4500; i++) {
    const a = random() * Math.PI * 2,
      r = 0.8 * Math.sqrt(random())
    const x = ancientTree.x + glade.width * r * Math.cos(a), z = ancientTree.z + glade.depth * r * Math.sin(a)
    p.set(x, ground(x,z), z)
    locations.push(p.x, p.y + random() * 3, p.z)
  }
  seeds.setAttribute('position', new T.Float32BufferAttribute(locations, 3))
  const drifting = new T.Points(
    seeds,
    new T.ShaderMaterial({
      uniforms: { time },
      transparent: true,
      depthWrite: false,
      vertexShader: `
      uniform float time; varying float fade;
      void main(){
        float f=fract(position.x*.71+position.z*.39+time*.105);
        vec3 p=position+vec3(7.*f, .25+1.56*f+.27*sin(time*1.3+position.z), sin(position.x+f*6.28));
        vec4 v=viewMatrix*vec4(p,1.);
        fade=sin(f*3.14)*(1.-smoothstep(12.,48.,-v.z));
        gl_Position=projectionMatrix*v;
        gl_PointSize=clamp(62./max(1.,-v.z),1.,18.);
      }`,
      fragmentShader: `
      varying float fade;
      void main(){
        vec2 q=gl_PointCoord-.5;
        float fan=exp(-22.*dot(q*vec2(.73,1.3),q*vec2(.73,1.3)));
        float tail=exp(-45.*abs(q.x+q.y*.42)) * step(0.,q.y);
        gl_FragColor=vec4(1.,.99,.91,(fan+tail)*fade);
      }`,
    })
  )
  scene.add(drifting)
  const blossoms = makeBlossoms(random, time, weather)
  scene.add(blossoms)
  for (let i = -5; i <= 3; i++) cover(bough, 4100, m, i * 66)
  return () => {
    blossoms.visible = Math.abs(rider.value.x - flowerPatch.x) < 22 && Math.abs(rider.value.z - flowerPatch.z) < 22 &&
      Math.abs(rider.value.y - glade.y) < 16
    grass.visible = rider.value.distanceToSquared(meadow) < 235 ** 2
    for (const { mesh, gap } of flowers) {
      if (gap >= 0) continue
      const g = mesh.geometry as T.InstancedBufferGeometry, d = gap + 197
      g.instanceCount = Math.min(g.attributes.cluster.count, d < 46 ? 5600 : d < 93 ? 1064 : 224)
    }
    drifting.visible = rider.value.distanceToSquared(glade) < 257 ** 2
  }
}
