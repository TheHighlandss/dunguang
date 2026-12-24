import { flyingSword } from './sword.js'
import { fitRig } from './pose.js'
import { traveler } from './character/rig.ts'
import { savedOutfit } from './character/wardrobe.ts'
import { dress } from './robes.js'
import * as T from 'three'

export function makeRider(person, portraits, weather, profile = traveler, weapon = flyingSword) {
  const root = new T.Group(),
    body = new T.Group()
  root.add(body)
  const rig = fitRig(body, person, profile)
  const { garments, pouch, wardrobe } = dress(rig, portraits, weather)
  const spark = new T.Mesh(
    new T.PlaneGeometry(0.8, 0.8),
    new T.ShaderMaterial({
      uniforms: { intensity: { value: 0 } },
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `
      varying vec2 tc;
      void main(){
        tc=uv*2.-1.;
        vec4 anchor=modelViewMatrix*vec4(0.,0.,0.,1.);
        anchor.xy+=position.xy;
        anchor.z+=.064;
        gl_Position=projectionMatrix*anchor;
      }`,
      fragmentShader: `
      varying vec2 tc;
      uniform float intensity;
      void main(){
        float r=length(tc);
        float star=exp(-abs(tc.y+.32*tc.x)*58.)*exp(-3.2*r);
        float core=exp(-r*12.)+star;
        vec3 light=vec3(.18,.97,.84)*exp(-4.5*r)+vec3(1.,.89,.54)*core;
        gl_FragColor=vec4(light,intensity*(1.-smoothstep(.65,1.,r)));
      }`,
    })
  )
  pouch.add(spark)
  const gripOffset = new T.Vector3()
  const { smoothstep } = T.MathUtils
  const blade = new T.Group()
  root.add(blade)
  const sword = weapon.build(blade)
  function drawSword(progress) {
    if (progress === 1) {
      blade.position.set(0, 0, 0)
      blade.rotation.set(0, 0, 0)
      blade.scale.setScalar(1)
      return
    }
    // Keep the hilt in the opening as the tip emerges, then bank away from
    // the trailing sleeve and level out below the rider's feet.
    const emerge = smoothstep(progress, 0, 0.135)
    const sweep = smoothstep(progress, 0.095, 0.48)
    const align = smoothstep(progress, 0.46, 1)
    const grow = smoothstep(progress, 0.19, 0.91)
    const size = 0.18 * emerge + 0.82 * grow
    blade.scale.setScalar(size)
    blade.rotation.set(
      0.38 * (1 - sweep) - 0.46 * sweep * (1 - align),
      1.32 * (1 - smoothstep(progress, 0.09, 0.65)),
      1.28 * (1 - smoothstep(progress, 0.1, 0.8)),
      'YXZ'
    )
    pouch.getWorldPosition(blade.position)
    root.worldToLocal(blade.position)
    blade.position.multiplyScalar(1 - smoothstep(progress, 0.2, 0.79))
    gripOffset.set(0, 0, -weapon.grip * size).applyQuaternion(blade.quaternion)
    blade.position.addScaledVector(gripOffset, 1 - smoothstep(progress, 0.12, 0.38))
    blade.position.x -= 1.32 * sweep * (1 - align)
    blade.position.y -= 0.31 * smoothstep(progress, 0.26, 0.69) * (1 - align)
    blade.position.z += 0.32 * sweep * (1 - align)
  }
  // Sweep glints around an open cone, from the sword tip past the rider.
  const time = { value: 0 },
    strength = { value: 0 }
  const veil = new T.Mesh(
    new T.PlaneGeometry(1, 1, 72, 40),
    new T.ShaderMaterial({
      uniforms: { time, strength },
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      side: T.DoubleSide,
      forceSinglePass: true,
      vertexShader: `
      varying vec2 tc;
      uniform float time, strength;
      void main(){
        float s=uv.y;
        float a=uv.x*6.2831853;
        float radius=(.18+1.46*sqrt(s))*(.82+.18*strength+.055*sin(3.*a-6.*s+time*2.));
        vec3 p=vec3(radius*cos(a),.42+.39*s+radius*sin(a),-2.7+6.5*s);
        tc=vec2(a,s);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
      fragmentShader: `
      varying vec2 tc;
      uniform float time, strength;
      void main(){
        float a=tc.x,s=tc.y;
        float phase=a*3.-3.7*s+.28*sin(a*2.+s*7.-time*3.)+time*1.5;
        float flow=.5+.5*cos(a*5.+time*7.-12.*s);
        float silk=exp(-abs(sin(phase))*6.)*(.04+.22*flow);
        float edge=exp(-abs(sin(phase+.14))*38.)*(.16+.66*flow);
        float glint=exp(-abs(sin(a*5.-s*6.+time*1.7))*32.)*pow(1.-flow,3.);
        float fade=smoothstep(.01,.28,s)*(1.-smoothstep(.43,1.,s));
        vec3 light=vec3(.19,.99,.82)*silk+vec3(.6,1.,.96)*edge+vec3(1.,.84,.46)*glint*.68;
        gl_FragColor=vec4(light,strength*fade);
      }`,
    })
  )
  veil.frustumCulled = false
  root.add(veil)
  // A single short wave travels along the sword plane when the boots land.
  const contact = { value: 0 }
  const ripple = new T.Mesh(
    new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
    new T.ShaderMaterial({
      uniforms: { progress: contact },
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      side: T.DoubleSide,
      forceSinglePass: true,
      vertexShader: `
      varying vec2 tc;
      void main(){
        tc=uv*2.-1.;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
      fragmentShader: `
      varying vec2 tc;
      uniform float progress;
      void main(){
        float a=atan(tc.y,tc.x);
        float r=length(tc)+.012*sin(5.*a)+.007*sin(11.*a);
        float edge=exp(-abs(r-.8)*41.)*(.76+.22*sin(7.*a));
        float wave=exp(-abs(r-.77)*9.)*(.45+.3*sin(3.*a+progress*8.));
        float glow=exp(-r*3.)*1.6;
        gl_FragColor=vec4(vec3(.82,1.,.95)*edge+vec3(.16,1.,.81)*wave+vec3(1.,.85,.48)*glow,(1.-progress)*(1.-smoothstep(.85,.99,r)));
      }`,
    })
  )
  root.add(ripple)
  function updateEquipment(motion) {
    const { time: t, bank: turn, wind: power, lift: pitch, dash, brake, dt, reset, mounted, sword: approach } = motion
    spark.visible = !!motion.flare
    spark.material.uniforms.intensity.value = motion.flare
    blade.visible = approach > 0
    if (blade.visible) {
      drawSword(approach)
      if (motion.overFloor) {
        // Keep the rotating tip clear of the paving during a low dismount.
        const sweep = smoothstep(approach, 0.17, 0.52) * (1 - smoothstep(approach, 0.52, 0.96))
        blade.position.y += 0.69 * sweep
      }
      sword(t, turn, motion.bladeWind, dt, reset)
    }
    contact.value = mounted
    ripple.visible = motion.contact
    ripple.scale.setScalar(0.42 + 3.8 * contact.value)
    root.rotation.y += (0.28 + 0.035 * Math.sin(t * 0.91)) * (1 - power) * mounted
    root.rotation.z = (-turn * 0.36 + 0.026 * Math.sin(t * 1.79)) * mounted
    root.rotation.x = (pitch * 0.68 + 0.018 * Math.cos(t * 2.06) - 0.059 * brake) * mounted
    veil.visible = dash > 0.01
    strength.value = dash
    time.value = t
  }
  function updateAttachments() {
    garments(rig.motion)
    updateEquipment(rig.motion)
  }
  function update() {
    // Solve the skeleton before sampling the moving belt, hair and scabbard.
    rig.applyPose()
    updateAttachments()
  }
  // A pose can also be played directly without running a flight simulation.
  function animate(t, turn, pitch, power, dash, brake, dt, reset, action) {
    rig.animate(t, turn, power, pitch, brake, dash, action, dt, reset)
    updateAttachments()
  }
  const setRobe = worn => wardrobe.wear(savedOutfit(worn))
  return { root, blade, pouch, rig, wardrobe, motion: rig.motion, update, animate, setRobe }
}

// The wake is emitted in the moving coordinate system of the sword.
export function makeSpray(scene) {
  const geo = new T.BufferGeometry()
  const p = new T.BufferAttribute(new Float32Array(220 * 3), 3)
  geo.setAttribute('position', p)
  const material = new T.PointsMaterial({
    size: 0.037,
    transparent: true,
    depthWrite: false,
    color: 0xdeffff,
    blending: T.AdditiveBlending,
  })
  const spray = new T.Points(geo, material)
  spray.frustumCulled = false
  scene.add(spray)
  return (player, angle, t, speed) => {
    spray.visible = player.y < 5 && speed > 6
    if (!spray.visible) return
    spray.position.set(player.x, 0.04, player.z)
    const force = T.MathUtils.smoothstep(speed, 6, 97)
    material.opacity = (5 - player.y) * (0.15 + 0.085 * force)
    spray.rotation.y = angle
    for (let i = 0; i < p.count; i++) {
      const a = (i * 0.38717 + t * 2.1) % 1
      const radius = 0.16 + a * (1.3 + 0.6 * Math.sin(i) + force * 1.35)
      const lift = (1.3 + 0.87 * Math.cos(i * 7)) * (1 + 2.1 * force)
      p.setXYZ(i, i % 2 ? radius : -radius, a * (1 - a) * lift, a * (5.6 + 8 * force))
    }
    p.needsUpdate = true
  }
}
