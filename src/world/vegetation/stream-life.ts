import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { canopyBirds } from './canopy-birds.ts'
import { deerHerd } from './deer.ts'
import { furMaterial } from './fur.ts'
import { macaque } from './macaque.ts'
import { streamTrail } from './stream-trail.ts'
import { understory } from './understory.ts'
import { bankX, bankZ, cave, ravine, stream, upstream, across } from '../ravine.ts'
import { ground, noise } from '../valley.ts'

const shore = (s: number, v: number) => ground(bankX(s, v), bankZ(s, v))

// The bank and its inhabitants share the upstream/across axes with the bed.
// Only plant placement and terrain contact need to convert to world space.
export function streamLife(scene: T.Scene, trees: T.Group, granite: T.Texture, timeUniform: T.IUniform<number>) {
  const group = new T.Group()
  group.position.set(ravine.x, 0, ravine.z)
  group.rotation.y = ravine.angle
  scene.add(group)
  const table = new T.Group()
  table.position.set(cave.x, cave.y, cave.z)
  table.rotation.y = ravine.angle
  scene.add(table)
  const stone = new T.MeshLambertMaterial({map:granite,color:0x8e7968})
  function tier(x: number,y: number,z: number,r: number,h: number,material: T.Material) {
    const mesh = new T.Mesh(new T.CylinderGeometry(r,r*1.06,h,24),material)
    mesh.position.set(x,y,z)
    table.add(mesh)
  }
  tier(1.95,.39,0,.38,.78,stone)
  tier(1.95,.085,0,.57,.17,stone)
  tier(1.95,.82,0,1.08,.22,stone)
  const straw = new T.MeshLambertMaterial({map:granite,color:0xe2a968})
  for (const side of [-1,1]) {
    const mat = new T.Mesh(new T.SphereGeometry(.52,28,12),straw)
    mat.scale.y = .24
    mat.position.set(1.95,.08,1.74*side)
    table.add(mat)
  }
  const vessel = new T.LatheGeometry([[0,0],[.09,0],[.13,.12],[.12,.21],[.05,.28],
    [.05,.35],[.07,.37],[.07,.39],[.039,.39],[.039,.28]].map(([x,y])=>new T.Vector2(x,y)),20)
  const bottle = new T.Mesh(vessel, new T.MeshPhongMaterial({color:0x8ac8b2,shininess:60,side:T.DoubleSide}))
  bottle.position.set(1.79,.93,.32)
  table.add(bottle)
  const pelt = furMaterial()
  const herd = deerHerd(group, pelt)

  // A bent fruit tree reaches out over the second bend.
  const pose = new T.Object3D()
  const fork = new T.Group()
  const bend = 78, bank = stream(bend)+15
  fork.position.set(bend,shore(bend,bank),bank)
  group.add(fork)
  let foliage: T.Texture | undefined, bark: T.Texture | undefined
  trees.traverse(mesh => {
    if(mesh instanceof T.Mesh && mesh.material.name === 'bark') bark = mesh.material.map
    if(mesh instanceof T.Mesh && mesh.material.name === 'oak') foliage = mesh.material.map
  })
  const leaves = new T.MeshLambertMaterial({
    map:foliage, side:T.DoubleSide, alphaTest:.42,
  })
  leaves.onBeforeCompile = shader => {
    shader.uniforms.breeze = timeUniform
    shader.vertexShader = 'uniform float breeze;\n' + shader.vertexShader.replace('#include <begin_vertex>',`
      vec3 transformed = position;
      float gust = sin(breeze*1.72+dot(instanceMatrix[3].xz,vec2(.68,.31)));
      transformed.xz+=vec2(.048,.026)*gust*uv.y;
    `)
  }
  const spray = new T.InstancedMesh(new T.PlaneGeometry(),leaves,24*16)
  const fruit = new T.InstancedMesh(new T.SphereGeometry(1,12,8),new T.MeshLambertMaterial(),12*3)
  fruit.count = 0
  fork.add(spray,fruit)
  const branches: T.BufferGeometry[] = []
  function branch(path: T.Vector3[], w: number, end: number) {
    const curve = new T.CatmullRomCurve3(path)
    const tube = new T.TubeGeometry(curve, path.length * 2, 1, w > .16 ? 10 : 5)
    const {position, normal, uv} = tube.attributes
    for(let i=0;i<position.count;i++) {
      const t = uv.getX(i)
      const r = T.MathUtils.lerp(w,end,t) * (1+.095*noise(t*5,uv.getY(i)*8))
      position.setXYZ(i,position.getX(i)+(r-1)*normal.getX(i),position.getY(i)+(r-1)*normal.getY(i),
        position.getZ(i)+(r-1)*normal.getZ(i))
      uv.setXY(i,uv.getY(i),t*curve.getLength()*.38)
    }
    tube.computeVertexNormals()
    branches.push(tube)
  }
  const joint = new T.Vector3(0,3.1,-.59)
  branch([new T.Vector3(.1,-.7,0),new T.Vector3(-.31,1.04,.08),joint,
    new T.Vector3(.29,4.9,-.8),new T.Vector3(.26,6.5,-1.8)],.63,.15)
  branch([joint,new T.Vector3(.08,3.85,-2.3),new T.Vector3(-.08,4.35,-3.69),
    new T.Vector3(0,4.49,-4.91),new T.Vector3(-.17,4.45,-5.69),new T.Vector3(-.39,4.62,-6.57)],.32,.037)
  branch([new T.Vector3(-.02,4.39,-4.41),new T.Vector3(.13,4.535,-5.05),
    new T.Vector3(.31,4.42,-5.36),new T.Vector3(.84,4.66,-6.3)],.18,.021)
  for(let i=0; i<7; i++) {
    const x = Math.cos(i*2.4), z = Math.sin(i*2.4)
    branch([new T.Vector3(-.3,1.48,.1),new T.Vector3(x*.56,.26,z*.63),
      new T.Vector3(x*1.24,.06,z*1.27),new T.Vector3(x*2.26,-.74,z*2.55)],.21,.018)
  }
  for(let i=0;i<24;i++){
    const a = i*2.4, r = 1.4+1.7*(1+noise(i,67))
    const x = Math.sin(a)*r, z = -1.63+Math.cos(a)*r
    const y = 8.05+.86*noise(i,3)-.39*r + (z < -3.5 ? 1.37 : 0)
    const level = (i%4)*.63
    const origin = new T.Vector3(.14*level,3.1+level,-.59-.14*level)
    const node = new T.Vector3(x*.77,y-.36-.55*noise(i,13),z*.82)
    const base = new T.Vector3(x*.43,3.72+level+.37*noise(i,1),z*.39-.4)
    branch([origin,base,node,new T.Vector3(x,y,z)],.119,.009)
    for(let j=0;j<16;j++){
      const k = i*16+j
      pose.position.set(x+noise(k,12)*1.37,y+noise(k,6)*.95,z+noise(k,18)*1.49)
      pose.rotation.set(noise(k,5),k*2.4,noise(k,41))
      pose.scale.setScalar(1.43+.76*noise(k,87))
      pose.updateMatrix()
      spray.setMatrixAt(k,pose.matrix)
      spray.setColorAt(k,new T.Color(0x739646).multiplyScalar(.72+.37*noise(k,67)))
    }
    if(i%2 && z > -4) for(let j=0;j<3;j++){
      const u=x+.28*j, h=y-.61-.18*j
      branch([new T.Vector3(x,y,z),new T.Vector3(u,h,z)],.013,.006)
      pose.position.set(u,h,z)
      pose.scale.set(.091,.103,.091)
      pose.updateMatrix()
      fruit.setMatrixAt(fruit.count,pose.matrix)
      fruit.setColorAt(fruit.count++,new T.Color(j?0xc44013:0xe98926))
    }
  }
  fork.add(new T.Mesh(mergeGeometries(branches),new T.MeshLambertMaterial({ map:bark, color:0x8d765c })))
  const monkey = macaque(fork, pelt)

  const banks = new T.Group()
  banks.position.copy(group.position)
  banks.quaternion.copy(group.quaternion)
  scene.add(banks)
  const trail = streamTrail(banks, granite)
  const plants = understory(group, timeUniform)
  const birds = canopyBirds(group)
  function update(player: T.Vector3, time: number, speed: number, camera: T.Camera, mirror: T.Camera | null) {
    table.visible=player.distanceToSquared(table.position)<80**2
    const rangeSquared = player.distanceToSquared(group.position)
    trail.update(time, rangeSquared)
    group.visible = rangeSquared < 270**2
    if (!group.visible) return
    const s = upstream(player.x,player.z), v = across(player.x,player.z)
    plants(camera,mirror)
    herd(s,v,player.y,time,speed)
    fork.visible = (s-bend)**2+(v-bank)**2+player.y**2 < 181**2
    if (fork.visible) monkey(time, T.MathUtils.clamp((bend-s)*.13,-1,1))
    birds(time, speed>25 && player.y>34 && player.y<122 && s*s+v*v < 89**2)
  }
  return { update, callFireflies: trail.call }
}
