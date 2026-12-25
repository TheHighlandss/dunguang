import type { WorldUniforms } from '../scenery.ts'
import type { ChunkStream, Tile } from '../../core/chunks.ts'
import * as T from 'three'
import { cragPine } from './crag-pine.ts'
import { abode, abodeRoof, cragTrees, eastPeak, eastPeakCover } from '../sky-crags.ts'
import { world } from '../courtyard.ts'
import { gardenPathX, gardenPathWidth, maple as gardenMaple, terrace } from '../garden.ts'
import { spanAt, peakTrees, laneCenter, laneWidth, laneStart, laneEnd, teaHouse } from '../peaks.ts'
import { across, bankX, bankZ, stream, upstream, wooded, ravineTrail, clearRavineTrunks, registerRavineTrunk } from '../ravine.ts'
import { type Terrain, boundary, basinZ, cliff, courtyard, ground, halls, herbs, mainHall, nearBridge, noise, ancientTree, random, sun, gateTrees } from '../valley.ts'

// Both levels use the same crown, lighting and wind. The atlas stores leaf
// brightness in red, bark in green and local depth in blue for relighting.
const foliage = `
  uniform sampler2D diffuse;
  uniform bool bark;
  varying vec2 tc;
  varying float shade;
  vec2 surface(){
    vec4 texel=texture2D(diffuse,tc,-.36);
    if(texel.a<.41)discard;
    float value=texel.g*shade;
    return bark?vec2(0.,value):vec2(min(.99,.037+value*.86),0.);
  }`
const shading = `
  varying vec2 tc;
  varying float shade;
  attribute float _exposure;
  void lightCrown(){
    tc=uv;
    shade=_exposure;
  }`

type TreeModel = {
  geometry: T.BufferGeometry
  inputs: { diffuse: T.IUniform<T.Texture>, bark: T.IUniform<boolean> }
}[]

