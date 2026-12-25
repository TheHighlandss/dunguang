import * as T from 'three'
import { Hide } from './fur.ts'

const { sin, cos, PI } = Math
const { smoothstep } = T.MathUtils

// Facing the stream. The near hand holds the fruit, the far hand braces on
// the branch. All lengths are relative to the seat on the bough.
export function macaque(tree: T.Group, material: T.Material) {
  const hide = new Hide(), hips = hide.root
  const torso = hide.bone('spine',hips,0,.22,0)
  const skull = hide.bone('head',torso,0,.572,.12)
  const arm = hide.bone('arm',torso,.151,.456,.102)
  const wrist = hide.bone('elbow',arm,.2,.239,.169)
  const coat = 0x785039, warm = 0xa27650, dark = 0x412f24, chest = 0xd4b993, skin = 0xbd7b62
  hide.loft('y',[
    [0,-.047,-.034,.047,.083,dark,hips],[0,.041,-.047,.163,.168,coat,hips],
    [0,.151,-.045,.186,.185,warm,hips],[0,.26,-.018,.167,.187,warm,torso,.46],
    [0,.395,.04,.178,.163,warm,torso],[0,.472,.075,.174,.135,coat,torso],
    [0,.526,.099,.113,.111,coat,torso],[0,.603,.124,.093,.07,dark,skull]
  ],18)
  hide.loft('y',[
    [0,.087,.098,.049,.028,coat,hips],[0,.202,.129,.11,.046,chest,torso,.3],
    [0,.361,.16,.126,.058,chest,torso],[0,.476,.18,.093,.04,chest,torso],
    [0,.55,.19,.048,.033,0xf0d0ae,skull,.5]
  ])
  hide.loft('y',[
    [0,.49,.188,.038,.031,dark,skull],[0,.544,.158,.103,.108,chest,skull],
    [0,.606,.139,.151,.156,warm,skull],[0,.698,.129,.152,.141,coat,skull],
    [0,.746,.119,.121,.114,coat,skull],[0,.797,.098,.085,.07,dark,skull],
    [0,.812,.071,.009,.012,coat,skull]
  ],20)
  hide.loft('y',[
    [0,.51,.26,.029,.033,0x714335,skull],[0,.539,.271,.066,.052,skin,skull],
    [0,.595,.26,.079,.082,skin,skull],[0,.629,.241,.108,.049,0xd29277,skull],
    [0,.709,.232,.12,.043,0xb77857,skull],[0,.732,.216,.046,.028,coat,skull]
  ],18)
  hide.oval(skull,0x55352a,0,.549,.32,.045,.004,.007)
  const eyes: T.Bone[] = []
  for (const sign of [-1,1]) {
    const eye = hide.bone('eyelid',skull,.056*sign,.647,.279)
    eyes.push(eye)
    hide.oval(skull,0x9e5c45,.147*sign,.644,.105,.035,.054,.028)
    hide.oval(skull,0xd2906c,.149*sign,.644,.129,.027,.039,.013)
    hide.loft('y',[
      [.081*sign,.525,.199,.013,.011,warm,skull],[.1*sign,.573,.207,.042,.047,chest,skull],
      [.12*sign,.631,.196,.039,.059,0xc49a70,skull],[.102*sign,.686,.196,.028,.052,warm,skull],
      [.088*sign,.721,.171,.009,.025,coat,skull]
    ])
    hide.oval(skull,0x7e4434,.052*sign,.648,.268,.046,.034,.022)
    hide.oval(eye,0x271912,.053*sign,.646,.283,.022,.016,.012)
    hide.oval(eye,0xffda99,.047*sign,.652,.298,.0035,.0035,.0035,6)
    hide.oval(skull,0x825537,.051*sign,.679,.256,.055,.012,.021)
    hide.oval(skull,0x673a30,.019*sign,.598,.338,.01,.007,.005,7)
    const x = sign*.186
    hide.loft('y',[
      [sign*.127,.058,-.008,.042,.093,dark,hips],[x,.122,.045,.077,.155,coat,hips],
      [x,.221,.136,.073,.132,warm,hips],[x,.264,.222,.063,.091,warm,hips],
      [x,.288,.237,.027,.032,coat,hips]
    ])
    hide.loft('y',[
      [x,.26,.234,.059,.058,warm,hips],[x,.175,.234,.052,.057,coat,hips],
      [sign*.161,.033,.198,.04,.054,dark,hips],[sign*.134,-.036,.211,.037,.052,dark,hips]
    ],10)
    for (let j=0;j<4;j++) hide.oval(hips,0x452e24,sign*(.106+j*.017),-.037,.244,.012,.019,.061,7)
    const shoulder = sign > 0 ? arm : torso
    const hand = sign > 0 ? wrist : torso
    hide.loft('y',[
      [sign*.113,.501,.089,.051,.057,coat,shoulder],
      [sign*.161,.443,.109,.073,.08,warm,shoulder],
      [x,.351,.141,.062,.064,coat,shoulder],
      [sign*.201,.239,.169,.046,.063,coat,hand,.47]
    ])
    if (sign > 0) {
      hide.loft('z',[
        [.198,.251,.123,.031,.042,coat,wrist],[.193,.26,.198,.051,.057,coat,wrist],
        [.161,.304,.269,.049,.051,warm,wrist],[.115,.337,.349,.028,.034,dark,wrist],
        [.083,.353,.384,.034,.02,dark,wrist]
      ])
      for (let j=0;j<4;j++) hide.oval(wrist,0x46281f,.054+j*.018,.365,.408,.012,.018,.041,7)
    } else {
      hide.loft('y',[
        [-.202,.282,.142,.041,.051,warm,torso],[-.224,.19,.193,.047,.056,coat,torso,.82],
        [-.214,.097,.304,.039,.04,dark,torso,.48],[-.19,.013,.362,.034,.037,dark,hips]
      ])
      for (let j=0;j<4;j++) hide.oval(hips,dark,-.174-j*.014,-.006,.39,.011,.024,.049,7)
    }
  }
  const base = hide.bone('tail',hips,.098,.117,-.138)
  const tip = hide.bone('tip',base,.329,-.177,-.33)
  hide.loft('y',[
    [.098,.145,-.139,.04,.035,coat,base],[.207,.108,-.226,.045,.054,warm,base],
    [.282,.045,-.286,.036,.045,coat,base],[.318,-.041,-.312,.036,.04,coat,base],
    [.329,-.177,-.33,.032,.033,coat,tip,.48],[.326,-.327,-.346,.031,.033,warm,tip],
    [.31,-.442,-.329,.028,.027,coat,tip],[.27,-.523,-.292,.02,.024,dark,tip],
    [.218,-.549,-.251,.005,.004,dark,tip]
  ],9)
  const mesh = hide.bind(material,1.25)
  mesh.name = '猕猴'
  mesh.rotation.y = PI
  mesh.position.set(0,4.64,-4.8)
  tree.add(mesh)
  const fruit = new T.Mesh(new T.SphereGeometry(.061,14,9), new T.MeshPhongMaterial({ color:0xc64717, shininess:23 }))
  fruit.name = '朱果'
  tree.add(fruit)
  const grip = new T.Vector3(-.131,.181,.226)
  const release = new T.Vector3()
  let previous = -1
  return (time: number, watch: number) => {
    const t = (time+6) % 14
    const bite = smoothstep(t,1.2,2.1)-smoothstep(t,3.51,4.62)
    const reach = 1 - smoothstep(t,0,.94) + smoothstep(t,12.76,14)
    const follow = smoothstep(t,6.04,7.08) - smoothstep(t,8.18,9.45)
    torso.rotation.x = .036*sin(time*2.4) + .19*follow - .24*reach
    skull.rotation.x = .18 + .076*sin(3*time) + .46*follow + .06*bite - .41*reach
    skull.rotation.y = (.36*sin(1.5*time) + .55*watch)*(1-bite) + .26*bite
    const rest = smoothstep(t,6.12,7.05) - smoothstep(t,11.8,12.86)
    wrist.rotation.x = -.42*bite - 1.35*reach + .89*rest
    arm.rotation.y = .59*rest
    arm.rotation.z = .055*sin(time*3.1) + 1.26*reach
    tip.rotation.x = .29*sin(time*2-.5)
    base.rotation.z = .17*sin(time*2) + .21*follow
    for (const eye of eyes) eye.scale.y = 1-.97*smoothstep(cos(time*1.88),.991,1)
    // Release from the palm, then follow an arc to the water below.
    const fall = Math.max(0,t-6)
    fruit.visible = fall < 2.14
    if (fall === 0 || previous < 0 || time < previous || time-previous > .5) {
      wrist.updateWorldMatrix(true,false)
      release.copy(grip).applyMatrix4(wrist.matrixWorld)
      tree.worldToLocal(release)
    }
    previous = time
    if (!fruit.visible) return
    const h = release.y + .46*fall - 4.9*fall*fall
    fruit.position.set(release.x-.62*fall,Math.max(.045-tree.position.y,h)-.18*smoothstep(fall,1.3,2),release.z-1.84*fall)
    fruit.rotation.x = 7*fall
    fruit.scale.setScalar(smoothstep(t,0,.23))
  }
}
