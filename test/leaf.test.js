import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { flyingLeaf, leafGeometry } from '../src/character/leaf.ts'
import { makeVisitors } from '../src/npc/visitors.ts'
import { makeSidestep } from '../src/npc/spacing.ts'
import { residentPaths } from '../src/npc/disciples.ts'
import { deckHeightAt, deckPosition, ferryPose } from '../src/ferry/ferry.ts'
import { Tales } from '../src/story/tales.ts'
import { glade } from '../src/world/valley.ts'

test('the compact and detailed leaves share a curved silhouette, foothold and draw anchor', () => {
  const group = new T.Group(), environment = new T.Texture()
  const advance = flyingLeaf.build(group, environment)
  advance(0, 0, 0, 0, true)
  advance(1, 1, 1, 1 / 60, false)
  const mesh = group.getObjectByName('qingye')
  assert.equal(mesh.material.envMap, environment)
  const compact = leafGeometry(true)
  assert.ok(compact.index.count < mesh.geometry.index.count / 3)
  for (const geometry of [compact, mesh.geometry]) {
    geometry.computeBoundingBox()
    const { min, max } = geometry.boundingBox
    assert.ok(min.z < -2 && Math.abs(max.z - flyingLeaf.grip) < .001)
    assert.ok(min.x < -.58 && max.x > .58 && max.y > .2 && min.y < -.05)
    const { position, color, normal } = geometry.attributes
    for (const attribute of [position, color, normal]) {
      assert.ok(attribute.array.every(Number.isFinite))
      assert.equal(attribute.count, position.count)
    }
    assert.ok(color.array.every(x => x >= 0))
    const rider = new T.Raycaster(new T.Vector3(.1, 1, 0), new T.Vector3(0, -1, 0))
    const hit = rider.intersectObject(new T.Mesh(geometry))[0]
    assert.ok(hit && Math.abs(hit.point.y) < .05)
  }
})

function crowd() {
  const scene = new T.Scene(), rider = new T.Vector3()
  const uniforms = { weather: { value: new T.Vector4() }, rider: { value: rider } }
  const visitors = makeVisitors(scene, uniforms, '', null)
  return {
    ...visitors, rider,
    people: scene.children.find(child => child.geometry?.attributes.pose),
    leaves: scene.getObjectByName('qingye-disciples'),
  }
}

test('only airborne leaf riders get a matching mount, including in the water reflection', () => {
  const { people, leaves, updateVisitors } = crowd()
  const { pose, outfit } = people.geometry.attributes
  const overhead = new T.PerspectiveCamera(105, 2, .1, 5500)
  overhead.position.set(0, 2300, 1)
  overhead.lookAt(0, 0, 0)
  overhead.updateMatrixWorld()
  const sky = overhead.clone()
  sky.lookAt(0, 5000, 0)
  sky.updateMatrixWorld()
  for (const time of [0, 4, 8, 15, 20]) {
    updateVisitors(time, false, null, sky, null)
    assert.equal(leaves.count, 0)
    updateVisitors(time, false, null, sky, overhead)
    let active = 0
    for (let i = 0; i < people.count; i++) {
      if (!outfit.getW(i) || pose.getX(i) <= .005) continue
      if (pose.getX(i) === 1) {
        const actor = new T.Matrix4(), mount = new T.Matrix4()
        people.getMatrixAt(i, actor)
        leaves.getMatrixAt(active, mount)
        assert.ok(actor.equals(mount))
      }
      assert.equal(leaves.geometry.attributes.coverage.getX(active++), outfit.getZ(i))
    }
    assert.ok(active >= 3 && active < people.count)
    assert.equal(leaves.count, active)
  }
})

test('nearby disciples step aside even with ambient dialogue off and remain solid in conversation', () => {
  const { people, rider, updateVisitors, residents } = crowd()
  const keeper = residents.find(r => r.topic === 'beds')
  const origin = keeper.sample(0, new T.Vector3())
  const camera = new T.PerspectiveCamera(70, 1, .08, 500)
  const { outfit } = people.geometry.attributes
  function frame(distance, talking) {
    rider.copy(origin).add(new T.Vector3(0, 0, distance))
    camera.position.copy(origin).add(new T.Vector3(0, 1.35, talking ? .18 : 2.6))
    camera.lookAt(origin.x, origin.y + 1.35, origin.z)
    camera.updateMatrixWorld()
    updateVisitors(0, false, talking, camera, null)
    const index = Array.from({ length: people.count }, (_, i) => i).find(i => outfit.getX(i) === 5)
    assert.notEqual(index, undefined)
    assert.equal(outfit.getZ(index), 1)
    return new T.Vector3().fromArray(people.instanceMatrix.array, index * 16 + 12)
  }
  assert.ok(frame(1.23, null).distanceTo(origin) > .1)
  const left = frame(.04, null), right = frame(-.04, null)
  assert.ok(left.distanceTo(origin) > .8 && left.distanceTo(right) < .02)
  assert.ok(frame(0, keeper).distanceTo(origin) < .001)
})

test('sidesteps clear the flower-field encounter and stay on the moving deck', () => {
  const origin = new Tales(residentPaths()).chen.point
  const chen = origin.clone()
  makeSidestep()(glade, chen, origin)
  assert.ok(chen.distanceTo(origin) > .8)
  const boat = ferryPose(18, new T.Object3D())
  const passenger = new T.Vector3(-2, .04, -2).applyQuaternion(boat.quaternion).add(boat.position)
  const player = passenger.clone()
  makeSidestep()(boat, passenger, player)
  assert.ok(passenger.distanceTo(player) > .8)
  const p = deckPosition(boat, passenger, new T.Vector3())
  assert.ok(Math.abs(p.y - deckHeightAt(p.x, p.z) - .04) < .001)
})
