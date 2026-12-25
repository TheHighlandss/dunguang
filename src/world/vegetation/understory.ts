import * as T from 'three'
import { bankX, bankZ, boughTop, ravineTrail, stream } from '../ravine.ts'
import { ground, noise } from '../valley.ts'

const { sin, cos, PI } = Math
const TAU = 2*PI
const point = (x: number, y: number, z: number) => new T.Vector3(x, y, z)
const tint = (hex: number) => new T.Color(hex)

// Curved strips share vertices along the veins, petals and growth rings.
class Plant {
  vertices: number[] = []
  triangles: number[] = []
  colors: number[] = []
  surface(rows: number, steps: number, sample: (t: number, u: number) => [T.Vector3, T.Color]) {
    const first = this.vertices.length / 3
    for (let i=0; i<=rows; i++) {
      for (let j=0; j<=steps; j++) {
        const [p,c] = sample(i/rows, j/steps)
        this.vertices.push(p.x,p.y,p.z)
        this.colors.push(c.r,c.g,c.b)
        if (i && j) {
          const b = first+i*(steps+1)+j, a = b-steps-1
          this.triangles.push(a-1,b-1,b, a-1,b,a)
        }
      }
    }
  }
  stem(from: T.Vector3, to: T.Vector3, radius: number, color: number) {
    const tangent = to.clone().sub(from).normalize()
    const x = point(1,0,0).cross(tangent).normalize(), z = tangent.clone().cross(x)
    this.surface(1,5,(t,u) => [
      from.clone().lerp(to,t).addScaledVector(x,radius*cos(TAU*u)).addScaledVector(z,radius*sin(TAU*u)),
      tint(color).multiplyScalar(.6+.4*t)
    ])
  }
  geometry() {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(this.vertices,3))
    geo.setAttribute('color', new T.Float32BufferAttribute(this.colors,3))
    geo.setIndex(this.triangles)
    geo.computeVertexNormals()
    return geo
  }
}

function orchid() {
  const plant = new Plant()
  for (let i=0; i<13; i++) {
    const a = 2.4*i, h = .73 + .21*sin(i*1.2)
    plant.surface(6,2,(t,u) => {
      const r = t*t*(.32+.25*sin(i)) + .13*t
      const w = (u-.5)*.092*(1-t*t)
      return [point(r*cos(a)+w*sin(a),h*t*(1.8-1.42*t)-Math.abs(w)*.47,r*sin(a)-w*cos(a)),
        tint(0x183723).lerp(tint(i%3 ? 0x70943a : 0x99a54d),t).multiplyScalar(u===.5 ? 1.26 : .71)]
    })
  }
  const stalk = (t: number) => point(.31*t*t,t*1.25,.05*sin(4*t))
  for(let i=0; i<7; i++) plant.stem(stalk(i/7),stalk((i+1)/7),.014-i*.0011,0x638339)
  for(let k=0; k<4; k++) {
    const start = stalk(.55+k*.147), a = k*2.35
    const front = point(cos(a),.27+.08*k,sin(a)).normalize()
    const right = point(sin(a),0,-cos(a)), up = front.clone().cross(right)
    const centre = start.clone().addScaledVector(front,.125)
    plant.stem(start,centre,.009,0x97ab4a)
    for(let j=0; j<6; j++) {
      const lip = j===3, theta = j*TAU/6, radius = (.214-k*.017)*(lip ? .64 : 1)
      const w = lip ? .099 : j%2 ? .067 : .045
      plant.surface(6,4,(t,u) => {
        const side = 2*u-1, width = side*w*(.065+sin(PI*t**1.48)**.62)
        const depth = .051*sin(PI*t) + (.027*side*side-.038)*t + (lip ? .12*t : 0)
        const p = centre.clone().addScaledVector(up,radius*t*cos(theta)+width*sin(theta))
          .addScaledVector(right,radius*t*sin(theta)-width*cos(theta)).addScaledVector(front,depth)
        const c = tint(lip ? 0xffc54f : 0xffebe4).lerp(tint(lip ? 0xbd246b : j%2 ? 0xa249af : 0x884b97),
          Math.min(1,t*1.68)).lerp(tint(0xfce5fc),t**4*.58)
        return [p,c.multiplyScalar(.92+.19*cos(side*7))]
      })
    }
    plant.stem(centre,centre.clone().addScaledVector(front,.092),.02,0xffc945)
  }
  return plant.geometry()
}

