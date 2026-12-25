import * as T from 'three'
import { bankX, bankZ } from '../ravine.ts'
import { ground } from '../valley.ts'
import { Hide } from './fur.ts'

const { clamp, damp, smoothstep } = T.MathUtils
const { sin, cos, atan2, hypot, acos, PI } = Math
const earth = (s: number, v: number) => ground(bankX(s,v), bankZ(s,v))

function sika(material: T.Material, pale: boolean, calf: boolean) {
  const hide = new Hide(), body = hide.root
  const red = pale ? 0xe3d6be : 0xa15a32, brown = pale ? 0xafa28b : 0x71381d
  const sand = pale ? 0xf6ebd0 : 0xc38551, cream = 0xffebc9
  const neck = hide.bone('neck', body, 0,1.02,.34)
  const poll = hide.bone('poll', neck, 0,1.466,.595)
  const tail = hide.bone('tail', body, 0,1.12,-.515)
  hide.loft('z', [
    [0,1.03,-.59,.012,.025,cream,body], [0,1.018,-.555,.108,.148,cream,body],
    [0,.991,-.482,.181,.224,0xffffff,body], [0,.994,-.355,.212,.258,0xffffff,body],
    [0,.981,-.248,.198,.239,0xffffff,body], [0,.96,-.129,.19,.23,0xffffff,body],
    [0,.944,.01,.205,.264,0xffffff,body], [0,.953,.15,.213,.28,0xffffff,body],
    [0,.978,.295,.201,.293,0xffffff,body], [0,.988,.417,.168,.242,0xffffff,body],
    [0,.988,.514,.108,.165,0xe5bd94,body], [0,1.04,.553,.01,.028,sand,body]
  ],24,pale ? 2 : 1)
  hide.loft('y', [
    [0,.86,.324,.127,.164,brown,body],[0,1.005,.34,.166,.193,red,neck,.13],
    [0,1.106,.36,.157,.203,red,neck,.54],[0,1.186,.397,.135,.185,red,neck,.86],
    [0,1.275,.459,.103,.145,red,neck],[0,1.384,.527,.086,.121,sand,neck],
    [0,1.482,.567,.079,.089,brown,poll,.44],[0,1.526,.576,.05,.062,brown,poll]
  ],18)
  hide.loft('y',[
    [0,1.1,.553,.015,.011,red,neck,.61],[0,1.27,.59,.049,.023,sand,neck],
    [0,1.345,.632,.054,.029,cream,neck],[0,1.406,.668,.052,.024,cream,poll,.52]
  ])
  hide.loft('z',[
    [0,1.499,.493,.018,.036,brown,poll],[0,1.51,.548,.09,.098,brown,poll],
    [0,1.505,.615,.108,.124,red,poll],[0,1.49,.682,.101,.122,red,poll],
    [0,1.473,.727,.085,.102,sand,poll],[0,1.455,.78,.063,.078,red,poll],
    [0,1.42,.864,.055,.057,sand,poll],[0,1.415,.891,.045,.046,brown,poll],
    [0,1.414,.908,.026,.023,0x37231c,poll]
  ],20)
  hide.loft('z',[
    [0,1.373,.668,.033,.007,sand,poll],[0,1.37,.755,.048,.033,cream,poll],
    [0,1.359,.863,.05,.022,cream,poll],[0,1.365,.89,.022,.008,brown,poll]
  ])
  hide.oval(poll,0x261c1c,0,1.425,.895,.057,.035,.034)
  hide.oval(poll,0x100f0e,0,1.383,.872,.051,.006,.027)
  hide.loft('y',[
    [0,1.148,-.506,.027,.026,brown,tail],[0,1.094,-.578,.056,.043,brown,tail],
    [0,1.014,-.62,.046,.034,cream,tail],[0,.974,-.64,.014,.008,cream,tail]
  ])
  const eyes = [], ears = []
  for (const side of [-1,1]) {
    const eye = hide.bone('eye',poll,side*.092,1.511,.711)
    eyes.push(eye)
    hide.oval(poll,0x181411,.04*side,1.423,.917,.014,.01,.01,8)
    hide.oval(poll,sand,.078*side,1.51,.716,.024,.034,.05)
    hide.oval(eye,0x392112,.088*side,1.516,.723,.023,.024,.038)
    hide.oval(eye,0x150f0b,.096*side,1.516,.733,.018,.019,.027)
    hide.oval(eye,0xfff2db,.107*side,1.524,.749,.004,.004,.005,6)
    const ear = hide.bone('ear',poll,side*.064,1.578,.574)
    ears.push(ear)
    hide.loft('y', [
      [.048*side,1.56,.58,.024,.018,brown,ear],[.088*side,1.62,.565,.04,.028,red,ear],
      [.142*side,1.68,.541,.058,.04,sand,ear],[.191*side,1.744,.514,.043,.03,brown,ear],
      [.225*side,1.796,.499,.003,.003,0x563019,ear]
    ])
    hide.loft('y', [
      [.082*side,1.604,.582,.01,.009,brown,ear],[.128*side,1.665,.58,.039,.009,cream,ear],
      [.163*side,1.707,.563,.036,.009,0xbd8e6c,ear],[.209*side,1.77,.526,.002,.003,sand,ear]
    ],8)
    if (pale) {
      hide.loft('y',[
        [.046*side,1.594,.632,.021,.018,0x6c4932,poll],[.076*side,1.711,.606,.028,.023,0x90653f,poll],
        [.131*side,1.811,.487,.022,.022,0xad855d,poll],[.198*side,1.924,.421,.017,.018,0xcdab78,poll],
        [.216*side,2.036,.451,.011,.012,cream,poll],[.206*side,2.128,.503,.001,.001,cream,poll]
      ],9)
      for (let i=0;i<3;i++) {
        const x = (.068+i*.062)*side, z = [.61,.488,.425][i], y = 1.689+i*.114
        hide.loft('y',[
          [x,y,z,.019,.022,0x916339,poll],[x+.031*side,y+.066,z+.083,.014,.017,0xb58f61,poll],
          [x+.042*side,y+.146,z+.128,.002,.002,cream,poll]
        ],7)
      }
    }
  }
  const legs = []
  for (const end of [-1,1]) for (const side of [-1,1]) {
    const rear = end < 0
    const x = .118 * side, z = rear ? -.364 : .348
    const h = .923, kneeY = rear ? .424 : .457, ankleY = .075
    const offset = rear ? -.131 : .018
    const kneeZ = z + offset
    const thigh = hide.bone(rear ? 'hip' : 'shoulder',body,x,h,z)
    const shank = hide.bone(rear ? 'hock' : 'knee',thigh,x,kneeY,kneeZ)
    const hoof = hide.bone('hoof',shank,x,ankleY,z)
    hide.loft('y', [
      [x*.68,1.123,z,.07,.093,red,thigh,0],[x*.95,.985,z,.092,.161,red,thigh,.19],
      [x,.838,z,.087,rear?.15:.104,red,thigh,.68],
      [x,.719,z+(rear?.072:-.04),.071,rear?.097:.079,red,thigh],
      [x,.602,z+(rear?.003:-.01),.052,.063,sand,thigh],
      [x,kneeY+.046,kneeZ,.033,.041,sand,thigh],
      [x,kneeY,kneeZ,.034,.043,brown,shank,.5],
      [x,kneeY-.052,kneeZ-offset*.13,.026,.028,sand,shank],
      [x,.148,z+offset*.2,.019,.023,sand,shank],
      [x,.098,z-.003,.025,.032,brown,shank],[x,ankleY,z,.023,.026,brown,hoof,.53],
      [x,.046,z+.011,.024,.035,0x39231a,hoof]
    ],10)
    for(const toe of [-1,1]) {
      const u = x+toe*.014
      hide.loft('y',[
        [u,.059,z,.013,.024,0x4f3727,hoof],[u,.032,z+.015,.018,.048,0x38271f,hoof],
        [u,.002,z+.026,.018,.055,0x181515,hoof],[u,.001,z+.026,.001,.002,0x181515,hoof]
      ],7)
    }
    const a = hypot(h-kneeY,offset), b = hypot(kneeY-ankleY,offset)
    const top = atan2(-offset,h-kneeY), low = atan2(offset,kneeY-ankleY)
    const bend = rear ? 1 : -1
    const phase = (side > 0 ? .5 : 0) + (rear ? .22 : 0)
    legs.push({ thigh, shank, hoof, a, b, top, low, bend, phase, x, z, h, ankleY })
  }
  const mesh = hide.bind(material, 1.78)
  mesh.name = pale ? '白鹿' : calf ? '幼鹿' : '梅花鹿'
  return { mesh, neck, poll, tail, eyes, ears, legs }
}

