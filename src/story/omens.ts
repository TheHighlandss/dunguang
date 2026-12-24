import type { Flight } from '../flight/flight.ts'
import type { Tales, Secret } from './tales.ts'
import * as T from 'three'
import { ancientTree } from '../world/valley.ts'
import { ferryPose } from '../ferry/ferry.ts'

const { smoothstep } = T.MathUtils

// Crease each side separately so the inked flight feathers hinge at the spine.
function paperCrane() {
  type Face = [number, number[], number[], number[]]
  const bird = new T.Group()
  function fold(faces: Face[], parent: T.Object3D) {
    const vertices = [], colors = [], c = new T.Color()
    for (const [color, a, b, d] of faces) {
      vertices.push(...a, ...b, ...d)
      c.setHex(color)
      for (let i = 0; i < 3; i++) colors.push(c.r, c.g, c.b)
    }
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
    geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    const mesh = new T.Mesh(geometry, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }))
    parent.add(mesh)
    return mesh
  }
  const body: Face[] = []
  for (const side of [-1, 1]) {
    const a = [0, 0, -0.22], b = [0, 0, 0.22], c = [0.072 * side, 0, 0.03]
    const neck = [0, 0.32, -0.39], head = [0.012 * side, 0.255, -0.37]
    const tip = [side * 0.63, 0.05, 0.15], ridge = [side * 0.38, 0.09, 0.02]
    body.push(
      [0xf6d694, a, c, [0, 0.18, 0.04]], [0xfff5ce, b, c, [0, 0.18, 0.04]],
      [0xf7b75c, a, b, c], [0xfff9df, c, a, neck], [0xca8d4d, c, neck, head],
      [0xc94f29, neck, head, [0, 0.2, -0.53]], [0xffe9bb, c, b, [0, 0.29, 0.58]]
    )
    fold([[0xfffbea, a, ridge, c], [0xdfc78e, ridge, c, b], [0xffedbd, ridge, b, tip],
      [0xe78736, a, ridge, tip], [0xfff8d4, a, [0.41 * side, 0.04, -0.072], ridge]], bird)
  }
  fold(body, bird)
  return bird as T.Group & { children: T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>[] }
}

function flap(bird: T.Object3D, t: number) {
  const angle = Math.sin(t * 6.2) * 0.42 + 0.23
  bird.children[0].rotation.z = -angle
  bird.children[1].rotation.z = angle
}

function carp() {
  const fish = new T.Group()
  const gold = new T.MeshStandardMaterial({ color: 0xffbf39, emissive: 0xbe5611, roughness: 0.32 })
  const body = new T.Mesh(new T.SphereGeometry(1, 14, 8), gold)
  body.scale.set(0.29, 0.39, 1.1)
  fish.add(body)
  for (const sign of [-1, 1]) {
    const fin = new T.Mesh(new T.ConeGeometry(0.29, 0.84, 4), gold)
    fin.position.set(0, sign * 0.18, 1.23)
    fin.rotation.x = -Math.PI / 2 + sign * 0.59
    fin.scale.x = 0.18
    fish.add(fin)
    const eye = new T.Mesh(new T.SphereGeometry(0.067, 8, 6), new T.MeshBasicMaterial({ color: 0x351509 }))
    eye.position.set(sign * 0.18, 0.1, -0.77)
    fish.add(eye)
  }
  return fish
}