function bakeGrove(renderer: T.WebGLRenderer, trees: T.Group) {
  const tile = 384
  const pine = cragPine(trees.children[2])
  const species = [...trees.children, pine]
  const target = new T.WebGLRenderTarget(tile * 4, tile * species.length, {
    generateMipmaps: true,
    minFilter: T.LinearMipMapLinearFilter,
  })
  const camera = new T.OrthographicCamera(-0.65, 0.65, 1.04, -0.04, 0.1, 5)
  camera.position.z = 2
  const frame = new T.Scene()
  const oldClear = renderer.getClearColor(new T.Color()),
    alpha = renderer.getClearAlpha()
  renderer.setRenderTarget(target)
  renderer.setClearColor(0, 0)
  renderer.clear()
  renderer.autoClear = false
  const models = []
  for (const tree of species) {
    const parts: TreeModel = [],
      model = new T.Group()
    tree.traverse((part) => {
      if (!(part instanceof T.Mesh)) return
      const texture = part.material.map
      texture.colorSpace = T.NoColorSpace
      texture.anisotropy = 2
      const inputs = { diffuse: { value: texture }, bark: { value: part.material.name === 'bark' } }
      const mat = new T.ShaderMaterial({
        uniforms: inputs,
        side: T.DoubleSide,
        vertexShader:
          shading +
          `varying float depth;
          void main(){
          lightCrown();
          depth=.5+.75*(modelMatrix*vec4(position,1.)).z;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
        fragmentShader: foliage + `varying float depth; void main(){gl_FragColor=vec4(surface(),depth,1.);}`,
      })
      model.add(new T.Mesh(part.geometry, mat))
      parts.push({ geometry: part.geometry, inputs })
    })
    frame.add(model)
    for (let angle = 0; angle < 4; angle++) {
      model.rotation.y = (angle * Math.PI) / 2
      renderer.setViewport(angle * tile, models.length * tile, tile, tile)
      renderer.render(frame, camera)
    }
    frame.remove(model)
    for (const part of model.children as T.Mesh<T.BufferGeometry, T.Material>[]) part.material.dispose()
    models.push(parts)
  }
  renderer.setRenderTarget(null)
  renderer.setClearColor(oldClear, alpha)
  renderer.autoClear = true
  return { models, target, pine }
}

const placement = `
  attribute vec4 anchor, tint;
  uniform float time;
  varying vec3 p, foliageColor, crown;
  varying float detail;
  float angle(){return floor(fract(anchor.z*9.342)*4.);}
  float width(){return .81+.38*fract(anchor.z*.77);}
  void place(vec3 local,float closeUp){
    float breeze=sin(time*1.17+anchor.x*.16+anchor.z*.24);
    crown=local-vec3(0.,.56,0.);
    float gust=sin(time*2.6+anchor.z*.8+local.y*11.+local.x*4.);
    local.x+=(breeze*.014+gust*.005)*local.y*local.y;
    p=anchor.xyz+local*tint.w;
    float dist=length(cameraPosition-anchor.xyz-vec3(0.,tint.w*.55,0.));
    detail=closeUp*(1.-smoothstep(1.93,2.75,dist/tint.w));
    foliageColor=tint.rgb*(.63+.57*local.y);
    gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
  }`
const finish = `
  varying vec3 foliageColor, crown;
  varying float detail;
  uniform vec3 rider;
  void drawTree(vec2 light,vec3 branch,bool closeUp){
    float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.0058388))));
    if((grain<detail)!=closeUp)discard;
    // Fade out only foliage that would obstruct the chase camera.
    vec3 ray=p-cameraPosition;
    if(dot(ray,ray)<110.){
      vec3 target=rider+vec3(0.,1.,0.)-cameraPosition;
      float t=clamp(dot(target,ray)/max(dot(target,target),.01),0.,1.);
      if(length(ray-target*t)<1.+grain*.82)discard;
    }
    // Radial normals shape the crown. The baked leaf exposure breaks up
    // the silhouette into smaller sunlit and shaded clusters.
    float facing=dot(normalize(branch+vec3(.001,.095,0.)),sun);
    float lit=smoothstep(-.78,.75,facing+.47*branch.y);
    float direct=smoothstep(.49,.97,light.r);
    float backlit=pow(max(0.,dot(normalize(ray),sun)),6.);
    float clear=(1.-weather.w)*(1.-weather.z);
    vec3 shade=vec3(.69,.88,.93)+vec3(.61,.44,.21)*direct;
    vec3 warm=vec3(1.04,1.13,.98)+vec3(.93,.67,.31)*direct;
    vec3 col=light.r*foliageColor*mix(shade,warm,lit*clear);
    col+=light.g*vec3(.39,.283,.189)*(.69+.9*lit);
    col+=direct*vec3(.057,.049,.019)+light.r*vec3(.012,.035,.037);
    col+=vec3(.53,.246,.062)*light.r*direct*backlit*clear*(.54+.85*lit);
    gl_FragColor=vec4(haze(col,p),1.);
  }`

const maxTrees = 48

// Bound near geometry even when skimming dense forest. Each species draws
// two instanced batches (bark and leaves), reusing the same instance buffers.
function closeTrees(scene: T.Scene, models: TreeModel[], uniforms: WorldUniforms, common: string) {
  return models.map((parts) => {
    const attribute = () =>
      new T.InstancedBufferAttribute(new Float32Array(maxTrees * 4), 4).setUsage(T.DynamicDrawUsage)
    const anchor = attribute(),
      tint = attribute()
    const meshes = parts.map(({ geometry, inputs }) => {
      const geo = new T.InstancedBufferGeometry()
      geo.setIndex(geometry.index)
      for (const key of ['position', 'uv', '_exposure']) geo.setAttribute(key, geometry.attributes[key])
      geo.setAttribute('anchor', anchor)
      geo.setAttribute('tint', tint)
      const mat = new T.ShaderMaterial({
        uniforms: { ...uniforms, ...inputs },
        side: T.DoubleSide,
        vertexShader:
          placement +
          shading +
          `
          void main(){
            float a=angle()*1.570796;
            vec3 local=position;
            local.xz=mat2(cos(a),-sin(a),sin(a),cos(a))*local.xz*width();
            lightCrown();
            place(local,1.);
          }`,
        fragmentShader:
          common +
          foliage +
          finish +
          `
          void main(){drawTree(surface(),crown,true);}`,
      })
      const mesh = new T.Mesh(geo, mat)
      mesh.frustumCulled = false
      scene.add(mesh)
      return mesh
    })
    return { meshes, anchor, tint, count: 0 }
  })
}

// A folded, lobed leaf. All clusters share one mesh and the forest clock.
function fallingLeaves(scene: T.Scene, uniforms: WorldUniforms, anchors: number[]) {
  const geometry = new T.InstancedBufferGeometry()
  const outline = [
    [-0.03, -0.42],
    [-0.54, -0.55],
    [-0.43, -0.23],
    [-0.97, 0.07],
    [-0.57, 0.19],
    [-0.68, 0.66],
    [-0.24, 0.41],
    [0, 1.06],
    [0.24, 0.41],
    [0.68, 0.66],
    [0.57, 0.19],
    [0.97, 0.07],
    [0.43, -0.23],
    [0.54, -0.55],
    [0.03, -0.42],
  ]
  const vertices = [0, 0, 0.13]
  const faces = []
  for (const [i, [x, y]] of outline.entries()) {
    vertices.push(x, y, 0.1 * x * x - 0.11 * y * y)
    if (i) faces.push(0, i, i + 1)
  }
  vertices.push(-0.08, -0.96, -0.15)
  faces.push(0, outline.length, 1, 1, outline.length, outline.length + 1)
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geometry.setIndex(faces)
  // Negative phases are fallen leaves. Keep them in the flying leaf batch
  // and cluster them along the joints and shoulders of the flagstones.
  for (let i = 0; i < 490; i++) {
    const row = (i * 13) % 29
    const x = (i % 2 ? -1 : 1) * (1.7 + 1.42 * noise(i, 27))
    const z = cliff.z + 0.55 + row * 0.864 + 0.42 * noise(17, i)
    const paved = Math.abs(x) < 1.72 || (x > 0 && Math.abs(z - cliff.z - 5.55) < 0.92)
    anchors.push(x, ground(x, z) + (paved ? 0.067 : 0.012), z, -1.1 - noise(37, i))
  }
  geometry.setAttribute('origin', new T.InstancedBufferAttribute(new Float32Array(anchors), 4))
  geometry.instanceCount = anchors.length / 4
  const mat = new T.ShaderMaterial({
    uniforms,
    side: T.DoubleSide,
    vertexShader: `
      attribute vec4 origin;
      uniform vec3 heading,rider;
      uniform vec4 weather;
      uniform float time,speed;
      varying vec3 tint;
      mat2 spin(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
      void main(){
        float seed=origin.w;
        if(seed<0.){
          float d=distance(origin.xyz,cameraPosition);
          vec3 leaf=position.xzy*(.029+.052*fract(seed*35.))*(1.-smoothstep(18.,36.,d));
          leaf.xz=spin(seed*42.)*leaf.xz;
          tint=mix(vec3(.47,.104,.016),vec3(.96,.58,.1),fract(seed*63.));
          tint*=(.74+position.z+.15*position.y)*(1.-.66*weather.z-.29*weather.w);
          gl_Position=projectionMatrix*viewMatrix*vec4(origin.xyz+leaf,1.);
          return;
        }
        float age=fract(seed+time*(.086+.058*fract(seed*43.)));
        float a=seed*63.+time*1.46;
        vec3 p=origin.xyz+vec3(6.*age+1.16*sin(a),-11.*age+.29*sin(a*2.),1.6*cos(a*.73));
        vec3 delta=p-rider;
        float back=clamp(-dot(delta,heading),0.,23.);
        vec3 crosswind=delta+heading*back;
        float wake=smoothstep(4.,52.,speed)*(1.-smoothstep(2.,12.,length(crosswind)));
        a+=wake*(3.+back*.53);
        p+=wake*(vec3(1.6*sin(a),2.6+sin(1.6*a),cos(a))+crosswind*.47);
        float d=distance(p,cameraPosition);
        float size=(.064+.053*fract(75.*seed))*smoothstep(.0,.12,age)*(1.-smoothstep(.84,1.,age));
        size*=smoothstep(1.6,4.,d)*(1.-smoothstep(34.,79.,d));
        vec3 v=position*size*(1.+.71*wake);
        v.xy=spin(a*1.19)*v.xy;
        v.yz=spin(.71+sin(a*2.3))*v.yz;
        v.xz=spin(.77*a)*v.xz;
        tint=mix(vec3(.72,.111,.031),vec3(1.,.69,.15),fract(seed*21.))*(.85+.18*sin(a)+.2*position.y);
        if(origin.y>225.)tint=mix(vec3(.16,.34,.1),vec3(.71,.77,.26),fract(seed*43.));
        tint*=1.-.45*weather.z-.2*weather.w;
        gl_Position=projectionMatrix*viewMatrix*vec4(p+v,1.);
      }`,
    fragmentShader: `varying vec3 tint; void main(){gl_FragColor=vec4(tint,1.);}`,
  })
  const leaves = new T.Mesh(geometry, mat)
  leaves.frustumCulled = false
  scene.add(leaves)
}

export function plantForest(
  scene: T.Scene, uniforms: WorldUniforms, common: string, land: Terrain, renderer: T.WebGLRenderer,
  trees: T.Group, chunks: ChunkStream
) {
  const { models, target, pine } = bakeGrove(renderer, trees)
  const near = closeTrees(scene, models, uniforms, common)
  const mat = new T.ShaderMaterial({
    uniforms: { ...uniforms, foliage: { value: target.texture } },
    side: T.DoubleSide,
    vertexShader:
      placement +
      `
      attribute float nearby;
      varying vec2 tc;
      varying float visibility;
      void main(){
        vec3 dir=cameraPosition-anchor.xyz;
        float dist=length(dir);
        vec2 forward=normalize(dir.xz+vec2(.0001));
        vec2 right=vec2(forward.y,-forward.x);
        float y=uv.y*1.08-.04;
        float pitch=clamp(dir.y/max(dist,.1),0.,1.);
        vec2 base=right*position.x*1.3*width()-forward*(y-.41)*pitch*.79;
        tc=(vec2(angle(),anchor.w)+uv)/vec2(4.,${models.length}.);
        visibility=nearby<0.?1.-smoothstep(720.,1120.,dist):1.-smoothstep(480.,665.,dist);
        place(vec3(base.x,y,base.y),max(nearby,0.));
        // The detailed mesh completely replaces this card at close range.
        if(detail>=1. || visibility<=0.)gl_Position=vec4(2.,2.,2.,1.);
      }`,
    fragmentShader:
      common +
      finish +
      `
      uniform sampler2D foliage;
      varying vec2 tc;
      varying float visibility;
      void main(){
        vec4 s=texture2D(foliage,tc,-.46);
        if(s.a*visibility<.32)discard;
        vec3 sampleLight=s.rgb/max(.46,s.a);
        vec3 branch=crown+normalize(cameraPosition-p)*((sampleLight.b-.5)/.75);
        drawTree(sampleLight.rg,branch,false);
      }`,
  })
  const plane = new T.PlaneGeometry(1, 1)
  const groups = new Map<number, { anchors: number[], tints: number[] }>()
  // Shade the forest floor under each crown, offset away from the sun.
  const dimension = 1024
  const shadeField = new Uint8Array(dimension * dimension)
  function shadow(x: number, z: number, h: number) {
    const ix = Math.floor((0.5 + (x - h * sun.x * 0.68) / land.width) * dimension)
    const iy = Math.floor((0.5 - (z - basinZ - h * sun.z * 0.68) / land.width) * dimension)
    const r = Math.ceil(h * 0.59 * dimension / land.width)
    for (let b = -r; b <= r; b++)
      for (let a = -r; a <= r; a++) {
        const f = 1 - (a * a + b * b) / (r * r)
        if (f <= 0) continue
        const index = ix + a + (iy + b) * dimension
        shadeField[index] = Math.max(shadeField[index], Math.floor(f * f * 254))
      }
  }
  const cos = Math.cos(herbs.angle), sin = Math.sin(herbs.angle)
  function gardenApproach(x: number, z: number) {
    const dx = x - herbs.x, dz = z - herbs.z
    if (Math.abs(dx) > 116 || Math.abs(dz) > 116) return false
    const u = dx*cos - dz*sin, v = dx*sin + dz*cos
    if (dz > 7 && Math.abs(u) < 10 && dz < 46) return true
    return v > 17 && v < 101 && Math.abs(u - gardenPathX(v)) < gardenPathWidth(v) + 2.5
  }
  // Thin whole copses in the walking band. Keep the high forest on the
  // shoulders and a few tall trunks over the path, with no shrubs at eye level.
  clearRavineTrunks()
  function keepTree(x: number, z: number, height: number, seed: number) {
    if (gardenApproach(x,z)) return false
    const s = upstream(x,z)
    if (s < -207 || s > 280) return true
    const v = across(x,z), offset = v - stream(s)
    if (Math.abs(offset) > 110) return true
    const d = Math.abs(v - ravineTrail(s, Math.sign(offset) || 1))
    if (d < 4.6 || (Math.abs(s - 26) < 8 && Math.abs(offset) < 35)) return false
    if (d < 42) {
      const patch = noise(x*.075,z*.075)
      const keep = T.MathUtils.smoothstep(d, 4, 45)
      const minHeight = height < 6 ? .79 : height < 20 ? .52 : -.16
      if (noise(seed,73) + patch*.49 + keep*.87 < minHeight) return false
    }
    registerRavineTrunk(x, z, Math.max(.27, height*.027), height)
    return true
  }
  const onRunway = (x: number, z: number) => Math.abs(x) < 19 && z > cliff.z - 9 && z < cliff.z + 34
  const leaves = []
  for (let i = 0; i < 57; i++) {
    leaves.push(
      11 * noise(i, 1) - 3,
      cliff.y + 9 + noise(i, 2) * 2,
      cliff.z + 1 + 10 * noise(i, 3),
      0.5 + 0.5 * noise(i, 4)
    )
  }
  const palette = [0x203c39, 0x365546, 0x59633b, 0xbd752b, 0xffbf48, 0xfa8525, 0xd64217, 0x9d2414]
  const base = ground(ancientTree.x, ancientTree.z)
  for (let i = 0; i < 320; i++) {
    const r = random() * 32, angle = 2.4 * i
    const x = ancientTree.x + Math.sin(angle) * r, z = ancientTree.z + Math.cos(angle) * r
    leaves.push(x, base + 7 + random() * 13, z, random())
    shadow(x - 3, z + 4, 10 + random() * 14)
  }
  for (let i = 0; i < 315000; i++) {
    const inner = i < 144000
    const span = inner ? 1570 : land.width - 42
    const x = (random() - 0.5) * span,
      z = (random() - 0.5) * span + (inner ? 0 : basinZ)
    if (z > basinZ + land.width / 2 - 14) continue
    if (!inner && Math.abs(x) < 785 && Math.abs(z) < 785) continue
    const y = ground(x, z)
    const highRidge = x > -435 && x < 93 && z > -710 && z < -363
    const pass = z < -640 && z > -1230
    const wild = wooded(x, z)
    const treeLine = wild || (z < -1340 && (x > 90 || Math.abs(x - ancientTree.x) < 360)) ? 324
      : pass ? 272 + 43 * noise(x * .013, z * .016) : 221
    if (
      (Math.abs(x-abode.x)<37 && z>abode.z-27 && z<abode.z+55) ||
      y < 0.28 ||
      (!highRidge && y > treeLine) ||
      onRunway(x, z) ||
      courtyard(x, z, 2.3) ||
      nearBridge(x, z) || spanAt(x, z, 5) ||
      halls.some(([a, b, , s]) => Math.max(Math.abs(x - a), Math.abs(z - b)) < 11 * s + (highRidge ? 4 : 0))
    )
      continue
    const slope = Math.hypot(ground(x + 2, z) - ground(x - 2, z), ground(x, z + 2) - ground(x, z - 2)) * 0.25
    if (slope > 2.92 || random() < slope * 0.19) continue
    const s = upstream(x, z)
    const bank = Math.abs(across(x, z) - stream(s))
    if ((s > 195 && s < 380 && bank < (s > 269 ? 18 : 38)) || (wild && (bank < 22 || (Math.abs(s) < 52 && bank < 39)))) continue
    const patch = noise(x * 0.022, z * 0.022) + 0.52 * noise(x * 0.061, z * 0.061)
    const nearTemple = courtyard(x, z, 18)
    const autumn = x < -480 ? -0.38 : 0.06
    const russet = pass && y < 262 && patch > .04 && eastPeakCover(x, z) < .25
    const maple = !wild && (russet || (y < (highRidge ? 294 : 151) && (nearTemple || (z > -695 && patch + random() * .41 > autumn))))
    const n = maple ? Math.floor(3.9 + random() * 2.9 + patch * 1.6) : Math.floor(random() * 2.9)
    const color = new T.Color(palette[Math.min(7, Math.max(0, n))]).convertLinearToSRGB()
    const shade = land.lightAt(x, z)
    const h = (4.3 + random() * 9.7) * (wild ? 1.46 : highRidge ? 0.62 : nearTemple ? 0.72 : maple ? 1 : 1.08)
    if (maple && x * x + (z - basinZ) ** 2 < boundary * boundary && i % 9 === 0) {
      leaves.push(x - 2, y + h * 0.87, z, 0.5 + 0.5 * noise(i, 8))
    }
    const key = Math.floor(x / 130) + 24 * Math.floor(z / 130)
    if (!groups.has(key)) groups.set(key, { anchors: [], tints: [] })
    const group = groups.get(key)!
    const k = (maple ? .93 + .29 * shade : .83 + .45 * shade) * (.82 + .31 * random())
    const species = (maple || wild ? 0 : 2) + Math.floor(random() * 2)
    const exposed = !maple && (slope > .97 || y > 132) && species === 3
    // Filter after the seeded rolls, preserving the rest of the valley.
    if (keepTree(x,z,h,i)) {
      shadow(x,z,h)
      group.anchors.push(x, y - 0.5, z, exposed ? models.length - 1 : species)
      group.tints.push(color.r * k, color.g * k, color.b * k + (1 - shade) * .018, h)
    }
    if (random() < 0.72) {
      const u = x + random() * 9 - 4,
        v = z + random() * 9 - 4,
        g = ground(u, v)
      if (g > 0.2 && !onRunway(u, v) && !courtyard(u, v, 1.2)) {
        const brush = Math.floor(random() * 2), height = 2.45 + random() * 3.3
        if (keepTree(u,v,height,i+436)) {
          group.anchors.push(u, g - 0.64, v, brush)
          group.tints.push(0.168 * k, 0.228 * k, 0.109 * k, height)
        }
      }
    }
  }
  function plant(x: number, z: number, h: number, tint: number, species: number, base = ground(x, z)) {
    if (!keepTree(x,z,h,x+z)) return
    const key = Math.floor(x / 130) + 24 * Math.floor(z / 130)
    if (!groups.has(key)) groups.set(key, { anchors: [], tints: [] })
    const group = groups.get(key)!
    const color = new T.Color(tint).convertLinearToSRGB()
    group.anchors.push(x, base - 0.43, z, species)
    group.tints.push(color.r, color.g, color.b, h)
    shadow(x, z, h)
  }
  for (const [i, [x, back, h, tint]] of gateTrees.entries()) plant(x, cliff.z + back, h, tint, i % 2)
  cragTrees(plant, models.length - 1)
  // The mountain has its own evergreen treeline. Leave gaps in the canopy
  // along the exposed ribs, and an open approach to the stone path.
  const green = [0x33583b, 0x4b6d39, 0x647934, 0x305440, 0x638243, 0x376744]
  for (let i = 0; i < 4600; i++) {
    const a = i * 2.4, r = Math.sqrt(i / 4600)
    const x = eastPeak.x + eastPeak.rx * r * Math.cos(a) + 4 * noise(i, 36)
    const z = eastPeak.z + eastPeak.rz * r * Math.sin(a) + 4 * noise(24, i)
    const dx = x - abode.x, dz = z - abode.z
    if (Math.abs(dx) < 29 && dz > -30 && dz < 46) continue
    if (dz > 0 && dz < 83 && Math.abs(dx) < 12 + .08 * dz) continue
    const y = ground(x, z)
    const patch = noise(.032 * x, .035 * z)
    if (y < 172 || patch + .62 * noise(i, 64) > eastPeakCover(x, z) - .29) continue
    const grade = Math.hypot(ground(x + 1, z) - ground(x - 1, z), ground(x, z + 1) - ground(x, z - 1)) / 2
    if (grade > 2.6) {
      if (grade < 5 && patch < -.16 && i % 3 === 0)
        plant(x, z, 8 + 3 * noise(47, i), green[i % green.length], models.length - 1, y - 1.3)
      continue
    }
    const height = (15 + 6 * noise(58, i) - 2.1 * grade) * (y > 350 ? .72 : 1)
    const maple = y < 294 && noise(x * .024, z * .02) > .46
    const species = maple || i % 4 !== 0 ? i % 2 : models.length - 1
    plant(x, z, height, maple ? palette[3 + i % 4] : green[i % green.length], species, y)
  }
  for (let i = 0; i < 116; i++) {
    const u = 18 * noise(i, 4), v = -11 + 15 * noise(13, i)
    const x = abode.x + u, z = abode.z + v
    const base = abode.y + abodeRoof(u, v)
    if (base < ground(x, z) || base < abode.y + 6) continue
    const pine = i % 11 === 0
    plant(x, z, pine ? 9 + 3 * noise(i, 8) : 3 + 2 * noise(7, i), green[i % green.length],
      pine ? models.length - 1 : i % 2, base - .35)
  }
  for (let i = 0; i < 76; i++) {
    const dx = (i % 2 ? -1 : 1) * (14 + 6 * noise(23, i)), dz = 7.4 + 2.53 * noise(i, 41)
    plant(abode.x + dx, abode.z + dz, 2.8 + 1.8 * noise(9, i), green[i % green.length], i % 2)
  }
  for (const [dx, dz, h, tint, species] of [
    [-23, 7, 15, 0x385d40, 2], [-28, 22, 12, 0x6a8437, 0], [-24, 33, 11, 0xcc5219, 1],
    [22, 10, 16, 0x305739, 2], [27, 17, 11, 0xde7b22, 0], [29, 31, 14, 0x466433, 1],
    [-18, 39, 8, 0x566e39, 0], [19, 39, 9, 0x344f35, 2],
  ]) {
    const x = abode.x + dx, z = abode.z + dz
    plant(x, z, h, tint, species === 2 ? models.length - 1 : species)
    if (tint > 0xbb0000) leaves.push(x, ground(x, z) + h * .8, z, .6)
  }
  for (let i = 0; i < 310; i++) {
    const x = abode.x + (i % 2 ? 1 : -1) * (2.85 + 2.3 * noise(11, i))
    const z = abode.z + 21 + 13 * noise(i, 39)
    leaves.push(x, abode.y + .032, z, -1.2 - noise(i, 37))
  }
  for (let i=0; i<310; i++) {
    const z = laneStart + 3 + (laneEnd-laneStart-6) * i/310
    const x = laneCenter(z) + (i%3 ? -1 : 1) * (laneWidth(z)+1.15+2*(1+noise(i,8)))
    if ((i%3 && Math.abs(z-teaHouse.z) < 6.3) || noise(.18*z,i%3) < -.23) continue
    plant(x,z,1.5+.64*noise(9,i),[0x526322,0x817022,0x5d771b,0x943a1b][i%4],i%2)
  }
  for (let i = 1; i < 28; i++) {
    if (i === 13 || i === 14 || i === 15 || i === 16) continue
    const z = laneStart + (laneEnd - laneStart) * i / 28
    const side = i%2 ? -1 : 1
    const x = laneCenter(z) + side * (laneWidth(z) + 4.1 + 1.9 * Math.sin(i*2.5))
    const pine = i % 4 === 0
    plant(x, z, pine ? 11.7 : 7.6 + Math.sin(2*i)*1.8, pine ? 0x2f5142 : [0x9a311a,0xf59523,0xd04c19][i%3],
      pine ? models.length - 1 : i % 2)
  }
  // Tall broadleaf stands form a broken canopy. Keep the water open even
  // when the large, wind-blown crowns are shown at full detail.
  for (let i = 0; i < 370; i++) {
    const s = 296 * noise(72, i), v = 252 * noise(48, i)
    const x = bankX(s, v), z = bankZ(s, v)
    const height = i % 13 ? 24 + 12 * noise(i, 34) : 58 + 13 * noise(i, 17)
    if (!wooded(x, z) || ground(x,z) < 1 || Math.abs(v - stream(s)) < 26 + height * .62) continue
    plant(x, z, height, [0x405e39,0x627334,0x396148,0x658342,0x456a35][i % 5], i % 2)
  }
  // A high canopy at the outer edge of the walk gives shade without a
  // wall of foliage across the stream or through the stag's drinking spots.
  for (const side of [-1, 1]) {
    for (let i=0; i<19; i++) {
      const s = -156 + 18*i + 5*noise(i,side*104)
      if (Math.abs(s) < 35 || Math.abs(s-78) < 9) continue
      const v = ravineTrail(s,side) + side*(8+1.95*noise(i,59))
      const x=bankX(s,v), z=bankZ(s,v)
      if (ground(x,z) > 18) continue
      plant(x,z,24+7*noise(i,63),i%3 ? 0x667c39 : 0x43633a,i%2)
    }
  }
  // Short groves on the water side arch over the trail between open views.
  for (const s of [-151,-137,-123,-115,-94,-83,105,116,130,148,161]) {
    const side = s < 0 ? 1 : -1
    const v = ravineTrail(s,side) - side*(5.8+.75*noise(s,71))
    const x = bankX(s,v), z = bankZ(s,v)
    if (ground(x,z) > 1) plant(x,z,23+3*noise(s,17),s%2 ? 0x63813f : 0x486334,Math.abs(s%2))
  }
  shadow(bankX(0,25), bankZ(0,25), 87)
  // The narrow strips outside the paved court are deliberately excluded
  // from the scatter pass. Keep the approach and both mooring lines open.
  const p = new T.Vector3()
  for (const [x,z,base,h,tint,species] of [
    [gardenMaple.x,gardenMaple.z,terrace(3),11.3,0xed6324,0],
    [-17.9,2.7,terrace(1),6.6,0xbe2925,1], [-21.5,-12,2.8,13,0xce3e15,0],
    [17.6,6.6,.6,6.1,0xce3050,1], [16.4,-11.9,9,7.1,0x516139,2],
    [19.6,.1,3,8.7,0x48633e,1],[-20.7,13.3,.1,8,0x486345,2],
    [9.4,-18.3,4,11.6,0x365744,2],[-12,-19.1,4.2,12.1,0xf07824,1],
  ]) {
    world(herbs,p.set(x,base,z),p)
    plant(p.x,p.z,h,tint,species,p.y)
    if (species === 0) leaves.push(p.x,p.y+h*.8,p.z,.58)
  }
  for (const side of [-1, 1]) {
    world(mainHall, p.set(side * 21, 11.2, -4), p)
    plant(p.x, p.z, 16.2, side > 0 ? 0xec7820 : 0xd75613, side > 0 ? 1 : 0, p.y)
    // Skirt the narrower hall precinct and step down towards the quay.
    for (let i = 0; i < 72; i++) {
      const v = -55 + (i * 17 % 115) + noise(i, 5 * side) * 3
      const u = (v < 50 ? 46 : 31) + (i * 7 % 23) + noise(i, side) * 2
      world(mainHall, p.set(side * u, 0, v), p)
      plant(p.x, p.z, 16 + noise(i, 6 * side) * 6, palette[3 + i % 5], i % 2)
    }
    for (let i = 0; i < 36; i++) {
      const u = 60 + (i * 11 % 21) + noise(i, side) * 2
      const v = 48 + (i * 5 % 24) + 3 * noise(i, 4 * side)
      world(mainHall, p.set(side * u, 0, v), p)
      const height = 10.5 + 5 * noise(i, 8 * side)
      const pine = i % 5 === 0
      plant(p.x, p.z, height, pine ? 0x485734 : palette[3 + (i % 5)], pine ? 2 : i % 2)
    }
    for (let i = 0; i < 14; i++) {
      world(mainHall, p.set(side * (6 * i + 1), 0, -64 + noise(i, side) * 3), p)
      plant(p.x, p.z, 14 + noise(i, 2 * side) * 5, palette[(i + 3) % 8], i % 3)
    }
  }
  for (const [i, [site, x, z, height]] of peakTrees.entries()) {
    plant(site.x + x, site.z + z, height, palette[4 + i % 4], i % 2, site.y + .94)
  }
  fallingLeaves(scene, uniforms, leaves)
  const canopy = new T.DataTexture(shadeField, dimension, dimension, T.RedFormat)
  canopy.magFilter = canopy.minFilter = T.LinearFilter
  canopy.needsUpdate = true
  uniforms.canopy = { value: canopy }
  function patch(anchors: Float32Array, tints: Float32Array, distant: boolean) {
    const count = anchors.length / 4
    const sphere = new T.Sphere().setFromPoints(
      Array.from({ length: count }, (_, i) => new T.Vector3().fromArray(anchors, i * 4))
    )
    let tallest = 20
    for (let i = 3; i < tints.length; i += 4) tallest = Math.max(tallest, tints[i] * 1.15)
    sphere.radius += tallest
    function geometry() {
      const geo = new T.InstancedBufferGeometry()
      geo.setIndex(plane.index!.clone())
      for (const name of ['position', 'uv']) geo.setAttribute(name, plane.attributes[name].clone())
      geo.setAttribute('anchor', new T.InstancedBufferAttribute(anchors, 4))
      geo.setAttribute('tint', new T.InstancedBufferAttribute(tints, 4))
      const flags = new Float32Array(count)
      if (distant) flags.fill(-1)
      geo.setAttribute('nearby', new T.InstancedBufferAttribute(flags, 1))
      geo.instanceCount = count
      geo.boundingSphere = sphere
      return geo
    }
    return { sphere, geometry }
  }
  const patches: Tile[] = []
  for (const group of groups.values()) {
    const { sphere, geometry } = patch(new Float32Array(group.anchors), new Float32Array(group.tints), false)
    patches.push(chunks.add(mat, sphere.center, 665 + sphere.radius, geometry))
  }
  // Beyond the boundary only the atlas is needed. Keep these few distant
  // stands resident without entering the detailed-tree candidate list.
  function distantGrove(anchors: number[], tints: number[]) {
    const { geometry } = patch(new Float32Array(anchors), new Float32Array(tints), true)
    scene.add(new T.Mesh(geometry(), mat))
  }
  const frustum = new T.Frustum(), view = new T.Matrix4(), crown = new T.Sphere()
  const direction = new T.Vector3(), facing = new T.Vector3()
  type Candidate = {
    anchor: T.BufferAttribute
    tint: T.BufferAttribute
    flags: T.BufferAttribute
    index: number
    rank: number
  }
  const previous = new T.Vector3(Infinity, 0, 0),
    candidates: Candidate[] = [],
    selected: Candidate[] = []
  function cull(camera: T.PerspectiveCamera) {
    const eye = camera.position
    camera.getWorldDirection(direction)
    if (eye.distanceToSquared(previous) < 2.25 && direction.dot(facing) > 0.996) return
    facing.copy(direction)
    frustum.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    previous.copy(eye)
    for (const { flags, index } of selected) {
      flags.setX(index, 0)
      flags.needsUpdate = true
    }
    selected.length = candidates.length = 0
    for (const { mesh, gap } of patches) {
      if (gap + 665 > 50) continue
      const { anchor, tint, nearby } = mesh.geometry.attributes as Record<string, T.InstancedBufferAttribute>
      for (let i = 0; i < anchor.count; i++) {
        const h = tint.getW(i)
        const d2 =
          (eye.x - anchor.getX(i)) ** 2 +
          (eye.y - anchor.getY(i) - h * 0.55) ** 2 +
          (eye.z - anchor.getZ(i)) ** 2
        if (d2 >= (h * 2.75 + 1.5) ** 2) continue
        crown.center.set(anchor.getX(i), anchor.getY(i) + h * 0.5, anchor.getZ(i))
        crown.radius = h * 0.88 + 2
        if (frustum.intersectsSphere(crown))
          candidates.push({ anchor, tint, flags: nearby, index: i, rank: d2 / (h * h) })
      }
    }
    candidates.sort((a, b) => a.rank - b.rank)
    for (const group of near) group.count = 0
    const dense = wooded(eye.x, eye.z) || eastPeakCover(eye.x, eye.z) > .25
    for (const item of candidates.slice(0, dense ? 23 : maxTrees)) {
      const { anchor, tint, flags, index } = item
      const group = near[anchor.getW(index)]
      group.anchor.copyAt(group.count, anchor, index)
      group.tint.copyAt(group.count++, tint, index)
      flags.setX(index, 1)
      flags.needsUpdate = true
      selected.push(item)
    }
    for (const group of near) {
      group.anchor.needsUpdate = group.tint.needsUpdate = true
      for (const mesh of group.meshes) {
        mesh.visible = group.count > 0
        mesh.geometry.instanceCount = group.count
      }
    }
  }
  function dispose() {
    for (const part of pine.children) if (part instanceof T.Mesh) part.geometry.dispose()
    target.dispose()
    mat.dispose()
  }
  return { cull, dispose, distantGrove }
}
