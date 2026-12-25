import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { chenPortrait, traveler } from '../src/character/rig.ts'
import { makeFace, portraitMesh } from '../src/character/portraits.ts'
import { CharacterMotion } from '../src/character/motion.ts'
import { makeGuide } from '../src/character/drape.ts'
import { sampleSection } from '../src/character/section.ts'
import { fitRig } from '../src/character/pose.ts'
import { Launch } from '../src/flight/launch.ts'
import { Flight } from '../src/flight/flight.ts'
import { herbs } from '../src/world/valley.ts'
import { makeRider } from '../src/character/rider.ts'
import { flyingSword, makeTrails } from '../src/character/sword.ts'

const facesData = await readFile(new URL('../src/assets/faces.glb', import.meta.url))
const { scene: heads, parser } = await new GLTFLoader().parseAsync(facesData.buffer.slice(
  facesData.byteOffset, facesData.byteOffset + facesData.byteLength), '')
const heroHead = portraitMesh(heads, 'Traveler')
const chenHead = portraitMesh(heads, 'Chen')

test('the two heads have different sculpting and pigment without face images', () => {
  assert.equal(parser.json.images?.length ?? 0, 0)
  assert.equal(parser.json.textures?.length ?? 0, 0)
  for (const key of ['position', 'color']) {
    assert.notDeepEqual(heroHead.geometry.attributes[key].array, chenHead.geometry.attributes[key].array)
  }
})

test('both portraits blink over the eyeballs and lift the mouth corners independently of other instances', () => {
  for (const [source, profile] of [[heroHead, traveler.portrait], [chenHead, chenPortrait]]) {
    const { face, updateFace } = makeFace(source, new T.Vector4(), profile)
    const other = makeFace(source, new T.Vector4(), profile).face
    const skin = face.getObjectByName(source.name)
    const { Blink, Smile } = skin.morphTargetDictionary
    const weights = skin.morphTargetInfluences
    const eyes = ['LeftEye', 'RightEye'].map(name => face.getObjectByName(name))
    assert.ok(eyes[0].position.x * eyes[1].position.x < 0)
    const [left, right] = eyes.map(eye => eye.material.uniforms)
    assert.ok(left.sunDirection.value.equals(right.sunDirection.value))
    const forward = face.getWorldDirection(new T.Vector3())
    for (const [time, wind, turn] of [[.7, 0, 0], [1.4, .6, .8], [3.4, .9, -.8]]) {
      updateFace(time, wind, turn)
      const gaze = eyes.map(eye => eye.getWorldDirection(new T.Vector3()))
      assert.ok(gaze.every(axis => axis.dot(forward) > .95))
      assert.ok(gaze[0].dot(gaze[1]) > .995)
    }
    // Trace the pupil, both sides of the cornea and the lower lid.
    function visibleAtEyes(dx = 0, dy = 0) {
      face.updateMatrixWorld(true)
      return eyes.map(eye => {
        const origin = face.localToWorld(new T.Vector3(eye.position.x + dx, eye.position.y + dy, .25))
        const hits = new T.Raycaster(origin, new T.Vector3(0, 0, 1)).intersectObject(face)
        assert.ok(hits.some(hit => hit.object === eye))
        return hits[0].object.name
      })
    }
    updateFace(0)
    assert.deepEqual(visibleAtEyes(), ['LeftEye', 'RightEye'])
    for (let frame = 0; frame < profile.blink.period * 60 && weights[Blink] < 1; frame++) updateFace(frame / 60)
    assert.equal(weights[Blink], 1)
    for (const dx of [-.008, 0, .008]) for (const dy of [0, -.002, -.005]) {
      assert.deepEqual(visibleAtEyes(dx, dy), [source.name, source.name], source.name + ' lid at ' + [dx, dy])
    }
    assert.equal(other.getObjectByName(source.name).morphTargetInfluences[Blink], 0)
    assert.equal(other.getObjectByName('LeftEye').rotation.y, 0)
    updateFace(0, 0, 0, .7)
    assert.equal(weights[Blink], 0)
    assert.equal(weights[Smile], .7)
    assert.deepEqual(visibleAtEyes(), ['LeftEye', 'RightEye'])
    const position = skin.geometry.attributes.position, v = new T.Vector3()
    const lift = [0, 0]
    for (let i = 0; i < position.count; i++) {
      const { x, y, z } = v.fromBufferAttribute(position, i)
      if (Math.abs(x) < .018 || Math.abs(x) > .04 || y < -.08 || y > -.055 || z < .08) continue
      const side = x < 0 ? 0 : 1
      lift[side] = Math.max(lift[side], skin.getVertexPosition(i, v).y - y)
    }
    assert.ok(lift.every(d => d > .002))
    assert.deepEqual(other.getObjectByName(source.name).morphTargetInfluences, [0, 0])
    assert.deepEqual(source.morphTargetInfluences, [0, 0])
  }
})

