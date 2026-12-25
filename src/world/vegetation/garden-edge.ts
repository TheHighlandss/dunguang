import * as T from 'three'
import type { WorldUniforms } from '../scenery.ts'
import { arch, bamboo, beds, courses, gardenPathGround, gardenPathWidth, gardenPathX, pond, terrace } from '../garden.ts'

// A bent, folded leaf with a separate anchor, lean and tint. Reuse the
// same six triangles for pond reeds, roof moss and the foliage on the scree.
export function gardenEdge(garden:T.Mesh<T.BufferGeometry>, {time,weather}:WorldUniforms) {
  let seed=1453
  const rand=()=> (seed=seed*16807%2147483647)/2147483647
  const anchors:number[]=[], forms:number[]=[], tints:number[]=[]
  const shade = new T.Color()
  function leaf(x:number,y:number,z:number,angle:number,r:number,h:number,w:number,bend:number,c:number) {
    anchors.push(x,y,z,angle)
    forms.push(r,h,w,bend)
    shade.setHex(c).convertLinearToSRGB().multiplyScalar(.71+.36*rand())
    tints.push(shade.r,shade.g,shade.b)
  }
  function tuft(x:number,y:number,z:number,s:number,count=6) {
    const a=rand()*6
    for(let j=0;j<count;j++) {
      const size=(.4+.63*rand())*s
      leaf(x,y,z,a+j*2.4,size*.63,size*(.12+.84*rand()),size*(.04+.08*rand()),.31*size,
        [0x768234,0xadc052,0x4c742b,0x688032,0x375527][j%5])
    }
  }
  function trail(x:number,y:number,z:number,length:number) {
    const phi=rand()*6
    for(let j=0;j<length;j++) {
      x+=.042*Math.sin(j+phi)
      const a=phi+.46*j+Math.PI*j, s=.14+rand()*.14
      leaf(x,y-j*.096,z,a,s,-s*.55,s*.37,.058, j%3?0x758132:0x386036)
    }
  }
  // Keep the path first in the instance buffer. From the high bend we can
  // stop submitting the much denser garden without another material or draw.
  for(let i=0;i<510;i++) {
    const z=19+80*rand(), side=i%2?1:-1
    const bank=i%3===0 || z>82
    const u=bank ? gardenPathWidth(z)*(.7+.51*rand()) : 1.78+rand()*.66
    const x=gardenPathX(z)+side*u, y=gardenPathGround(x,z)
    const size=bank ? .43+.63*rand() : .17+.36*rand()
    tuft(x,y-.035,z,size,5)
    if (bank && i%4===0) {
      for(let j=0;j<3;j++){
        const a=j*2.4+i, h=size*(.65+.63*rand())
        leaf(x,y,z,a,.14,h,.016,.02,0x878747)
        leaf(x+.14*Math.cos(a),y+h-.04,z+.14*Math.sin(a),a,.062,.17,.048,.035,j?0xd89932:0xecc66a)
      }
    }
  }
  // Small patches break up the bare soil beside the stonework, leaving
  // the walking line and the overlook clear.
  for(let i=0;i<110;i++) {
    const center=19+65*rand(), side=i%2?1:-1, offset=2.35+4.6*rand()
    for(let j=0;j<8;j++) {
      const z=center+rand()*2.8-1.4
      const x=gardenPathX(z)+side*(offset+rand()*1.6-.8)
      tuft(x,gardenPathGround(x,z)-.04,z,.32+.59*rand(),5)
    }
  }
  const pathCount=anchors.length/4
  seed=571
  for (const {x,z,level} of beds) {
    const y=terrace(level)
    for(let i=0;i<36;i++){
      const u=i%2 ? rand()*5.78-2.89 : i%4?2.77:-2.77
      const v=i%2 ? (i%4===1?1:-1)*(level?2.59:2.8) : rand()*5.35-2.675
      tuft(x+u,y-.018,z+v,.12+.28*rand(),6)
    }
  }
  for (const [i,z] of courses.entries()){
    const y=terrace(i+1)
    for (let j=0;j<124;j++){
      const x=rand()*25.6-20.2
      if(Math.abs(x)<1.56)continue
      tuft(x,y-.024,z-rand()*.29,.11+.27*rand())
      if(j%6===0)trail(x,y+.09,z+.135,4+7*rand())
      if(j%2===0)tuft(x,y-1.38,z+.21+rand()*.19,.53*rand())
    }
  }
  for(let j=0;j<200;j++){
    const a=j*2.4,k=rand()
    tuft(pond.x+(pond.rx+k-.34)*Math.cos(a),.22,pond.z+(pond.rz+k-.43)*Math.sin(a),.36+.85*rand())
    if(j%4===0){
      const x=pond.x+pond.rx*.77*Math.cos(a),z=pond.z+pond.rz*.77*Math.sin(a)
      for(let i=0;i<8;i++) leaf(x,.297+rand()*.023,z,a+.72*i,.28,.028,.146,.036,0x567431)
      if(j%16===0)for(let i=0;i<15;i++)leaf(x,.341,z,2.4*i,.17,.124+rand()*.14,.062,-.021,0xffb89f)
    }
  }
  for(let i=0;i<124;i++) {
    tuft(5.46-rand()*.44,terrace(1+Math.floor(i/62))-.036,(i<62?8.88:2.42)-rand()*5.7,.23+rand()*.53)
    tuft(8.8+rand()*3,.21,7.5+rand()*.46,.31+rand()*.56)
    tuft(-19.52+rand()*.49,.09,9.6+rand()*8,.28+rand()*.37)
  }
  for(const [x,y,z,w,d] of [[0,5.22,arch,9.3,2.92],[-5,8.32,-13.1,15.42,8.65]]) {
    for(let j=0;j<215;j++) {
      const t=rand()*2-1, a=t*w*.5
      if(.32*Math.sin(7*t)+.4*rand()<.035)continue
      tuft(x+a,y+.125*t**6-.011,z+d*.5-rand()*.14,rand()*.23,6)
      if(j%12===0)trail(x+a,y+.11,z+d*.5+.034,2+rand()*4)
    }
  }
  for(let j=0;j<157;j++){
    const a=j*2.4,r=rand()
    tuft(5.7+Math.cos(a)*r*2.83,4.167,-11.92+Math.sin(a)*r*2.83,.18+.51*rand())
    if(j%2===0)tuft(-11.17+rand()*12.5,4.172,-9.52+rand()*.28,.14+.35*rand())
  }
  for(let j=0;j<106;j++){
    const k=rand(),s=j%2?1:-1
    tuft(s*(1.53+rand()*.06),.092,9.5+8*k,.15+rand()*.18,7)
  }
  for(const {x,z,height,lean} of bamboo){
    tuft(x,terrace(2)-.025,z,.55)
    for(let t=.422;t<1;t+=.104) {
      const u=x+lean*t+.48*Math.cos(31*t)
      for(let j=0;j<10;j++){
        leaf(u,terrace(2)+height*t+.46,z+.21,j*2.4,.2+.5*rand(),.26-.71*rand(),.044,.13,j%2?0x768841:0x56652c)
      }
    }
  }
  // Plants grow directly from the upward faces of the cliff mesh. This
  // anchors the hanging tendrils even on its sharply broken silhouette.
  const {position,normal,kind}=garden.geometry.attributes
  for(let i=0;i<position.count;i+=3) {
    if(kind.getX(i)!==20 || normal.getY(i)<.29)continue
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i)
    if (z>19 || y<.23 || rand()<.62) continue
    // Leave the face of the seal stone clear of trailing ivy.
    if (y>1.4 && Math.abs(x-9.43)<1.3 && Math.abs(z-7.37)<1.25) continue
    if (x>13.45 && x<16.06 && z<-2.8)continue
    tuft(x,y-.037,z,.23+rand()*.74)
    if(y>1.1 && normal.getZ(i)>.48 && rand()<.46)trail(x,y,z+.18,4+rand()*11)
  }

  const g=new T.InstancedBufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute([
    0,0,0, -1,.36,0, 0,.36,.25, 1,.36,0, -.66,.73,0, .66,.73,0, 0,1,0,
  ],3))
  g.setIndex([0,1,2,0,2,3,1,4,2,2,4,5,2,5,3,4,6,5])
  g.setAttribute('base',new T.InstancedBufferAttribute(new Float32Array(anchors),4))
  g.setAttribute('shape',new T.InstancedBufferAttribute(new Float32Array(forms),4))
  g.setAttribute('tint',new T.InstancedBufferAttribute(new Float32Array(tints),3))
  const allCount=anchors.length/4
  g.instanceCount=allCount
  g.boundingSphere=new T.Sphere(new T.Vector3(0,12,40),70)
  const m=new T.ShaderMaterial({
    uniforms:{time,weather},side:T.DoubleSide,
    vertexShader:`
      attribute vec4 base,shape;
      attribute vec3 tint;
      varying vec3 shade;
      uniform float time;
      uniform vec4 weather;
      void main(){
        float t=position.y;
        vec2 d=vec2(cos(base.w),sin(base.w));
        float sweep=sin(1.7*time+base.x*.78+base.z*.54);
        vec3 v=vec3(0.,shape.y*t+shape.w*sin(3.14159*t)+position.z*shape.z,0.);
        v.xz=shape.x*t*d+shape.z*position.x*vec2(-d.y,d.x);
        v.x+=.115*t*t*shape.y*sweep;
        vec3 anchor=(modelMatrix*vec4(base.xyz,1.)).xyz;
        float fade=1.-smoothstep(34.,76.,distance(cameraPosition,anchor));
        shade=tint*(.32+.72*t+.085*d.y+.066*position.x);
        shade*=vec3(1.,.99,.91)*(1.-.36*weather.w-.64*weather.z);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(base.xyz+v*fade,1.);
      }`,
    fragmentShader:`varying vec3 shade; void main(){gl_FragColor=vec4(shade,1.);}`,
  })
  const verge=new T.Mesh(g,m)
  garden.add(verge)
  const center=g.boundingSphere.center.clone().applyQuaternion(garden.quaternion).add(garden.position)
  return (camera:T.Camera)=>{
    verge.visible=camera.position.distanceToSquared(center)<146**2
    g.instanceCount=camera.position.distanceToSquared(garden.position)<107**2 ? allCount : pathCount
  }
}
