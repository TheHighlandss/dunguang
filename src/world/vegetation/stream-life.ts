import * as T from 'three'
import { bankX, bankZ, cave, caveS, ravine, spring, stream } from '../ravine.ts'
import { ground, noise } from '../valley.ts'

const shore = (s: number, v: number) => ground(bankX(s, v), bankZ(s, v))
const { smoothstep } = T.MathUtils

// The bank and its inhabitants share the upstream/across axes with the bed.
// Batch the small shapes by moving part, including spots, petals and leaves.
export function streamLife(scene: T.Scene, flock: T.Group, trees: T.Group, granite: T.Texture) {
  const group = new T.Group()
  group.position.set(ravine.x, 0, ravine.z)
  group.rotation.y = ravine.angle
  scene.add(group)
  const skin = new T.MeshLambertMaterial({ color: 0xffffff })
  const oval = new T.SphereGeometry(1, 10, 7)
  const pose = new T.Object3D()
  const shapes: { matrix: T.Matrix4, tint: number }[] = []
  function form(tint: number, x: number, y: number, z: number, w: number, h: number, d: number,
    pitch = 0, yaw = 0, roll = 0) {
    pose.position.set(x,y,z)
    pose.rotation.set(pitch,yaw,roll,'YXZ')
    pose.scale.set(w,h,d)
    pose.updateMatrix()
    shapes.push({matrix: pose.matrix.clone(), tint})
  }
  function part(parent: T.Object3D) {
    const mesh = new T.InstancedMesh(oval, skin, shapes.length)
    shapes.forEach(({matrix, tint},i) => {
      mesh.setMatrixAt(i, matrix)
      mesh.setColorAt(i, new T.Color(tint))
    })
    shapes.length = 0
    parent.add(mesh)
    return mesh
  }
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
  function deer(s: number, v: number, size: number, coat: number) {
    const body = new T.Group()
    const cream = 0xffe8bc, chestnut = 0x6a351d, dark = 0x211915
    body.scale.setScalar(size)
    group.add(body)
    form(coat,0,.92,0,.202,.255,.572)
    form(cream,0,.793,-.04,.167,.151,.398)
    form(cream,0,.98,-.476,.121,.143,.099)
    form(chestnut,0,1.073,-.563,.038,.104,.059,.44)
    for (const side of [-1,1]) {
      form(coat,.086*side,.868,-.35,.119,.273,.187,.21)
      form(coat,.085*side,.854,.355,.107,.227,.146,-.18)
      for (let i=0;i<23;i++) {
        const z = -.43 + i%8 * .113 + noise(i,4)*.03
        const y = .926 + Math.floor(i/8)*.065 + .018*noise(6,i)
        const x = Math.sqrt(Math.max(0, 1 - (z/.572)**2 - ((y-.92)/.255)**2)) * .202
        form(cream,x*side,y,z,.009,.015,.023)
      }
    }
    part(body)
    form(coat,0,.22,.107,.116,.341,.118,.48)
    form(cream,0,.24,.196,.071,.241,.049,.5)
    form(coat,0,.501,.235,.124,.135,.154,.33)
    form(0xbe8149,0,.461,.36,.084,.083,.122,.3)
    form(dark,0,.428,.465,.064,.043,.04)
    for (const side of [-1,1]) {
      form(coat,side*.124,.622,.17,.059,.143,.045,-.41,0,-side*.71)
      form(cream,side*.128,.63,.195,.04,.104,.022,-.41,0,-side*.71)
      form(dark,side*.096,.518,.304,.025,.025,.028)
    }
    const head = part(body)
    head.position.set(0,1.02,.358)
    const legs = [-1,1].flatMap(end => [-1,1].map(side => {
      form(coat,0,-.175,.036,.054,.214,.063,-.22*end)
      form(0x92502a,0,-.525,0,.029,.225,.034,.115*end)
      form(dark,0,-.745,.022,.038,.051,.066)
      const leg = part(body)
      leg.position.set(.124*side,.776,.343*end)
      return leg
    }))
    let alert = -100
    return (player: T.Vector3, time: number, speed: number) => {
      const distance = Math.hypot(player.x-bankX(s,v), player.z-bankZ(s,v), player.y-2)
      body.visible = distance < 134
      if (!body.visible) return
      if (distance < (speed > 12 ? 23 : 7) && time-alert > 12) alert = time
      const t = time-alert
      const run = smoothstep(t,.15,.68) * (1-smoothstep(t,2.2,3))
      const away = smoothstep(t,.26,2.92) - smoothstep(t,7,13)
      const u = s - away*7, w = v - away*24
      body.position.set(u,shore(u,w)+run*.25*Math.abs(Math.sin(t*8)),w)
      body.rotation.y = -.4 + 3.35*(smoothstep(t,.16,.57)-smoothstep(t,6.5,7.4))
      const peering = Math.max(1-smoothstep(distance,18,36),1-smoothstep(t,2,7))
      head.rotation.x = .12+(1-peering)*smoothstep(Math.sin(time*.63+s),-.45,.56)*1.98
      head.rotation.y = .36*Math.sin(1.2*time+s)
      const stride = run*.68 + .34*(smoothstep(t,7,8)-smoothstep(t,12,13))
      legs.forEach((leg,i)=>leg.rotation.x=stride*Math.sin(t*(t<4?13:7)+(i<2?0:Math.PI)+i%2*.68))
    }
  }
  const herd = [deer(-34,-14.5,1.13,0xb86834),deer(-31,-14.9,.81,0xc17838),deer(130,-73,1.12,0xe4dece)]

  // A bent fruit tree reaches out over the second bend.
  const fork = new T.Group()
  const bend = 78, bank = stream(bend)+15
  fork.position.set(bend,shore(bend,bank),bank)
  group.add(fork)
  let foliage: T.Texture | undefined
  trees.traverse(mesh => {
    if(mesh instanceof T.Mesh && mesh.material.name === 'oak') foliage = mesh.material.map
  })
  const spray = new T.InstancedMesh(new T.PlaneGeometry(),new T.MeshLambertMaterial({
    map:foliage, side:T.DoubleSide, alphaTest:.42,
  }), 24*16)
  fork.add(spray)
  const limb = (a: T.Vector3, b: T.Vector3, w: number) => {
    pose.position.lerpVectors(a,b,.5)
    pose.scale.set(w,a.distanceTo(b)*.62,w)
    pose.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),b.clone().sub(a).normalize())
    pose.updateMatrix()
    shapes.push({matrix: pose.matrix.clone(),tint:0x4d3422})
  }
  const joint = new T.Vector3(0,3.1,-.59)
  limb(new T.Vector3(0,-1,0),joint,.53)
  limb(joint,new T.Vector3(0,4.58,-5.32),.23)
  for(let i=0;i<24;i++){
    const a = i*2.4, r = 1.4+1.7*(1+noise(i,67))
    const x = Math.sin(a)*r, z = -1.63+Math.cos(a)*r
    const y = 8.05+.86*noise(i,3)-.39*r + (z < -3.5 ? 1.37 : 0)
    const node = new T.Vector3(x*.52,y-.91,z*.4)
    const base = new T.Vector3(x*.18,3.4+.57*noise(i,1),z*.25-.56)
    limb(joint,base,.17)
    limb(base,node,.109)
    limb(node,new T.Vector3(x,y,z),.081)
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
      limb(new T.Vector3(x,y,z),new T.Vector3(u,h,z),.017)
      form(j?0xc7360a:0xf08b15,u,h,z,.149,.169,.149)
      form(0x5c742f,u,h+.14,z,.13,.032,.079,0,a)
    }
  }
  part(fork)
  // A macaque seated on the long branch follows the falling fruit.
  const fur = 0x9a5830
  form(fur,0,.41,0,.19,.37,.209,-.46)
  form(0xd0a46b,0,.45,-.156,.146,.28,.105,-.43)
  for (const sign of [-1,1]) {
    form(fur,sign*.18,.217,-.062,.119,.187,.214,.44)
    form(0x674326,sign*.201,.11,-.226,.07,.077,.132)
  }
  for(let j=0;j<10;j++)form(fur,0,.214-.009*j*j,.121+.085*j,.043,.055,.09,.14*j)
  const monkey = part(fork)
  monkey.position.set(0,4.56,-4.8)
  form(fur,0,0,0,.19,.201,.186)
  form(0xd99164,0,-.023,-.126,.15,.139,.096)
  form(0xb86b4a,0,-.08,-.187,.083,.062,.079)
  for(const sign of [-1,1]){
    form(0xcf7e54,.19*sign,0,0,.056,.079,.042)
    form(0x1b1211,.071*sign,.021,-.208,.022,.026,.022)
    form(fur,.19*sign,-.061,-.112,.057,.068,.21,-.34)
  }
  const face = part(monkey)
  face.position.set(0,.771,-.218)
  form(0xe55314,0,0,0,.155,.18,.155)
  const fruit = part(fork)

  // Orchid petals, lingzhi caps and spare tufts on the banks.
  for(let i=0;i<54;i++){
    const s = (i%9-4)*.69 + [-51,-17,13,48,82,127][Math.floor(i/9)]
    const v = stream(s)+(i%2?1:-1)*(15.45+noise(i,14)*2.1)
    const y = shore(s,v)
    if (y < .33) continue
    const h = .92+.26*noise(i,22)
    if(i%4===0){
      form(0xc58c59,s,y+.28,v,.07,.29,.071)
      form(0xffad57,s,y+.54,v,.36,.06,.27)
      form(0x993918,s,y+.578,v,.344,.086,.257)
      continue
    }
    form(0x547732,s,y+.5*h,v,.026,h*.58,.026)
    for(let j=0;j<6;j++){
      const a=i+j*Math.PI/3
      form(0x438039,s+.15*Math.sin(a),y+.22,v+.15*Math.cos(a),.069,.37,.04,.54,a)
      form(j%2?0x9165ee:0xc6a3ff,s+.159*Math.sin(a),y+h,v+.159*Math.cos(a),.086,.045,.218,-.31,a)
    }
    form(0xffc448,s,y+h+.043,v,.076,.081,.076)
  }
  part(group)
  const birds = flock.clone()
  group.add(birds)
  let startled = -100
  return (player: T.Vector3, time: number, speed: number) => {
    table.visible=player.distanceToSquared(table.position)<80**2
    group.visible = player.distanceToSquared(group.position) < 270**2
    if (!group.visible) return
    for (const animate of herd) animate(player,time,speed)
    const t = time%14
    fork.visible = player.distanceToSquared(group.position) < 213**2
    face.rotation.y = .44*Math.sin(time*1.4)
    face.rotation.x = .63*(smoothstep(t,0,.92)-smoothstep(t,2,4))
    const fall = Math.min(1,t/1.16)
    fruit.position.set(-1.3*t,Math.max(.07-fork.position.y,4.66-6.6*fall*fall)+.06*Math.sin(7*t),-5.1-5.8*fall)
    fruit.visible = t < 5
    if (speed>25 && player.y>34 && player.y<122 && Math.hypot(player.x-ravine.x,player.z-ravine.z)<89 && time-startled>16)
      startled=time
    const age=time-startled
    birds.visible=age<9
    if (!birds.visible) return
    birds.position.set(21+age*17,56+age*9,29+age*8)
    birds.rotation.y=-2
    birds.children.forEach((bird,i)=>{
      const wing = .81*Math.sin(time*8+i)
      bird.children[0].rotation.z=wing
      bird.children[1].rotation.z=-wing
      bird.position.y=Math.sin(i)*age*1.3
      bird.scale.setScalar(1-smoothstep(age,6,9))
    })
  }
}