function bracket() {
  const plant = new Plant()
  for (let i=0; i<3; i++) {
    const size = [1,.72,.54][i]
    const x = [0,.33,-.23][i], z = [0,.08,.19][i], h = size*.54
    plant.stem(point(x-.071,0,z),point(x,h,z),.052*size,0x904123)
    const rings = [0x742716,0x9a3716,0xbb5124,0x923111,0xcf6020,0xb85111,0xffb848,0xffdf8a,0xf4b95a,0x9a5833]
    plant.surface(9,28,(t,u)=>{
      const a = u*TAU, j = Math.round(t*9)
      const r = size*(.32+.072*cos(a)+.028*cos(3*a)+.016*sin(7*a)) * (j<8 ? t*9/7 : j===8 ? .97 : .025)
      return [point(x+cos(a)*r,h+r*(.108*cos(4*a)+.145*sin(a))-.056*t*t-(j===9?.064:0),z+sin(a)*r*.88),
        tint(rings[j]).multiplyScalar(.86+.14*sin(a*7+t))]
    })
  }
  return plant.geometry()
}

function fern() {
  const plant = new Plant()
  for (let i=0; i<7; i++) {
    const a = i*2.4, size = .6+.31*sin(i*3.85)
    const spine = (t: number) => point(size*t*cos(a), t*(1.38+.21*cos(i)-t*(.6+size*.7)),size*t*sin(a))
    for(let j=0;j<7;j++) {
      const t = .18+.113*j
      const base = spine(t)
      for (const sign of [-1,1]) {
        plant.surface(2,1,(f,u)=>{
          const w = (.178-.123*t)*f*sign, r = f*.13+(u-.5)*.061*(1-f)
          return [base.clone().add(point(r*cos(a)-w*sin(a),f*(.081-.037*f)+.024*u,r*sin(a)+w*cos(a))),
            tint(i%2 ? 0x306237 : 0x476d28).lerp(tint(0xaec34a),.41*t+.39*f)]
        })
      }
    }
    plant.surface(8,1,(t,u)=>[spine(t).add(point((u-.5)*.021*sin(a),0,(.5-u)*.021*cos(a))),tint(0x6b8e3e)])
  }
  return plant.geometry()
}

function vine() {
  const plant = new Plant()
  const stem = (t: number) => point(.105*sin(6*t),-t*3,.133*sin(9*t))
  for(let i=0;i<11;i++) {
    const t=i/11, base=stem(t), a=2.4*i
    plant.stem(base,stem(t+1/11),.016,0x53572e)
    plant.surface(4,2,(f,u)=>{
      const w=(u-.5)*.215*sin(PI*f)**.6, r=.27*f
      return [base.clone().add(point(cos(a)*r-sin(a)*w,.073-.353*f*f-.46*Math.abs(w),sin(a)*r+cos(a)*w)),
        tint(0x2a4d23).lerp(tint(0x8caa36),f*.83)]
    })
  }
  return plant.geometry()
}

