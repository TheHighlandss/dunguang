import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { makeGuide } from '../src/drape.js'
import { fitRig } from '../src/pose.js'
import { Launch } from '../src/launch.js'
import { Flight } from '../src/flight.js'
import { herbs } from '../src/valley.js'
import { makeRider } from '../src/rider.js'
import { makeTrails } from '../src/sword.js'

async function loadPerson() {
  const data = await readFile(new URL('../src/assets/traveler.glb', import.meta.url))
  // Load the production joint hierarchy without decoding textures in Node.
  const loader = new GLTFLoader().register(() => ({
    name: 'geometryOnly',
    loadMaterial: async () => new T.MeshBasicMaterial(),
  }))
  const { scene } = await loader.parseAsync(
    data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
    ''
  )
  return scene
}

test('the rider shifts weight and opens the arms without sliding off the sword', async () => {
  const scene = await loadPerson()
  const rig = fitRig(new T.Group(), scene)
  const position = (name) => rig.joints[name].bone.getWorldPosition(new T.Vector3())
  rig.animate(0, 0, 0, 0, 0)
  const ankles = ['LeftFoot', 'RightFoot']
  const start = ankles.map(position)
  const head = position('Head'),
    wrist = position('RightHand')
  rig.animate(2, 0, 0, 0, 0)
  assert.ok(position('Head').distanceTo(head) > 0.002)
  for (const turn of [-1, 0, 1]) {
    for (let step = 0; step <= 20; step++) {
      const speed = step / 20
      rig.animate(speed * 2, turn, speed, 0.3 * turn, speed * (1 - speed))
      for (const [i, foot] of ankles.entries()) {
        assert.ok(position(foot).distanceTo(start[i]) < 0.005)
      }
    }
    assert.ok(position('Head').z < head.z - 0.12)
    assert.ok(position('RightHand').distanceTo(wrist) > 0.25)
    if (turn !== 0) {
      const balance = position('LeftHand').y - position('RightHand').y
      assert.ok(turn * balance > 0.065)
    }
    const cruisingHead = position('Head')
    rig.animate(2, turn, 1, 0.3 * turn, 0, 1)
    assert.ok(position('Head').y < cruisingHead.y - 0.15)
    assert.ok(position('Head').z < cruisingHead.z - 0.15)
    for (const [i, foot] of ankles.entries()) {
      assert.ok(position(foot).distanceTo(start[i]) < 0.005)
    }
  }
  const rider = new T.Vector3()
  const launch = new Launch(rider)
  launch.advance(1.4, 1, rider)
  rig.animate(1.4, 0, 0.54, 0, 0, 0, launch)
  for (const [i, foot] of ankles.entries()) {
    assert.ok(position(foot).y > start[i].y + 0.14)
  }
  launch.advance(0.96, 1, rider)
  assert.ok(launch.impact > 0.95)
  rig.animate(2.36, 0, 0.83, 0, 0, 0, launch)
  for (const [i, foot] of ankles.entries()) {
    assert.ok(position(foot).distanceTo(start[i]) < 0.005)
  }
})

test('the sword draws from the moving pouch, clears the body and lands level under the boots', async () => {
  const person = await loadPerson()
  const rider = makeRider(person)
  const { root, blade, pouch } = rider
  const wrist = person.getObjectByName('LeftHand')
  const mouth = new T.Vector3()
  const pommel = new T.Vector3()
  // Check world-space alignment with a translated, rotated character.
  const launch = new Launch(root.position)
  const frame = (dt) => {
    launch.advance(dt, 1, root.position)
    root.rotation.y = 0.74
    rider.animate(launch.elapsed, 0, 0.72, 0, 0, 0, dt, false, launch)
    pouch.getWorldPosition(mouth)
  }
  frame(1.17)
  assert.equal(blade.visible, false)
  assert.ok(wrist.getWorldPosition(new T.Vector3()).distanceTo(mouth) < 0.15)
  frame(0.26)
  assert.ok(blade.visible && blade.scale.x > 0 && blade.scale.x < 0.2)
  assert.ok(blade.localToWorld(pommel.set(0, 0, 1.69)).distanceTo(mouth) < 0.001)
  frame(0.3)
  assert.ok(blade.position.x < -1 && blade.scale.x > 0.35)
  frame(0.2)
  assert.ok(blade.position.y < 0 && blade.scale.x > 0.75)
  frame(0.36)
  assert.deepEqual(blade.position.toArray(), [0, 0, 0])
  assert.ok(blade.quaternion.equals(new T.Quaternion()))
  assert.equal(blade.scale.x, 1)
  rider.animate(3, 0, 0, 0, 0, 0, 0, true, new Launch(root.position))
  assert.equal(blade.visible, false)
})

