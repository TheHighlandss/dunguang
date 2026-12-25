import * as T from 'three'
import { arch, bamboo, beds, courses, lane, porch, pots, rack, riser, steps, terrace, tread,
  gardenPathGround, gardenPathLevel, gardenPathStart, gardenPathWidth, gardenPathX } from './garden.ts'

interface Tools {
  paint(geometry: T.BufferGeometry, color: number, surface?: number): void
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: number, angle?: number): void
  line(points: T.Vector3[], r: number, color: number): void
}

const wood = 0x563829, chestnut = 0x835334, ink = 0x362b23, slate = 0x4d5046
const sides = [-1,1]
const point = (x:number,y:number,z:number) => new T.Vector3(x,y,z)

// Roofs, field borders and masonry share one draw with the steps. Keep the
// small contact shadows and the weather response of the valley architecture.
export function gardenBuildings({paint,box,line}: Tools) {
  let seed = 5421
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647
  const cube = new T.BoxGeometry().toNonIndexed()
  function block(x:number,y:number,z:number,w:number,h:number,d:number,c:number,kind:number,a=0) {
    paint(cube.clone().scale(w,h,d).rotateY(a).translate(x,y,z), c,kind)
  }
  function rock(x:number,y:number,z:number,w:number,h:number,d:number,rough=0) {
    const g = new T.DodecahedronGeometry(1,rough*3)
    const p = g.attributes.position
    const a=rand()*5
    for(let i=0;i<p.count;i++) {
      const u=p.getX(i), v=p.getY(i), t=p.getZ(i)
      const f=.96+.135*Math.sin(u*4+t*3+a)*Math.cos(v*6+a)
      p.setXYZ(i,(u*f+v*.12)*w,Math.min(.86,v*f)*h,(t*f-.09*v)*d)
    }
    g.rotateY(.34*rand()-.17).translate(x,y,z).computeVertexNormals()
    paint(g,[0x928476,0x766e65,0x938877,0x8c847a][Math.floor(rand()*4)],20)
  }
  function stamp(x:number,y:number,z:number,w:number,d:number,angle:number) {
    const g = new T.CylinderGeometry(.97,1,.22,7)
    g.rotateY(angle).scale(w,.98,d).translate(x,y-.108,z)
    paint(g.toNonIndexed(),rand()<.46?0xb0a088:0x968975,19)
  }
  // The south court stays level across both of the visiting flyers' berths.
  block(0,-.135,13.81,40.3,.5,8.98,0x92754e,18)
  for (let i=0;i<3;i++) {
    const front=courses[i], back=courses[i+1] ?? -18.7, y=terrace(i+1)
    const span=front-back
    for (const [a,b] of [[-20.23,-lane],[lane,5.65]]) {
      block((a+b)/2,y/2-.13,(front+back)/2,b-a,y+.26,span,0x93785b,18)
      for(let row=0;row<4;row++) {
        let x=a
        while(x<b-.02) {
          const w=Math.min(b-x,.43+.67*rand())
          block(x+w/2,terrace(i)+.163+row*.34,front-.08+rand()*.07,w-.017,.337,.24,
            [0x81725a,0x655a46,0x9b8c72,0x675d4c][Math.floor(rand()*4)],19,rand()*.11-.055)
          x+=w
        }
      }
    }
    for (let k=0;k<steps;k++) {
      const top=terrace(i)+.191+riser*(k+1)
      const z=front-(k+.5)*tread
      block(0,top/2-.09,z,lane*2,top+.18,tread+.003,0x82755d,19)
      block(0,top-.064,z+.022,lane*2+.04,.128,tread+.043,k%3?0xab9d86:0x9e917a,19)
    }
    const start=front-steps*tread
    block(0,(y+.191)/2-.08,(start+back)/2,lane*2,y+.351,start-back,0xa39275,18)
    for(let k=0;k<Math.floor((start-back)/.73);k++) {
      const z=start-(k+.5)*.73
      for(const s of sides) stamp(s*(.48+.25*rand()),y+.204,z,.74+.12*rand(),.44,.63*k)
    }
  }
  block(9.2,2.0,-13.94,7.1,4.39,9.52,0x8a745a,18)
  for(let i=0;i<10;i++){
    const z=9.75+i*.82
    block(0,.19,z,3.08,.226,.82,0x927a56,18)
    for (const s of sides) stamp(s*(.41+rand()*.28),.31,z,.7+rand()*.22,.46,rand()*2)
  }
  for(let i=-21;i<=21;i++) if(Math.abs(i)>2) stamp(i*.91,.126,9.99,.54,.42,rand()*3)

  // Split hardwood staves are driven into the lower plots. The hill beds
  // use hand-laid stone and low tying rails, with different colours of soil.
  for(const {x,z,level} of beds) {
    const y=terrace(level), d=level ? 2.43 : 2.64
    block(x,y+.165,z,5.27,.33,2*d,0x473b26,18)
    for(const side of sides) {
      for(let i=0;i<20;i++) {
        const t=(i-9.5)/10, h=.34+.18*rand(), a=rand()*.16-.08
        const c=[0x644730,0x775032,0x4d392c,0x906442][i%4]
        if(!level) {
          block(x+t*2.64,y+h/2,z+d*side,.256,h,.127,c,3,a)
          block(x+side*2.64,y+h/2,z+t*d,.13,h,.256,c,3,a)
        } else if(i%2===0) {
          block(x+(t+.05)*2.65,y+.17,z+d*side,.51,h*.83,.2,0x847861,19,a)
          block(x+side*2.64,y+.17,z+(t+.05)*d,.18,h*.81,.47,0x69654d,19,a)
        }
      }
    }
  }
  for(const s of sides) {
    for(let i=0;i<13;i++) {
      const z=16.9-i*2.86,y=z>9?0:z>2.8?1.37:z>-3.7?2.73:4.09
      if(s===1 && z<9)continue
      box(s*20,y+.54,z,.14,1.34,.13,wood)
      for(const h of [.46,.87])box(s*20,y+h,z+1.4,.1,.124,3.01,chestnut)
    }
    for(let j=0;j<6;j++){
      const x=s*(2.4+j*3.38)
      box(x,.63,18.25,.14,1.2,.14,wood)
      for(const h of [.48,.89])box(x+s*1.66,h,18.25,3.42,.1,.12,chestnut)
    }
  }
  // Carved branch screens either side of the open gate.
  for(const s of sides) {
    for(const dx of [2.19,3.89]){
      box(s*dx,3.07,arch,.21,3.93,.26,wood)
      box(s*dx,1.69,arch,.39,.6,.42,slate)
      box(s*dx,4.72,arch,.38,.36,.58,chestnut)
    }
    for(let j=0;j<2;j++){
      const branch=[]
      for(let i=0;i<15;i++) branch.push(point(s*(2.92+.5*Math.sin(i*.47+j*2.3)),1.51+i*.245,arch+.034*j))
      line(branch,.079,wood)
      for(let k=2;k<13;k+=3)line([branch[k],point(s*(j?3.82:2.22),branch[k].y+.48,arch)],.041,chestnut)
    }
    box(3.1*s,1.74,arch,1.9,.11,.22,wood)
  }
  box(0,4.979,arch,8.66,.27,.35,ink)
  box(0,4.77,arch,8.33,.15,.26,chestnut)

  // Slightly sagged ceramic gable. Model each roll at the eave so the
  // silhouette reads from underneath as well as from the sword.
  function tiledRoof(x:number,y:number,z:number,w:number,d:number,h:number) {
    const n=Math.ceil(w/.265)
    const node=(u:number,t:number,s:number)=>point(x+u*w*.5,y+h*(.75*t*t+.25*t)+.12*u**6,z+s*d*.5*(1-t))
    for(const s of sides) {
      const g=new T.PlaneGeometry(1,1,n,5),p=g.attributes.position
      for(let j=0;j<=n;j++) {
        const u=2*j/n-1
        const seam=[]
        for(let k=0;k<=5;k++){
          const v=node(u,k/5,s)
          const i=(s>0?5-k:k)*(n+1)+j
          p.setXYZ(i,v.x,v.y,v.z)
          seam.push(v)
        }
        line(seam,.052,j%4?slate:0x4e533a)
      }
      g.computeVertexNormals()
      paint(g.toNonIndexed(),0x444642,2)
      box(x,y-.1,z+s*(d*.5-.13),w,.176,.21,ink)
    }
    box(x,y+h+.09,z,w+.35,.205,.25,slate)
    for(const s of sides)box(x+s*w*.49,y+h+.2,z,.44,.24,.28,slate)
  }
  tiledRoof(0,5.2,arch,9.3,2.92,.95)
  for(const {x,z,height,lean} of bamboo){
    const start=terrace(2)
    line([point(x,start,z),point(x+lean*.5,start+height*.5,z),point(x+lean,start+height,z)],.053,0x4d5128)
    for(let t=.11;t<1;t+=.104) {
      const y=start+height*t
      box(x+lean*t,y,z,.114,.024,.108,0x929348)
      if (t>.38)line([point(x+lean*t,y,z),point(x+lean*t+.48*Math.cos(31*t),y+.46,z+.21)],.017,0x5c6832)
    }
  }
  const {x,z}=porch, y=terrace(3)
  block(x,y+.14,z,13.63,.44,6.73,0x655b4e,19)
  const face=z+3.2
  box(x,y+2.1,z,13.28,3.61,6.18,0xbca67c)
  for(let i=-3;i<=3;i++){
    const u=x+i*2.04
    box(u,y+1.82,face,1.98,3.1,.18,wood)
    box(u,y+1.79,face+.103,1.8,2.83,.04,i===0?ink:0xe1c68d)
    for(let j=-5;j<=5;j++)box(u+j*.163,y+1.91,face+.154,.049,2.61,.08,chestnut)
    for(let j=0;j<5;j++)box(u,y+1.03+j*.5,face+.158,1.96,.05,.086,wood)
    for(const s of sides)box(u+.48*s,y+.73,face+.19,.9,.76,.12,0x704729)
    if(i%2!==0)box(u,y+2,face+.36,.231,4,.23,wood)
  }
  for(const s of sides) {
    for(let i=-2;i<=2;i++)box(x+6.65*s,y+2,z+1.48*i,.22,3.97,.2,wood)
    for(const h of [.51,2.91,3.45])box(x+6.65*s,y+h,z,.23,.16,6.4,wood)
    for(const a of sides){
      line([point(x+6.65*s,y+3.7,z+a*3.75),point(x+6.65*s,y+5.52,z)],.119,ink)
    }
    const u=x+s*2.06
    box(u,y+3.22,face+.68,.036,1.16,.036,wood)
    paint(new T.SphereGeometry(.228,12,8).scale(1,1.42,1).translate(u,y+2.52,face+.68).toNonIndexed(),0xffb65d)
    for(const h of [2.21,2.83])box(u,y+h,face+.68,.27,.065,.27,ink)
    box(u,y+2.02,face+.68,.043,.36,.042,0x9a4826)
  }
  box(x,y+3.74,z,14.48,.33,7.75,ink)
  box(x,y+3.97,z,14.82,.17,8,chestnut)
  tiledRoof(x,y+4.12,z,15.42,8.65,1.99)
  // Clay storage jars, a drying rack of shallow sieves and suspended roots.
  function vessel(x:number,y:number,z:number,r:number,profile:number[][],color:number) {
    const shape=profile.map(([w,h])=>new T.Vector2(r*w,r*h))
    paint(new T.LatheGeometry(shape,16).translate(x,y,z).toNonIndexed(),color)
  }
  for(const [i,[u,v,r]] of pots.entries()) {
    const base=terrace(v<0?3:v<3?2:1)
    vessel(u,base,v,r,[[.66,0],[.95,.64],[1,1.4],[.84,1.8],[.57,2],[.66,2.12],[.49,2.13],[.45,.94],[0,.94]],
      [0x45594c,0x85522f,0x453631][i%3])
    vessel(u,base,v,r,[[.84,1.8],[.95,1.74],[.956,1.65]],0xc59254)
    if(i%2===0)vessel(u,base,v,r,[[.74,2.09],[.74,2.27],[.21,2.29],[.15,2.41],[0,2.41]],wood)
  }
  for(const a of sides)for(const b of sides) {
    box(rack.x+1.57*a,y+1.1,rack.z+b*.37,.097,2.22,.091,chestnut)
    for(const h of [.48,1.04,2.12])box(rack.x,y+h,rack.z+b*.37,3.57,.121,.086,wood)
  }
  for(const h of [.53,1.09]){
    for(let j=-2;j<=2;j++)box(rack.x,y+h,rack.z+j*.155,3.32,.052,.14,chestnut)
    for(const j of [-1,0,1]){
      const u=rack.x+j
      vessel(u,y+h+.02,rack.z,.46,[[0,.04],[.9,.04],[1,.32],[.93,.31],[.89,.14],[0,.14]],0xca904a)
      for(let k=0;k<31;k++) {
        const a=k*2.4,r=.048*Math.sqrt(k)
        box(u+r*Math.cos(a),y+h+.105+.045*rand(),rack.z+r*Math.sin(a),.037,.039,.26,
          j===1?0xd58432:j===0?0x979447:0xb3a363,a)
      }
    }
  }
  for(let j=-3;j<=3;j++) {
    const u=rack.x+j*.456
    box(u,y+1.97,rack.z+.385,.012,.28,.012,ink)
    for(let k=0;k<7;k++){
      const a=rand()*.23-.115
      line([point(u,y+1.9,rack.z+.38),point(u+.63*a,y+1.68,rack.z+.39+.23*a),
        point(u+a,y+1.49-.16*rand(),rack.z+.41+rand()*.07)],.018,j%2?0xbe8946:0x939648)
    }
    box(u,y+1.82,rack.z+.39,.124,.049,.113,0x8b301f)
  }
  function lantern(u:number,v:number,base:number) {
    box(u,base+.45,v,.154,.94,.151,wood)
    box(u,base+.96,v,.36,.46,.33,0xffcb71)
    for (const s of sides)for(const k of sides)box(u+s*.173,base+.98,v+.16*k,.046,.5,.043,ink)
    for (const h of [.71,1.21])box(u,base+h,v,.48,.085,.48,ink)
    box(u,base+1.28,v,.32,.103,.32,chestnut)
  }
  lantern(-2.04,8.69,1.48)
  lantern(2.04,8.69,1.48)
  lantern(-2.3,-7.34,4.2)
  // Exposed rock around the head of the spring, with a cleft for the fall.
  for (const [x,y,z,w,h,d] of [
    [16.7,5.3,-9.5,5.8,7.8,4.3],[13.6,5,-11.7,3.8,6.1,3.4],
    [19.6,3.5,-5.9,3.7,8.2,3.6],[12.7,3.1,-7.8,2,5.6,2.2],
    [17,1.5,-13.8,5.9,8.8,4.7],[19.1,.7,-1.2,3.4,4.6,3.7],
    [-19,1,-17.65,2.8,6.7,3.1],[-18.88,.6,3.5,2.4,3.2,1.88],
  ])rock(x,y,z,w,h,d,1)
  for(let i=0;i<54;i++){
    const a=i*2.4, k=rand()
    rock(11.56+5.94*Math.cos(a),.05, .75+7.21*Math.sin(a),.38+k*.65,.3+k*.83,.54+k*.78)
  }
  for(let i=0;i<17;i++) {
    const h=rand()
    rock(5.73,1.23,-8.63+i*1.03,.61+h,1.26+h*1.34,.65+h*.58)
  }
  // The worn, upright stone at the water's edge carries the vertical seal.
  block(9.43,1.61,7.37,1.35,3.14,.88,0x88836b,19,-.48)
  rock(9.43,2.96,7.37,.82,.49,.58)
  for(let i=0;i<8;i++)rock(9.43+.88*Math.cos(i),.26,7.37+.58*Math.sin(i),.37+rand()*.42,.29+rand()*.49,.52)
  for (let i=0;i<24;i++){
    const v=8.87-i*1.16
    rock(-20.48,terrace(v>2.82?1:v>-3.68?2:3)-.65,v,1.23,1.27+rand()*2.17,1.6)
    if(i<12)rock(-19.52+i*1.77,2.41,-18.37,1.89,2.29+rand()*2.41,1.01)
  }
  for(const [u,v,w,h,d] of [[-5.49,5.74,1.36,1.57,1.14],[-6.28,6.35,1.07,.97,.9],
    [-4.77,6.36,.68,.83,.73],[-4.79,4.87,.69,.76,.84]]) rock(u,1.24,v,w,h,d,1)

  // Bend the trail, including individual slabs, over the terrain triangles.
  // A single strip of worn earth shows through the gaps in the paving.
  const strip:number[] = []
  function pathVertex(side:number,z:number) {
    const x = gardenPathX(z) + side
    const edge = Math.abs(side) > 1.8
    strip.push(x,gardenPathLevel(x,z)-(edge ? .045 : .012),z)
  }
  const across = [-1.93,-1.28,0,1.28,1.93]
  for(let z=gardenPathStart;z<85;z+=.5) {
    for(let i=1;i<across.length;i++){
      const a=across[i-1], b=across[i]
      pathVertex(a,z); pathVertex(a,z+.5); pathVertex(b,z)
      pathVertex(b,z); pathVertex(a,z+.5); pathVertex(b,z+.5)
    }
  }
  const track = new T.BufferGeometry()
  track.setAttribute('position',new T.Float32BufferAttribute(strip,3))
  track.computeVertexNormals()
  paint(track,0x967553,18)

  for(let z=17.98;z<86;z+=.83) {
    for(const side of sides) {
      if(z>68 && rand()<(z-68)/24)continue
      const slab = new T.CylinderGeometry(.96,1,.098,6)
      slab.rotateY(rand()*2).scale(.54+.24*rand(),1,.36+.19*rand())
      const p=slab.attributes.position
      const offset=side*(.52+.22*rand()), v=z+.12*rand()
      for(let i=0;i<p.count;i++) {
        const b=v+p.getZ(i), a=gardenPathX(b)+offset+p.getX(i)
        p.setXYZ(i,a,gardenPathLevel(a,b)+p.getY(i)-.02,b)
      }
      slab.computeVertexNormals()
      paint(slab.toNonIndexed(),[0xa7957b,0x907e64,0xa89e8b,0xb3a48b][Math.floor(rand()*4)],19)
    }
  }

  // The lower fence ends in two lamps framing the open path. Short rails
  // reappear only on the outside of bends, leaving the view down-valley clear.
  function rail(posts:T.Vector3[]) {
    for (const {x,y,z} of posts) {
      box(x,y+.37,z,.138,1.02,.14,wood,.12)
      box(x,y+.82,z,.175,.064,.175,chestnut)
    }
    for (const h of [.34,.71]) line(posts.map(p=>point(p.x,p.y+h,p.z)),.055,chestnut)
  }
  for(const side of sides){
    lantern(side*3.42,18.67,0)
    rail(Array.from({length:10},(_,i)=>point(side*(4.03+i*1.75),0,18.56)))
  }
  for(const [side,start,count] of [[1,31,7],[-1,46,6],[1,57,6],[-1,65,5],[1,84,6],[-1,86,5]]) {
    const posts=Array.from({length:count},(_,i)=>{
      const z=start+i*1.55, x=gardenPathX(z)+side*(gardenPathWidth(z)+.53)
      return point(x,gardenPathGround(x,z),z)
    })
    rail(posts)
    const {x,y,z}=posts[0]
    lantern(x,z,y)
  }
  for(let i=0;i<56;i++){
    const z=22+76*rand()
    const x=gardenPathX(z)+(i%2?1:-1)*(gardenPathWidth(z)+1.5+rand()*2.7)
    rock(x,gardenPathGround(x,z)-.18,z,.56+rand()*.84,.44+rand()*.75,.45+.59*rand())
  }
}