test('invalid portraits are rejected before animation', () => {
  const missing = /人物模型缺少头部或表情数据 Traveler/
  assert.throws(() => portraitMesh(new T.Group(), 'Traveler'), missing)
  for (const key of ['normal', 'color', 'Blink', 'Smile']) {
    const bad = heroHead.clone()
    if (key in bad.morphTargetDictionary) delete bad.morphTargetDictionary[key]
    else bad.geometry = bad.geometry.clone().deleteAttribute(key)
    assert.throws(() => portraitMesh(bad, 'Traveler'), missing)
  }
})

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

test('acceleration, casting and early braking are distinct and keep the feet planted', async () => {
  const rig = fitRig(new T.Group(), await loadPerson())
  const { motion } = rig
  const f = new Flight()
  const pos = key => rig.joints[key].bone.getWorldPosition(new T.Vector3())
  const controls = { forward: 1, turn: 0, up: 0, boost: false }
  for (const fps of [20, 60, 120]) {
    f.reset()
    f.position.y = 320
    controls.boost = false
    motion.clear()
    rig.applyPose()
    const left = pos('LeftFoot'), right = pos('RightFoot')
    const play = seconds => {
      for (let i = 0; i < Math.round(seconds * fps); i++) {
        f.update(1 / fps, controls)
        motion.advance(f, f.time, 1 / fps, 0, false)
        rig.applyPose()
        assert.ok(pos('LeftFoot').distanceTo(left) < 0.005)
        assert.ok(pos('RightFoot').distanceTo(right) < 0.005)
      }
    }
    play(1)
    const cruise = pos('LeftHand')
    controls.boost = true
    play(1)
    assert.ok(pos('LeftHand').distanceTo(cruise) > 0.25)
    assert.ok(motion.accelerate > 0.98 && motion.dash === 0)
    assert.ok(f.dash())
    play(0.15)
    assert.ok(motion.gather > 0.7)
    play(0.25)
    assert.ok(motion.shock > 0.4 && motion.shock < 0.6)
    play(0.6)
    assert.ok(motion.dash > 0.98 && motion.shock === 1)
    assert.ok(pos('LeftHand').z < pos('Head').z - 0.25)
    assert.ok(pos('RightHand').z > pos('Head').z + 0.25)
    f.endDash()
    play(0.1)
    assert.ok(motion.recover > 0.4)
    play(1)
    assert.ok(motion.recover < 0.01 && motion.dash < 0.01 && motion.accelerate > 0.98)
  }
})

test('the gifted robe switches the sleeves, skirts and trailing silk without rebuilding the rig', async () => {
  const rider = makeRider(await loadPerson(), heroHead, new T.Vector4())
  const cloth = []
  let ribbons
  rider.root.traverse(({ material }) => {
    const uniforms = material?.uniforms
    if (uniforms?.cloth) cloth.push(uniforms)
    if (uniforms?.paths) ribbons = uniforms
  })
  const layers = cloth.filter(({ cloth, azure }) => !cloth.value.equals(azure.value))
  assert.ok(layers.some(({ flow }) => flow.value > 0.3))
  assert.ok(layers.some(({ flow }) => flow.value > 0 && flow.value < 0.12))
  assert.equal(ribbons.reward.value, 0)
  rider.setRobe(true)
  assert.ok(layers.every(({ reward }) => reward.value === 1))
  assert.equal(ribbons.reward.value, 1)
})

test('switching to a leaf reuses the player rig and shows one flying implement at a time', async () => {
  const rider = makeRider(await loadPerson(), heroHead, new T.Vector4())
  const leaf = rider.blade.getObjectByName('qingye')
  const steel = rider.blade.children.find(child => child !== leaf.parent)
  assert.ok(steel.visible && !leaf.parent.visible)
  for (const useLeaf of [true, false, true]) {
    rider.useLeaf(useLeaf)
    assert.equal(steel.visible, !useLeaf)
    assert.equal(leaf.parent.visible, useLeaf)
    assert.equal(rider.blade.getObjectByName('qingye'), leaf)
  }
})