export function makeOmens(scene: T.Scene, tales: Tales) {
  const courier = paperCrane()
  const flock = new T.Group()
  const fish = carp()
  const ripple = new T.Mesh(
    new T.RingGeometry(0.973, 1, 72).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ color: 0xffefb9, transparent: true, depthWrite: false, side: T.DoubleSide })
  )
  for (let i = 0; i < 3; i++) flock.add(courier.clone())
  for (let i = 0; i < 2; i++) courier.children[i].material = courier.children[i].material.clone()
  const n = 92, positions = new T.BufferAttribute(new Float32Array(n * 3), 3)
  const light = new T.ShaderMaterial({
    uniforms: { tint: { value: new T.Color() }, strength: { value: 0 } },
    transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: `
      uniform float strength;
      void main() {
        vec4 v=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*v;
        gl_PointSize=clamp(115.*strength/max(1.,-v.z),1.,32.);
      }`,
    fragmentShader: `
      uniform vec3 tint;
      uniform float strength;
      void main(){
        vec2 p=gl_PointCoord-.5;
        float r=dot(p,p);
        gl_FragColor=vec4(tint,strength*(exp(-r*23.)*.4+exp(-r*170.)));
      }`,
  })
  const motes = new T.Points(new T.BufferGeometry().setAttribute('position', positions), light)
  motes.frustumCulled = false
  scene.add(courier, flock, motes, fish, ripple)
  const origin = new T.Vector3(), forward = new T.Vector3(), frame = new T.Object3D()
  let last: Secret | undefined, since = -100, wing: number | undefined
  function trigger(id: Secret, flight: Flight) {
    last = id
    since = flight.time
    origin.copy(flight.position)
    forward.set(Math.sin(flight.yaw), 0, -Math.cos(flight.yaw))
    if (id === 'tree') origin.set(ancientTree.x, origin.y, ancientTree.z)
    if (id === 'spring') {
      origin.addScaledVector(forward, 16).setY(0)
      origin.x += 5 * forward.z
      origin.z -= 5 * forward.x
    }
    light.uniforms.tint.value.setHex(id === 'moon' ? 0xa3fff5 : id === 'tree' ? 0xfff480 : 0xffbd53)
  }
  function update(flight: Flight, firstPerson: boolean, reading: boolean) {
    const { time, position: p, yaw } = flight
    const companion = tales.finished && tales.companion && flight.airborne
    const waiting = !tales.moving && !tales.revisited && p.distanceToSquared(tales.anchor) < 145 ** 2
    courier.visible = !reading && (companion || waiting)
    if (courier.visible) {
      const hue = tales.stage === 'garden' ? 0x52e8cf : tales.stage === 'lecture' ? 0xff764d : 0xffef9c
      if (hue !== wing) {
        wing = hue
        for (let i = 0; i < 2; i++) {
          courier.children[i].material.color.setHex(wing)
        }
      }
      if (companion) {
        const side = 1.74 + Math.sin(time * 1.8) * 0.23
        const ahead = firstPerson ? 2.7 : 0.54
        const across = ahead * Math.cos(flight.pitch)
        courier.position.set(p.x + side * Math.cos(yaw) + across * Math.sin(yaw),
          p.y + 1.46 + Math.sin(time * 3) * 0.19 + ahead * Math.sin(flight.pitch),
          p.z + side * Math.sin(yaw) - across * Math.cos(yaw))
        courier.rotation.set(flight.pitch * 0.7, -yaw, -0.18 * flight.turn, 'YXZ')
        courier.scale.setScalar(firstPerson ? 0.52 : 0.75)
      } else {
        courier.position.copy(tales.anchor)
        courier.position.y += (tales.actor ? 2.67 : 1.7) + 0.14 * Math.sin(2.8 * time)
        courier.rotation.set(0, Math.PI * 0.69 + Math.sin(time * 1.4) * 0.38, 0)
        courier.scale.setScalar(tales.actor ? 0.66 : 0.88)
      }
      flap(courier, time)
    }
    const t = time - since
    flock.visible = last === 'bow' && t < 7
    fish.visible = ripple.visible = last === 'spring' && t < 5.4
    motes.visible = t >= 0 && t < 7 && !flock.visible
    if (flock.visible) {
      ferryPose(time, frame)
      flock.position.copy(frame.position)
      flock.quaternion.copy(frame.quaternion)
      flock.children.forEach((bird, i) => {
        const a = Math.max(0, t - i * 0.34)
        const side = i === 0 ? -1 : 1
        bird.position.set(19 + a * 6.2, 3.25 + a * (i === 1 ? 1.7 : 1.1), side * (3.4 + a * (i === 2 ? 2.7 : 1.4)))
        bird.rotation.y = -Math.PI / 2 - side * 0.3
        bird.scale.setScalar((i === 1 ? 1.3 : 1) * (1 - smoothstep(t, 5, 7)))
        flap(bird, a)
      })
    }
    if (!motes.visible) return
    if (fish.visible) {
      const u = (t % 1.8) / 1.8
      fish.position.copy(origin).addScaledVector(forward, 5 * t)
      fish.position.y = 25 * u * (1 - u) - 0.7
      fish.rotation.set(Math.atan2(25 * (1 - 2 * u), 9), Math.atan2(-forward.x, -forward.z), 0.3, 'YXZ')
      ripple.position.copy(origin).addScaledVector(forward, Math.floor(t / 1.8) * 9).setY(0.14)
      ripple.scale.setScalar(0.4 + u * 6)
      ripple.material.opacity = (1 - u) * 0.84
    }
    const tree = last === 'tree', bridge = last === 'bridge'
    motes.position.copy(origin)
    if (bridge) motes.position.addScaledVector(forward, t * 20 + 4)
    if (last === 'spring') motes.position.addScaledVector(forward, Math.min(t, 5.4) * 5)
    light.uniforms.strength.value = (bridge ? 2.6 : 1.24) * (1 - smoothstep(t, bridge ? 0.5 : 4.8, bridge ? 2 : 7))
    for (let i = 0; i < n; i++) {
      const a = i * 2.4 + t * (0.36 + 0.02 * (i % 12))
      const r = (tree ? 5 : 0.3) + (i % 13) * (bridge ? 0.87 : 0.48)
      const y = 0.25 + (tree ? 1.6 : 0.54) * (t + Math.sin(i + t) + (i % 4) * 0.55)
      positions.setXYZ(i, Math.sin(a) * r, y, Math.cos(a) * r)
    }
    positions.needsUpdate = true
  }
  return { trigger, update }
}