test('the sword trail expires with time and clears on returning to the valley entrance', () => {
  for (const fps of [30, 60, 120]) {
    const scene = new T.Scene(),
      root = new T.Group()
    const update = makeTrails(scene),
      ribbon = scene.children[0]
    for (let frame = 0; frame <= fps; frame++) {
      root.position.z = (-36 * frame) / fps
      update(root, frame / fps, frame === 0, 0.8)
    }
    const { drawRange, attributes } = ribbon.geometry
    const length = attributes.position.getZ(drawRange.count / 3) - attributes.position.getZ(0)
    assert.ok(length > 11.5 && length < 13.3)
    update(root, 1.02, true, 0)
    assert.equal(ribbon.visible, false)
    assert.equal(drawRange.count, 0)
  }
})

test('cloth keeps its length, carries momentum through a stop, and settles across frame rates', () => {
  let reference
  for (const fps of [120, 60, 30, 20]) {
    const guide = makeGuide(0.86, 0.06, 0.5, 1.85, 24)
    const tip = guide.points.at(-1)
    let phase = 2400
    guide.advance(0, 0, 0, 0, 0, phase, true)
    const initial = tip.clone()
    const samples = []
    for (let frame = 1; frame <= 3 * fps; frame++) {
      const wind = frame <= 2 * fps ? 0.92 : 0
      phase += (2.27 + 2.73 * wind) / fps
      guide.advance(1 / fps, wind, frame > fps && wind ? 1 : 0, 0, 0, phase, false)
      let length = 0
      for (let i = 1; i < guide.points.length; i++) length += guide.points[i].distanceTo(guide.points[i - 1])
      assert.ok(Math.abs(length - 0.86) < 1e-6)
      if (frame % fps === 0) samples.push(tip.clone())
      if (frame === 1) assert.ok(tip.distanceTo(initial) < 0.19)
      if (frame === 2 * fps + 1) assert.ok(tip.z > 0.5)
    }
    assert.ok(samples[0].z > 0.57)
    assert.ok(samples[2].y < -0.74)
    if (reference)
      for (const [i, sample] of samples.entries()) assert.ok(sample.distanceTo(reference[i]) < 0.015)
    reference = samples
  }
})

test('the same blade returns to the belt and emerges from the pouch after walking', async () => {
  const person = await loadPerson()
  const rider = makeRider(person)
  const { root, pouch, blade } = rider
  const f = new Flight()
  f.position.set(herbs.x, 32, herbs.z)
  assert.ok(f.toggleSword())
  const frame = (dt, forward = 0) => {
    f.update(dt, { forward, turn: 0, up: 0, boost: false })
    root.position.copy(f.position)
    root.rotation.y = -f.yaw
    rider.animate(f.visit.elapsed, 0, 0, 0, 0, 0, dt, false, f.visit)
    assert.equal(blade.visible, f.visit.sword > 0)
  }
  function checkPouch() {
    const mouth = pouch.getWorldPosition(new T.Vector3())
    const pommel = blade.localToWorld(new T.Vector3(0, 0, 1.69))
    assert.ok(blade.visible && blade.scale.x < 0.2)
    assert.ok(mouth.distanceTo(pommel) < 0.001)
  }
  frame(f.visit.duration + 0.7)
  checkPouch()
  frame(0.5)
  assert.equal(blade.visible, false)
  const ankle = person.getObjectByName('LeftFoot')
  const height = () => ankle.getWorldPosition(new T.Vector3()).y
  const rest = height()
  frame(0.04, 1)
  assert.ok(height() > rest + 0.03)
  assert.equal(blade.visible, false)
  assert.ok(f.toggleSword())
  frame(0.31)
  checkPouch()
  frame(0.5)
  assert.ok(blade.position.x < -0.5)
  frame(0.55)
  assert.deepEqual(blade.position.toArray(), [0, 0, 0])
  assert.equal(blade.scale.x, 1)
  assert.ok(blade.quaternion.equals(new T.Quaternion()))
})