test('the authored silk replaces only the disciple skirt and keeps its three UV bands', async () => {
  const data = await readFile(new URL('../src/assets/qingyi.glb', import.meta.url))
  const { scene } = await new GLTFLoader().parseAsync(
    data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), ''
  )
  const skirt = scene.getObjectByName('Qingyi').geometry
  const { uv, position, color, normal } = skirt.attributes
  for (const attr of [uv, color, normal]) assert.equal(attr.count, position.count)
  const tiles = new Set()
  for (let i = 0; i < uv.count; i++) {
    const tile = Math.floor(uv.getX(i) / 2)
    tiles.add(tile)
    assert.ok(uv.getX(i) - 2 * tile <= 1 && uv.getY(i) >= 0 && uv.getY(i) <= 1)
  }
  assert.deepEqual(tiles, new Set([0, 1, 2]))
  const environment = new T.Texture()
  const rider = makeRider(await loadPerson(), heroHead, new T.Vector4(), { ...traveler, skirt, environment })
  const silk = rider.root.getObjectByName('qingyi-silk')
  const disciple = rider.rig.body.children.filter(node => node.name === 'skirt')
  assert.equal(disciple.length, 3)
  assert.equal(silk.material.envMap, environment)
  for (const gifted of [false, true, false, true]) {
    rider.setRobe(gifted)
    assert.equal(silk.visible, gifted)
    assert.equal(silk.geometry, skirt)
    assert.equal(rider.motion.wideSleeves, gifted)
    assert.ok(disciple.every(layer => layer.visible !== gifted))
  }
})

test('the forged sword keeps the draw anchor and batches its fixed parts by material', () => {
  const blade = new T.Group()
  const environment = new T.Texture()
  flyingSword.build(blade, environment)
  const fixed = blade.children.filter(part => part.material.isMeshStandardMaterial)
  assert.equal(fixed.length, 3)
  const bounds = new T.Box3()
  for (const part of fixed) {
    assert.equal(part.material.envMap, environment)
    part.geometry.computeBoundingBox()
    bounds.union(part.geometry.boundingBox)
    assert.ok(part.geometry.attributes.color && part.geometry.attributes.normal)
  }
  assert.ok(bounds.min.z < -2.8 && Math.abs(bounds.max.z - flyingSword.grip) < .04)
})

test('the disciple cut swaps as a set while the side locks stay attached through a dash', async () => {
  const rider = makeRider(await loadPerson(), heroHead, new T.Vector4())
  const { body, skeleton } = rider.rig
  const locks = body.getObjectByName('sidelocks')
  const clasp = body.getObjectByName('clasp')
  const slots = ['tunic', 'mantle', 'collar', 'outerSleeves']
  const visible = () => slots.map(name => body.children.filter(p => p.name === name && p.visible))
  const disciple = visible()
  assert.deepEqual(disciple.map(parts => parts.length), [1, 1, 1, 1])
  assert.equal(clasp.visible, false)
  rider.animate(2, -0.65, 0.25, 1, 1, 0, 1 / 60, true)
  rider.root.updateMatrixWorld(true)
  const point = new T.Vector3()
  for (const part of [...disciple.flat(), locks]) {
    assert.equal(part.skeleton, skeleton)
    const { skinWeight } = part.geometry.attributes
    for (let i = 0; i < skinWeight.count; i += 17) {
      assert.ok(Math.abs(skinWeight.getX(i) + skinWeight.getY(i) - 1) < 1e-6)
      assert.ok(Number.isFinite(part.getVertexPosition(i, point).lengthSq()))
    }
  }
  rider.setRobe(true)
  assert.ok(clasp.visible && locks.visible)
  assert.ok(disciple.flat().every(p => !p.visible))
  assert.ok(visible().every(parts => parts.length > 0))
  rider.setRobe(false)
  assert.ok(!clasp.visible && locks.visible)
  assert.deepEqual(visible(), disciple)
})