function deer(parent: T.Group, material: T.Material, shadow: T.Mesh, s: number, v: number, size: number, index: number) {
  const { mesh, neck, poll, tail, eyes, ears, legs } = sika(material, index === 2, index === 1)
  mesh.scale.setScalar(size)
  shadow.scale.setScalar(size)
  parent.add(mesh, shadow)
  const home = [-1.28,.54,-1.04][index]
  const flight = [-2.58,-2.83,-2.04][index]
  const length = [15.4,14.1,11][index]
  let alert = -100, last = -1, quiet = 0, returning = -1, attention = 0
  const phase = index * 2.31
  return (ps: number, pv: number, height: number, time: number, speed: number) => {
    const distance = hypot(ps - s, pv - v, height - 2)
    mesh.visible = distance < 118
    shadow.visible = distance < 46
    if (!mesh.visible) return
    if (time < last || time - last > 5) {
      alert = -100
      returning = -1
      attention = 1 - smoothstep(distance,8,19)
    }
    const dt = clamp(time - last, 0, .1)
    last = time
    if (distance < (speed > 12 ? 25 : 6.7) && alert < 0) {
      alert = time + index * .14
      quiet = 0
    }
    const age = time - alert
    if (alert >= 0 && age > 3) {
      quiet = distance > 14 ? quiet + dt : 0
      if (returning < 0 && quiet > 3.8) returning = time
    }
    const walk = returning < 0 ? 0 : time - returning
    const duration = 11 + index
    const away = alert < 0 ? 0 : smoothstep(age,.51,3.21) - smoothstep(walk,.74,duration)
    const dist = length * away
    const stride = 1.51 * size, bound = 2.94 * size
    const travel = returning < 0 ? dist / bound : length / bound + (length - dist) / stride
    const moving = (smoothstep(age,.4,.86) - smoothstep(age,2.62,3.42)) +
      (smoothstep(walk,.46,1.58) - smoothstep(walk,duration-1.32,duration+.14))
    const running = returning < 0 ? moving : 0
    const u = s + sin(flight) * dist, w = v + cos(flight) * dist
    const yaw = home + (flight - home) * (smoothstep(age,.16,.65) - smoothstep(walk,duration-.15,duration+.66))
      + PI * (smoothstep(walk,0,.84) - smoothstep(walk,duration-.15,duration+.66))
    const dir = alert < 0 ? home : yaw
    if (walk > duration+.66) {
      alert = -100
      returning = -1
    }
    const dx = sin(dir), dz = cos(dir)
    const slope = earth(u+.45*dx,w+.45*dz) - earth(u-.45*dx,w-.45*dz)
    const tilt = -atan2(slope,.9)
    const step = travel * 2 * PI
    const breath = sin(time * 2.32 + phase)
    const rise = .006*breath + running*(.064-.093*cos(step)) + .024*moving*sin(2*step)
    const crossSlope = atan2(earth(u+.3*dz,w-.3*dx)-earth(u-.3*dz,w+.3*dx),.6)
    const roll = clamp(crossSlope,-.3,.3) + .018*moving*sin(step)
    const y = earth(u,w) + size*(rise-.018)
    mesh.position.set(u,y,w)
    mesh.rotation.set(tilt + running*.092*sin(step),dir,roll,'YXZ')
    if (shadow.visible) {
      shadow.position.set(u, y - size*rise + .045, w)
      shadow.rotation.set(tilt,dir,crossSlope,'YXZ')
    }

    // The poll counter-rotates while grazing. Ears flick at separate times.
    const look = atan2(ps-u,pv-w) - dir
    const interest = 1 - smoothstep(hypot(ps-u,pv-w,height-y-1),8,19)
    attention = damp(attention, interest, 6, dt)
    const vigilant = alert < 0 ? 0 : smoothstep(age,0,.23) - smoothstep(age,3.9,5.62)
    const graze = (1-Math.max(attention,vigilant))*(1-moving)*smoothstep(sin(time*.66+phase),-.11,.48)
    const turn = .16*sin(.91*time+phase) + (1-running)*attention*clamp(atan2(sin(look),cos(look)),-.63,.63)
    neck.rotation.set(graze*1.79 + .48*running + .036*breath,turn*.44,0,'YXZ')
    poll.rotation.set(-.96*graze-.42*running+.048*sin(1.59*time+phase)-tilt*.56,turn*.56,.04*breath)
    tail.rotation.x = .073*sin(3*time+phase) + .94*running
    tail.rotation.z = .42 * sin(5*time) * smoothstep(sin(1.8*time+phase),.52,1)
    const blink = 1 - .97 * smoothstep(sin(time*1.39+phase),.994,1)
    for (let i=0; i<2; i++) {
      eyes[i].scale.y = blink
      const flick = smoothstep(sin(2.65*time + 4*i + phase),.89,1)
      ears[i].rotation.set(.62*flick - .76*running + .23*graze,.28*sin(1.7*time+i*2+phase),.09*breath)
    }

    // Distance, not elapsed time, determines footfall. The planted part of
    // each cycle travels back at ground speed. The hock folds behind the
    // animal while the carpal joint folds forward.
    for (const leg of legs) {
      const cycle = (travel + leg.phase + (leg.bend > 0 ? .23 : 0)*running) % 1
      const stance = .53 - .258 * running
      const swing = clamp((cycle - stance) / (1 - stance),0,1)
      const reach = returning < 0 ? bound : stride
      const forward = (stance*.5 - cycle + smoothstep(swing,0,1))*reach/size*moving
      const lift = (.138 + .236*running) * sin(PI*swing) * moving
      const z = leg.z + forward
      const floor = earth(u+size*(dx*z+dz*leg.x), w+size*(dz*z-dx*leg.x))
      const groundOffset = (floor-y)/size - slope*z/.9 - leg.x*sin(roll)
      const drop = leg.h - leg.ankleY - lift - groundOffset
      const d = clamp(hypot(forward,drop),.15,leg.a+leg.b-.0001)
      const heading = atan2(-forward,drop)
      const upper = heading + leg.bend*acos(clamp((d*d+leg.a**2-leg.b**2)/(2*d*leg.a),-1,1)) - leg.top
      const lower = heading - leg.bend*acos(clamp((d*d+leg.b**2-leg.a**2)/(2*d*leg.b),-1,1)) - leg.low
      leg.thigh.rotation.x = upper
      leg.shank.rotation.x = lower - upper
      leg.hoof.rotation.x = -lower + 1.8*lift
    }
  }
}

export function deerHerd(parent: T.Group, material: T.Material) {
  const shade = new T.Mesh(new T.PlaneGeometry(1.45,2.24).rotateX(-PI/2), new T.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: `
      varying vec2 p;
      void main(){
        p=uv-.5;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec2 p;
      void main(){
        gl_FragColor=vec4(.04,.038,.024,.58*(1.-smoothstep(.025,.49,length(p))));
      }`
  }))
  const herd = [
    deer(parent,material,shade,-34,-14.5,1.09,0),
    deer(parent,material,shade.clone(),-31,-14.9,.76,1),
    deer(parent,material,shade.clone(),130,-61.9,1.08,2)
  ]
  return (s: number, v: number, y: number, time: number, speed: number) => {
    for (const update of herd) update(s,v,y,time,speed)
  }
}