// Seen above the northern pass, outside the playable circle. Jagged spurs
// share one mesh with the hanging rock and the little shelves of pine.
export function hangingPeaks({paint}: Pick<Tools,'paint'>) {
  let seed=478
  const rand=()=> (seed=seed*16807%2147483647) / 2147483647
  for (const [x,y,z,r] of [[-234,415,-482,32],[-110,378,-533,15],[41,446,-506,37],[199,435,-617,23]]) {
    for (let j=0;j<19;j++) {
      const a=j*2.4, h=j? .36+rand()*1.95 : 3.11
      const dx=j ? .79*Math.cos(a) : 0, dz=j ? .77*Math.sin(a) : 0
      const radius=j ? .12+.24*rand() : .93
      const g=new T.CylinderGeometry(1,.04,1,j?6:14,6)
      const p=g.attributes.position
      for(let i=0;i<p.count;i++){
        const t=p.getY(i)+.5, u=p.getX(i),v=p.getZ(i)
        const b=radius*(1.22+.48*Math.sin(8*t+j+v*2)*Math.cos(u*5+a)-.31*t**7)
        p.setXYZ(i,x+r*(dx*(.48+.52*t)+u*b+.21*t),y+r*(h*(t-1)+.17*u+.12*v),z+r*(dz*(.6+.4*t)+v*b))
      }
      const flat=g.toNonIndexed()
      flat.computeVertexNormals()
      paint(flat,j%2?0x91856e:0x736b5b,20)
    }
    for(let i=0;i<77;i++) {
      const a=2.4*i,d=.9*Math.sqrt(rand())
      const u=x+r*(.21+d*Math.cos(a)),v=z+r*d*Math.sin(a)
      const w=(.077+.15*rand())*r,h=(.084+.18*rand())*r
      const base=y+.11*r*(1-d)+.096*(u-x)
      paint(new T.DodecahedronGeometry(1).scale(w,h*.71,w).translate(u,base,v),
        [0x354031,0x586335,0x464c2a][i%3])
      if(i%5===0) {
        paint(new T.CylinderGeometry(.18,.49,h*1.5,5).translate(u,base+h*.7,v).toNonIndexed(),wood)
        for(const k of [1,1.46])paint(new T.IcosahedronGeometry(1).scale(w*.89,h*.36,w)
          .translate(u+.17*k*w,base+h*k,v),0x334c36)
      }
    }
  }
}