test('the gift equips the comb, belt and fitted gloves without replacing the pouch or the hands', async () => {
  const rider = makeRider(await loadPerson(), heroHead, new T.Vector4())
  const { root, rig, pouch } = rider
  const gloves = root.getObjectByName('fingerless-gloves')
  const comb = root.getObjectByName('hairpin')
  const jade = root.getObjectByName('jade-buckle')
  const clasp = root.getObjectByName('clasp')
  const { skinIndex, skinWeight, lengthFromWrist } = gloves.geometry.attributes
  assert.equal(gloves.skeleton, rig.skeleton)
  const hands = new Set(skinIndex.array.filter((_, i) => i % 4 === 0))
  assert.deepEqual(hands, new Set([rig.joints.LeftHand.index, rig.joints.RightHand.index]))
  assert.ok(gloves.geometry.index.count > 0)
  assert.ok(lengthFromWrist.array.some(d => d > 0.13))
  rider.animate(2, -0.8, 0.3, 1, 1, 0, 1 / 60, true)
  const before = pouch.getWorldPosition(new T.Vector3())
  for (const equipped of [false, true, false, true]) {
    rider.setRobe(equipped)
    assert.equal(comb.visible, equipped)
    assert.equal(clasp.visible, equipped)
    assert.equal(gloves.visible, equipped)
    assert.equal(jade.visible, !equipped)
    assert.ok(pouch.getWorldPosition(new T.Vector3()).equals(before))
  }
  root.updateMatrixWorld(true)
  for (let i = 0; i < skinWeight.count; i += 13) {
    assert.ok(Math.abs(skinWeight.getX(i) + skinWeight.getY(i) - 1) < 1e-6)
    assert.ok(Number.isFinite(gloves.getVertexPosition(i, new T.Vector3()).lengthSq()))
  }
})

test('tailored sections stay between the fitted rings, even at a tight fold', () => {
  const rings = [[.1, .22], [.16, .19], [.161, .19], [.13, .25]]
  for (const [i, ring] of rings.entries()) {
    assert.deepEqual(sampleSection(rings, i), ring)
    if (i === 0) continue
    for (let step = 1; step < 20; step++) {
      const sample = sampleSection(rings, i - step / 20)
      for (const [j, value] of sample.entries()) {
        assert.ok(value >= Math.min(ring[j], rings[i - 1][j]) && value <= Math.max(ring[j], rings[i - 1][j]))
      }
    }
  }
})

test('the pouch and fittings share local material batches through outfit swaps', async () => {
  const environment = new T.Texture()
  const rider = makeRider(await loadPerson(), heroHead, new T.Vector4(), { ...traveler, environment })
  const batches = node => node.children.filter(part => part.material.isMeshStandardMaterial)
  const pouch = batches(rider.pouch)
  const buckle = batches(rider.root.getObjectByName('jade-buckle'))
  assert.equal(pouch.length, 3)
  assert.equal(buckle.length, 2)
  assert.ok(buckle.every(part => part.material.envMap === environment && pouch.some(other => other.material === part.material)))
  for (const part of [...buckle, ...pouch]) {
    const { position, normal, color } = part.geometry.attributes
    assert.equal(color.count, position.count)
    for (const attr of [position, normal, color]) assert.ok(attr.array.every(Number.isFinite))
  }
  rider.setRobe(true)
  assert.deepEqual(batches(rider.pouch), pouch)
})

