import * as T from 'three'

const { sin, cos, PI } = Math

// The flock shares one mesh. Inner wings drive the stroke and the long
// primaries trail the wrist, with a short glide between bursts.
export function canopyBirds(parent: T.Group) {
  const positions: number[] = [], colors: number[] = [], indices: number[] = []
  function vertex(x: number, y: number, z: number, color: number) {
    positions.push(x,y,z)
    new T.Color(color).toArray(colors,colors.length)
  }
  const pearl = 0xfff4dc, ash = 0x8799a1, ink = 0x303947
  const body = [
    [-.67,.09,.019,.016,ash],[-.27,.025,.083,.092,ash],[.04,0,.116,.124,pearl],
    [.23,.026,.09,.114,pearl],[.33,.155,.046,.075,pearl],[.405,.19,.073,.071,ink],
    [.473,.189,.047,.031,pearl],[.478,.184,.041,.024,0xc18b34],[.658,.17,.001,.002,0xe2b454]
  ]
  for (const [z,y,w,h,color] of body) {
    for (let j=0; j<=10; j++) {
      const t = j*PI/5, i = positions.length/3
      vertex(w*cos(t),y+h*sin(t),z,color)
      if (j && i>=11) indices.push(i-12,i-11,i, i-12,i,i-1)
    }
  }
  for (const sign of [-1,1]) {
    for (let j=0;j<14;j++) {
      const t = j/13, x = .059 + t*1.02
      const y = .049+.18*sin(t*PI)-.116*t
      const z = .13 + .103*sin(t*PI) - .163*t
      const i = positions.length/3
      vertex(sign*x,y,z,t>.7 ? ink : pearl)
      vertex(sign*x,y+.042,z-.112,t>.64 ? ink : ash)
      vertex(sign*x,y-.035,z-.343-.113*sin(t*PI),j%2 ? 0x47525f : 0x3a4650)
      if(j) indices.push(i-3,i,i+1,i-3,i+1,i-2,i-2,i+1,i+2,i-2,i+2,i-1)
    }
    for(let j=0;j<6;j++){
      const i = positions.length/3
      vertex(sign*.968,.052,-.087-j*.066,ink)
      vertex(sign*1.064,-.071,-.141-j*.059,ink)
      vertex(sign*(1.484-j*.065),-.162,-.198-j*.102,0x17212c)
      indices.push(i,i+1,i+2)
    }
    const k = positions.length/3
    vertex(0,.004,-.18,ash)
    vertex(sign*.18,.11,-.71,ink)
    vertex(0,.08,-.623,ink)
    indices.push(k,k+1,k+2)
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  const clock = {value:0}
  const material = new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true})
  material.onBeforeCompile = shader => {
    shader.uniforms.age = clock
    shader.vertexShader = 'uniform float age;\n' + shader.vertexShader.replace('#include <begin_vertex>',`
      vec3 transformed=position;
      float reach=max(0.,abs(position.x)-.18);
      float beat=age*12.3+float(gl_InstanceID)*1.73;
      float glide=smoothstep(.14,.83,sin(beat*.17))*smoothstep(1.8,3.6,age);
      float angle=mix(.81*sin(beat-.95*reach),.12,glide);
      transformed.x=sign(position.x)*(abs(position.x)-reach+reach*cos(angle));
      transformed.y+=reach*sin(angle);
    `)
  }
  const flock = new T.InstancedMesh(geo,material,13)
  flock.name = '惊鸟'
  flock.frustumCulled = false
  flock.instanceMatrix.setUsage(T.DynamicDrawUsage)
  parent.add(flock)
  const pose = new T.Object3D()
  let startled = -100
  return (time: number, startle: boolean) => {
    if(time < startled) startled = -100
    if(startle && time-startled>16) startled=time
    const age = clock.value = time-startled
    flock.visible = age < 9
    if(!flock.visible) return
    for(let i=0; i<13; i++){
      const t = Math.max(0,age-(i%5)*.087)
      const spread = Math.min(1,t*.33)
      const side = (i-6)*(.95+1.32*spread)
      const yaw = 2.01 + .28*sin(t*.68+i*.13)
      pose.position.set(24+16*t+sin(i)*4.1,
        54+(i%4)*1.68+13*t-.74*t*t+.44*sin(t*4+i),12+side-9*t+6*sin(i*.27+.65*t))
      pose.rotation.set(-.64+.54*spread,yaw,-.38*cos(t*.68+i*.13),'YXZ')
      pose.scale.setScalar((.71+.11*sin(i))*T.MathUtils.smoothstep(t,0,.33)*(1-T.MathUtils.smoothstep(t,6,8.55)))
      pose.updateMatrix()
      flock.setMatrixAt(i,pose.matrix)
    }
    flock.instanceMatrix.needsUpdate = true
  }
}
