import * as T from 'three'
import { bankX, bankZ, ravineSteps, ravineTrail, stream } from '../ravine.ts'
import { ground, noise } from '../valley.ts'

const height = (s: number, v: number) => ground(bankX(s,v), bankZ(s,v))

// Sample the actual triangulated bank, including the approaches to the ford.
// The irregular, translucent edges let the valley's turf show through.
function footpaths(parent: T.Group, granite: T.Texture) {
  const positions: number[] = [], colors: number[] = [], uv: number[] = [], indices: number[] = []
  const crossSection = [-1, -.64, -.31, 0, .31, .64, 1]
  for (const side of [-1, 1]) {
    for (const ford of [false, true]) {
      const start = ford ? 14 : -165
      const end = ford ? Math.abs(ravineTrail(26, side)) + .75 : side > 0 ? 235 : 180
      for (let i = 0; i <= (end-start)*2; i++) {
        const t = start + .5*i
        const centre = ford ? 26 + .62*Math.sin(side*t*.27) : ravineTrail(t,side)
        const span = (ford ? 1.12 : 1.48) + .43*noise(t*.24,side)
        for (const k of crossSection) {
          const d = centre + span*k
          const s = ford ? d : t, v = ford ? side*t : d
          const y = height(s,v)
          positions.push(s,y+.028,v)
          uv.push(s*.32,v*.32)
          const shade = .91 + .17*noise(s*.14,v*.14)
          const edge = 1 - T.MathUtils.smoothstep(Math.abs(k),.3,1)
          const fade = ford ? 1 : T.MathUtils.smoothstep(Math.min(t-start,end-t),0,5)
          colors.push(.82*shade,.59*shade,.31*shade,edge*fade*.82)
          if (i && k > -1) {
            const a = positions.length/3-1, b = a-crossSection.length
            indices.push(b-1,b,a, b-1,a,a-1)
          }
        }
      }
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(positions,3))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors,4))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  const mat = new T.MeshLambertMaterial({
    map: granite, transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true,
    vertexColors: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
  })
  parent.add(new T.Mesh(geo,mat))
  return mat
}

export function streamTrail(parent: T.Group, granite: T.Texture) {
  const path = footpaths(parent,granite)
  // A broad, flat top over a narrower weathered base. Each stone runs
  // down to the stream bed, even when seen from a low flying camera.
  const rock = new T.LatheGeometry([[0,-1],[.87,-1],[1,-.17],[.92,-.038],[.72,0],[0,0]]
    .map(([x,y]) => new T.Vector2(x,y)),11)
  const p = rock.attributes.position
  const tint = new T.BufferAttribute(new Float32Array(p.count*3),3)
  for (let i=0;i<p.count;i++) {
    const x=p.getX(i), y=p.getY(i), z=p.getZ(i), d=1+.145*noise(x*3,z*3)
    p.setXYZ(i,x*d,y*(1+.22*noise(x,z)),z*d)
    const moss = Math.max(0,noise(4*x,4*z)) * Math.hypot(x,z)
    const light = .63 + .37*T.MathUtils.smoothstep(y,-.22,0)
    tint.setXYZ(i,light*(1-.54*moss),light,light*(1-.68*moss))
    rock.attributes.uv.setXY(i,x*.87,y*1.2+z*.87)
  }
  rock.setAttribute('color',tint)
  rock.computeVertexNormals()
  const stones = new T.InstancedMesh(rock, new T.MeshLambertMaterial({map:granite,vertexColors:true}),ravineSteps.length)
  const pose = new T.Object3D()
  ravineSteps.forEach(({s,v,y,width,depth},i) => {
    pose.position.set(s,y,v)
    pose.rotation.y = .19*Math.sin(7.4*i) + (i%2)*Math.PI
    pose.scale.set(width*(1+.084*Math.cos(2.41*i)),y+1.1,depth*.836)
    pose.updateMatrix()
    stones.setMatrixAt(i,pose.matrix)
    stones.setColorAt(i,new T.Color(i%4 ? 0x95afc1 : 0x8aada3).multiplyScalar(.83+.36*noise(i,19)))
  })
  parent.add(stones)

  // Each firefly follows its own arc above the stream to the fruit tree.
  // Both endpoints are static. Only the local clock changes after a call.
  const route = [], phase = []
  for (let i=0;i<168;i++) {
    const u=i/167, s=26+52*u, v=stream(s)+14*u
    route.push(s,Math.max(.6,height(s,v))+1+2.25*u,v)
    phase.push(u, i*2.4, noise(27,i))
  }
  const swarm = new T.BufferGeometry()
  swarm.setAttribute('position',new T.Float32BufferAttribute(route,3))
  swarm.setAttribute('seed',new T.Float32BufferAttribute(phase,3))
  const elapsed = {value:0}
  const motes = new T.Points(swarm,new T.ShaderMaterial({
    uniforms:{elapsed}, blending:T.AdditiveBlending, transparent:true, depthWrite:false,
    vertexShader:`
      attribute vec3 seed;
      uniform float elapsed;
      varying float glow;
      void main(){
        float a=seed.y+elapsed*1.8;
        float age=elapsed-seed.x*7.-.6*abs(seed.z);
        vec3 p=position+vec3(cos(a)*1.4,.74*sin(a*.72),seed.z*3.+1.22*sin(a));
        vec4 v=modelViewMatrix*vec4(p,1.);
        glow=smoothstep(0.,.8,age)*(1.-smoothstep(7.,11.,age))*(.58+.42*cos(2.1*a));
        gl_PointSize=clamp(112./max(1.,-v.z),2.,22.);
        gl_Position=projectionMatrix*v;
      }`,
    fragmentShader:`
      varying float glow;
      void main(){
        float r=length(gl_PointCoord-.5);
        gl_FragColor=vec4(.82,1.,.28,glow*(exp(-92.*r*r)+.47*exp(-15.*r*r)));
      }`,
  }))
  parent.add(motes)
  motes.visible=false
  let start = -Infinity
  return {
    call(time:number) { start=time },
    update(time:number, rangeSquared:number) {
      // The waterfall end is nearly 250 m from the arch. Fade the long
      // path well before the approach, independently of the short-range fauna.
      parent.visible=rangeSquared<510**2
      if (!parent.visible) return
      path.opacity=1-T.MathUtils.smoothstep(rangeSquared,355**2,510**2)
      stones.visible=rangeSquared<360**2
      elapsed.value=time-start
      motes.visible=elapsed.value<19
    },
  }
}
