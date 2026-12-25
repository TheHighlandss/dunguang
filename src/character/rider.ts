import type { CharacterMotion, Action } from './motion.ts'
import { flyingLeaf } from './leaf.ts'
import { flyingSword } from './sword.ts'
import { fitRig } from './pose.ts'
import { traveler, type BodyProfile } from './rig.ts'
import { savedOutfit } from './wardrobe.ts'
import { dress } from './robes.ts'
import * as T from 'three'

export function makeRider(
  person: T.Object3D, portraits: T.Texture, weather: T.Vector4,
  profile: BodyProfile & { skirt?: T.BufferGeometry, environment?: T.Texture } = traveler,
  weapon = flyingSword
) {
  const root = new T.Group(),
    body = new T.Group()
  root.add(body)
  const rig = fitRig(body, person, profile)
  const { garments, pouch, wardrobe } = dress(rig, portraits, weather, profile.skirt, profile.environment)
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
  const steel = new T.Group(), leaf = new T.Group()
  blade.add(steel, leaf)
  const sword = weapon.build(steel, profile.environment)
  const sail = flyingLeaf.build(leaf, profile.environment)
  leaf.visible = false
  const green = { value: 0 }
  function useLeaf(value: boolean) {
    leaf.visible = value
    steel.visible = !value
    green.value = Number(value)
  }
  function drawSword(progress: number) {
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
    const grip = leaf.visible ? flyingLeaf.grip : weapon.grip
    gripOffset.set(0, 0, -grip * size).applyQuaternion(blade.quaternion)
    blade.position.addScaledVector(gripOffset, 1 - smoothstep(progress, 0.12, 0.38))
    blade.position.x -= 1.32 * sweep * (1 - align)
    blade.position.y -= 0.31 * smoothstep(progress, 0.26, 0.69) * (1 - align)
    blade.position.z += 0.32 * sweep * (1 - align)
  }
  // The same surface carries two thin wakes in a fast glide and an
  // expanding wave at the start of a dash. Keep the centre unobstructed.
  const time = { value: 0 },
    strength = { value: 0 },
    surge = { value: 0 },
    wave = { value: 1 }
  const veil = new T.Mesh(
    new T.PlaneGeometry(1, 1, 72, 40),
    new T.ShaderMaterial({
      uniforms: { time, strength, surge, wave, green },
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      side: T.DoubleSide,
      forceSinglePass: true,
      vertexShader: `
      varying vec2 tc;
      uniform float time, surge, wave;
      void main(){
        float s=uv.y;
        float a=uv.x*6.2831853;
        float ripple=.048*sin(3.*a-6.*s+time*2.)+.032*sin(7.*a+12.*s-time*4.);
        float crest=exp(-90.*(s-wave)*(s-wave))*sin(wave*3.14159);
        float radius=(.11+sqrt(s)*(.98+.96*surge)+crest*.36)*(1.+ripple);
        vec3 p=vec3(radius*cos(a),.07+.64*s+radius*sin(a)*(.62+.31*surge),-2.45+7.45*s);
        tc=vec2(a,s);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
      fragmentShader: `
      varying vec2 tc;
      uniform float time, strength, surge, wave, green;
      void main(){
        float a=tc.x,s=tc.y;
        float phase=a+.34*sin(6.*s-time*3.)+.15*sin(a*3.+s*9.-time*4.);
        phase+=surge*(time*2.15-4.8*s);
        float flow=.53+.47*cos(5.*a+time*7.-15.*s);
        float ribbon=abs(sin(phase));
        float edge=exp(-ribbon*48.)+.4*exp(-abs(ribbon-.096)*69.);
        float silk=exp(-ribbon*6.)*(.15+.31*flow);
        float thread=exp(-abs(sin(phase*3.+a+.29))*30.)*flow;
        float wake=abs(s-wave+.012*sin(5.*a+.3*sin(time*6.)));
        float crest=(exp(-wake*115.)+.23*exp(-wake*23.))*sin(3.14159*wave)*(.11+.29*flow);
        float fade=smoothstep(.01,.26,s)*(1.-smoothstep(.51,1.,s));
        vec3 jade=vec3(.08,.83,.79)*silk+vec3(.62,1.,.94)*edge*(.52+.43*flow);
        vec3 gold=vec3(1.,.71,.29)*(thread*.8+crest*(.64+.52*flow));
        vec3 light=mix(jade,jade.g*vec3(.58,1.,.31),green)+surge*gold+crest*vec3(.22,.81,.96);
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
  function updateEquipment(motion: CharacterMotion) {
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
      const animateMount = leaf.visible ? sail : sword
      animateMount(t, turn, motion.bladeWind, dt, reset)
    }
    contact.value = mounted
    ripple.visible = motion.contact
    ripple.scale.setScalar(0.42 + 3.8 * contact.value)
    root.rotation.y += (0.28 + 0.035 * Math.sin(t * 0.91)) * (1 - power) * mounted
    root.rotation.z = (-turn * 0.36 + 0.026 * Math.sin(t * 1.79)) * mounted
    root.rotation.z += 0.13 * motion.accelerate * (1 - dash) - 0.26 * dash + 0.28 * motion.gather
    root.rotation.x = (pitch * 0.68 + 0.018 * Math.cos(t * 2.06) - 0.059 * brake) * mounted
    strength.value = Math.max(dash, motion.accelerate * 0.74, motion.gather * 0.52)
    veil.visible = strength.value > 0.01
    surge.value = dash
    wave.value = motion.shock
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
  function animate(
    t: number, turn: number, pitch: number, power: number, dash: number, brake: number,
    dt: number, reset: boolean, action?: Action | null
  ) {
    rig.animate(t, turn, power, pitch, brake, dash, action, dt, reset)
    updateAttachments()
  }
  function setRobe(worn: boolean) {
    wardrobe.wear(savedOutfit(worn))
    rig.motion.wideSleeves = wardrobe.wideSleeve.value > 0
  }
  return { root, blade, pouch, rig, wardrobe, motion: rig.motion, update, animate, setRobe, useLeaf }
}

// The wake is emitted in the moving coordinate system of the sword.
export function makeSpray(scene: T.Scene) {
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
  return (player: T.Vector3, angle: number, t: number, speed: number) => {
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