test('the sword draws from the moving pouch, clears the body and lands level under the boots', async () => {
  const person = await loadPerson()
  const rider = makeRider(person, heroHead, new T.Vector4())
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

test('moving hair and scarf keep their fitted lengths through turns, stops and outfit changes', async () => {
  const rider = makeRider(await loadPerson(), heroHead, new T.Vector4())
  const mesh = rider.root.getObjectByName('hair-and-ribbons')
  const points = mesh.material.uniforms.paths.value
  const { position, profile } = mesh.geometry.attributes
  const roots = new Map()
  for (let i = 0; i < position.count; i++) roots.set(position.getX(i), profile.getZ(i))
  const count = points.length / roots.size
  const lengths = () => {
    const result = []
    for (const [first, kind] of roots) {
      if (kind === 3 && !rider.wardrobe.scarf.value) continue
      let length = 0
      for (let i = first + 1; i < first + count; i++) length += points[i].distanceTo(points[i - 1])
      result.push(length)
    }
    return result
  }
  const tip = () => points[count - 1].clone().sub(points[0])
  for (const gift of [false, true, false]) {
    rider.setRobe(gift)
    rider.animate(0, 0, 0, 0, 0, 0, 0, true)
    const fitted = lengths()
    assert.ok(fitted.every(length => length > .5))
    // The palm reaches about 13 cm past the wrist in the resting pose.
    const { body, joints } = rider.rig
    const wrist = body.worldToLocal(joints.RightHand.bone.getWorldPosition(new T.Vector3()))
    const hair = [...roots].filter(([, kind]) => kind === 0).flatMap(([first]) => points.slice(first, first + count))
    const overHand = hair.filter(p => Math.abs(p.x - wrist.x + .06) < .05 && Math.abs(p.y - wrist.y + .05) < .04)
    assert.ok(overHand.length && overHand.every(p => p.z - wrist.z > .145))
    const rest = tip()
    for (let i = 1; i <= 180; i++) {
      const moving = i <= 120
      rider.animate(i / 60, moving ? Math.sin(i / 19) : 0, 0, moving ? 1 : 0, i < 60 ? 1 : 0, 0, 1 / 60, false)
      assert.ok(lengths().every((length, j) => Math.abs(length - fitted[j]) < 1e-6))
      if (i === 121) assert.ok(tip().z > rest.z + .26)
    }
    assert.ok(tip().y < -.52)
    rider.animate(0, 0, 0, 0, 0, 0, 0, true)
    assert.ok(tip().distanceTo(rest) < 1e-6)
  }
})

test('a sideways glide sweeps the cloth against travel and resetting clears the crosswind', () => {
  const flight = new Flight()
  flight.reset()
  const motion = new CharacterMotion()
  const guide = makeGuide(.86, 0, 0, 1.85, 24)
  const sample = slide => {
    motion.clear()
    flight.slide = slide
    flight.speed = Math.abs(slide)
    const bounds = { back: new T.Vector3(), lower: new T.Vector3(), tied: false, slip: 0 }
    for (let i = 0; i < 60; i++) {
      motion.advance(flight, i / 60, 1 / 60, 0, i === 0)
      bounds.slip = motion.slip
      guide.advance(1 / 60, motion.clothWind, 0, 0, 0, i / 15, i === 0, bounds)
    }
    return guide.points.at(-1).x
  }
  assert.ok(sample(36) < -.2)
  assert.ok(sample(-36) > .2)
  motion.clear()
  assert.equal(motion.slip, 0)
})

test('the same blade returns to the belt and emerges from the pouch after walking', async () => {
  const person = await loadPerson()
  const rider = makeRider(person, heroHead, new T.Vector4())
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

// Change the export order without changing the actual skin deformation.
function reverseSkin(skin) {
  const { bones, boneInverses } = skin.skeleton
  skin.geometry = skin.geometry.clone()
  const indices = skin.geometry.attributes.skinIndex.array
  for (let i = 0; i < indices.length; i++) indices[i] = bones.length - 1 - indices[i]
  skin.skeleton = new T.Skeleton([...bones].reverse(), [...boneInverses].reverse())
}

test('renamed and reordered GLB bones play the same pose without sharing a wardrobe or altering the template', async () => {
  const source = await loadPerson()
  const original = source.getObjectByProperty('isSkinnedMesh', true)
  const count = original.geometry.index.count
  const a = makeRider(clone(source), heroHead, new T.Vector4())
  assert.equal(original.geometry.index.count, count)
  assert.ok(a.rig.body.getObjectByProperty('isSkinnedMesh', true).geometry.index.count < count)
  const other = clone(source)
  const names = { ...traveler.bones }
  for (const [key, name] of Object.entries(names)) {
    other.getObjectByName(name).name = names[key] = 'alternate_' + name
  }
  reverseSkin(other.getObjectByProperty('isSkinnedMesh', true))
  const b = makeRider(other, heroHead, new T.Vector4(), { ...traveler, bones: names })
  a.setRobe(true)
  assert.equal(b.wardrobe.outfit, 'disciple')
  assert.equal(b.wardrobe.scarf.value, 0)
  assert.equal(a.wardrobe.scarf.value, 1)
  assert.notEqual(a.motion, b.motion)
  for (const actor of [a, b]) {
    actor.animate(2, 0.63, -0.18, 0.94, 1, 0, 1 / 60, true)
    actor.root.updateMatrixWorld(true)
  }
  for (const [key, first] of Object.entries(a.rig.joints)) {
    const second = b.rig.joints[key]
    assert.equal(first.index, second.index)
    assert.notEqual(first.bone, second.bone)
    assert.ok(first.bone.matrixWorld.equals(second.bone.matrixWorld))
  }
  assert.ok(a.blade.matrixWorld.equals(b.blade.matrixWorld))
  assert.ok(a.pouch.matrixWorld.equals(b.pouch.matrixWorld))
})

test('incompatible skeletons identify missing, duplicate and misplaced joints before animation', async () => {
  const source = await loadPerson()
  const bind = (change) => fitRig(new T.Group(), source, {
    ...traveler, bones: { ...traveler.bones, ...change },
  })
  assert.throws(() => bind({ Head: 'Missing' }), /缺少骨骼 Head/)
  assert.throws(() => bind({ RightHand: 'LeftHand' }), /骨骼重复 LeftHand/)
  assert.throws(() => bind({ LeftHand: 'RightHand', RightHand: 'LeftHand' }), /LeftForeArm → LeftHand/)
  assert.equal(source.parent, null)
})

test('a custom mantle remaps exported bone indices and replaces just the shoulder layer', async () => {
  const rider = makeRider(await loadPerson(), heroHead, new T.Vector4())
  const { rig, wardrobe } = rider
  const base = rider.root.getObjectByName('mantle')
  const sleeve = rider.root.getObjectByName('sleeves')
  const source = new T.SkinnedMesh(base.geometry, new T.MeshPhongMaterial())
  source.bind(rig.skeleton, new T.Matrix4())
  reverseSkin(source)
  const original = source.geometry.attributes.skinIndex.array.slice()
  const replacement = rig.importPart(source)
  wardrobe.add('mantle', replacement, 'gift')
  assert.deepEqual(source.geometry.attributes.skinIndex.array, original)
  assert.equal(replacement.skeleton, rig.skeleton)
  assert.ok(!replacement.visible && base.visible)
  rider.animate(2, -0.7, 0.3, 1, 0.8, 0, 1 / 60, true)
  rider.root.updateMatrixWorld(true)
  const before = rider.pouch.matrixWorld.clone()
  const children = rig.body.children.length
  for (let i = 0; i < 8; i++) {
    rider.setRobe(true)
    assert.ok(replacement.visible && !base.visible && sleeve.visible)
    rider.setRobe(false)
    assert.ok(base.visible && !replacement.visible && sleeve.visible)
  }
  rider.root.updateMatrixWorld(true)
  assert.ok(before.equals(rider.pouch.matrixWorld))
  assert.equal(rig.body.children.length, children)
  for (let i = 0; i < base.geometry.attributes.position.count; i += 37) {
    assert.ok(base.getVertexPosition(i, new T.Vector3()).equals(replacement.getVertexPosition(i, new T.Vector3())))
  }
  assert.throws(() => rig.importPart(source, { ...traveler.bones, Chest: 'other' }), /未映射的骨骼/)
  source.geometry.attributes.skinWeight.setXYZW(0, 0, 0, 0, 0)
  assert.throws(() => rig.importPart(source), /权重总和/)
  assert.equal(rig.body.children.length, children)
})

test('flight, pouch and fabric weights are reset on the same reusable frame', () => {
  const flight = new Flight(), motion = new CharacterMotion()
  flight.startOnCliff()
  flight.launch.advance(1.28, 1, flight.position)
  assert.equal(motion.advance(flight, 1.28, 1 / 60, 0, false), motion)
  assert.ok(motion.reach > 0 && motion.flare > 0 && motion.leap > 0)
  flight.reset()
  flight.dash()
  flight.speed = 120
  motion.advance(flight, 2, 1 / 30, 0, false)
  assert.equal(motion.reach + motion.flare + motion.leap, 0)
  assert.equal(motion.sword, 1)
  assert.ok(motion.clothWind > motion.wind && motion.dash > 0)
  motion.clear()
  assert.equal(motion.wind + motion.dash + motion.clothWind + motion.trail, 0)
  assert.ok(motion.reset)
})

test('a different length sword uses its own grip when the blade emerges', async () => {
  const length = 0.73
  const weapon = {
    grip: length * flyingSword.grip,
    build(root) {
      const inner = new T.Group()
      inner.scale.setScalar(length)
      root.add(inner)
      return flyingSword.build(inner)
    },
  }
  const actor = makeRider(await loadPerson(), heroHead, new T.Vector4(), traveler, weapon)
  const flight = new Flight()
  flight.startOnCliff()
  flight.launch.advance(1.43, 1, flight.position)
  actor.root.position.copy(flight.position)
  actor.motion.advance(flight, 1.43, 1 / 60, 0, false)
  actor.update()
  const grip = actor.blade.localToWorld(new T.Vector3(0, 0, weapon.grip))
  assert.ok(actor.blade.visible)
  assert.ok(grip.distanceTo(actor.pouch.getWorldPosition(new T.Vector3())) < 0.001)
})