export function understory(parent: T.Group, time: T.IUniform<number>) {
  const material = new T.MeshLambertMaterial({ side:T.DoubleSide, vertexColors:true })
  material.onBeforeCompile = shader => {
    shader.uniforms.breeze = time
    shader.vertexShader = 'uniform float breeze;\n' + shader.vertexShader.replace('#include <begin_vertex>',`
      vec3 anchor = (modelMatrix * instanceMatrix[3]).xyz;
      float wave = sin(breeze * 1.72 - dot(anchor.xz, vec2(.21,.092)));
      float fade = 1. - smoothstep(29., 45., distance(cameraPosition,anchor));
      vec3 transformed = position;
      transformed.x += .022 * wave * abs(position.y);
      transformed.z += .014 * sin(2.23*breeze+anchor.x) * position.y;
      transformed *= fade;
    `)
  }
  const pose = new T.Object3D()
  const view = new T.Frustum(), reflection = new T.Frustum(), projection = new T.Matrix4()
  function batch(geometry: T.BufferGeometry, count: number) {
    const instances = new T.InstancedMesh(geometry,material,count)
    instances.instanceMatrix.setUsage(T.DynamicDrawUsage)
    instances.frustumCulled = false
    parent.add(instances)
    const items: {matrix: T.Matrix4, bounds: T.Sphere, slot: number}[] = []
    geometry.computeBoundingSphere()
    function add(s: number, y: number, v: number, size: number) {
      pose.position.set(s,y,v)
      pose.rotation.y = s*3.2 + v*4.1
      pose.scale.setScalar(size)
      pose.updateMatrix()
      const matrix = pose.matrix.clone()
      const bounds = geometry.boundingSphere!.clone().applyMatrix4(matrix)
      const {x, z} = bounds.center
      bounds.center.set(bankX(x,z),bounds.center.y,bankZ(x,z))
      bounds.radius += .3
      items.push({ matrix, bounds, slot: -1 })
    }
    function cull(eye: T.Vector3, mirror: boolean) {
      let n = 0, dirty = false
      for (const item of items) {
        const sphere = item.bounds
        if (eye.distanceToSquared(sphere.center) > (46+sphere.radius)**2 ||
          (!view.intersectsSphere(sphere) && !(mirror && reflection.intersectsSphere(sphere)))) {
          item.slot = -1
          continue
        }
        if (item.slot !== n) {
          item.slot = n
          instances.setMatrixAt(n,item.matrix)
          dirty = true
        }
        n++
      }
      instances.visible = n > 0
      instances.count = n
      if (dirty) instances.instanceMatrix.needsUpdate = true
    }
    return { add, cull }
  }
  const orchids = batch(orchid(),54), fungi = batch(bracket(),54)
  const fronds = batch(fern(),324), vines = batch(vine(),64)
  for(let i=0;i<54;i++){
    const s = (i%9-4)*.69 + [-51,-17,13,48,82,127][Math.floor(i/9)]
    const v = stream(s)+(i%2?1:-1)*(15.45+noise(i,14)*2.1)
    const y = ground(bankX(s,v),bankZ(s,v))
    if (y > .33) (i%4 ? orchids : fungi).add(s,y-.036,v,.92+.26*noise(i,22))
  }
  for(let i=0;i<260;i++) {
    const s = i*.94 - 82, v = stream(s)+(i%2 ? 1 : -1)*(19+5.4*noise(i,6))
    const y = ground(bankX(s,v),bankZ(s,v))
    if (Math.abs(s-26) < 1.6 || Math.abs(v-ravineTrail(s,i%2 ? 1 : -1)) < 1.22) continue
    if(y>.24) fronds.add(s,y-.052,v,1.1+.57*noise(i,19))
  }
  for(let i=0;i<64;i++) {
    const v = (i%2 ? 1 : -1)*(5+(i%32)*.49+.41*noise(i,13))
    const s = (i<32 ? -1 : 1)*(2.72+.49*noise(i,41))
    vines.add(s,boughTop(v)-1.24,v,1.43+.84*noise(i,33))
    fronds.add(s*.87,boughTop(v)-.51,v,1.6+noise(i,15))
  }
  const groups = [orchids,fungi,fronds,vines]
  return (camera: T.Camera, mirror: T.Camera | null) => {
    view.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    if (mirror) reflection.setFromProjectionMatrix(projection.multiplyMatrices(mirror.projectionMatrix,mirror.matrixWorldInverse))
    for(const plants of groups) plants.cull(camera.position,!!mirror)
  }
}
