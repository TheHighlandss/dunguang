import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { fractureMap } from '../src/world/environment/rock.ts'
import { cloudField } from '../src/world/environment/clouds.ts'
import { easternSea, makeHighlands } from '../src/world/environment/highlands.ts'
import { falls } from '../src/world/valley.ts'
import { makeDrift } from '../src/world/environment/drift.ts'
import { disposeScene } from '../src/core/dispose.ts'
import { sun } from '../src/world/environment/sun.ts'
import { cragPine } from '../src/world/vegetation/crag-pine.ts'

test('the cloud volume wraps in three dimensions and has darker lee sides', () => {
  const map = cloudField()
  assert.deepEqual([map.wrapS, map.wrapT, map.wrapR], Array(3).fill(T.RepeatWrapping))
  const { data, width: n, height, depth } = map.image
  assert.equal(n, height)
  assert.equal(n, depth)
  assert.equal(data.length, 2 * n ** 3)
  // Compare transmission either side of dense voxels, including boundary cells.
  const delta = sun.clone().multiplyScalar(4).round()
  const wrap = v => (v + n) % n
  const light = (x, y, z) => data[2 * (wrap(x) + n * (wrap(y) + n * wrap(z))) + 1]
  let front = 0, back = 0
  for (let z = 0; z < n; z++)
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        if (data[2 * (x + n * (y + n * z))] < 180) continue
        front += light(x + delta.x, y + delta.y, z + delta.z)
        back += light(x - delta.x, y - delta.y, z - delta.z)
      }
  assert.ok(front > back && back > 0)
  map.dispose()
})

test('the falling water stays in view from the carp pool even with the lip off screen', () => {
  const scene = new T.Scene()
  const show = makeHighlands(scene, {}, '')
  const camera = new T.PerspectiveCamera(56, 16 / 9, .08, 2800)
  camera.position.set(falls.x + 94, 1.6, falls.z - 11.5)
  camera.lookAt(falls.x + 73, 1.6, falls.z - 3.8)
  camera.updateMatrixWorld()
  const frustum = new T.Frustum().setFromProjectionMatrix(
    new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
  )
  show(camera.position)
  scene.updateMatrixWorld()
  const cascade = scene.children.find(group => group.position.x === falls.x)
  const sheet = cascade.children.find(mesh => !mesh.material.uniforms.source)
  assert.ok(cascade.visible)
  assert.ok(!frustum.containsPoint(cascade.position))
  assert.ok(frustum.intersectsObject(sheet))
  show(new T.Vector3(600, 100, 0))
  assert.equal(cascade.visible, false)
  disposeScene(scene)
})

test('the mist wake follows the upper sea only within its footprint', () => {
  const scene = new T.Scene(), rider = new T.Vector3(0, 68, 0)
  const drift = makeDrift(scene, { rider: { value: rider }, cloudHeight: { value: 68 } })
  const mist = drift.group.children.find(node => node.isInstancedMesh)
  const sample = () => {
    drift.updateMist()
    return mist.visible ? mist.material.uniforms.veil.value : 0
  }
  assert.equal(sample(), 1)
  rider.y = easternSea.y
  assert.equal(sample(), 0)
  rider.set(easternSea.x, easternSea.y, easternSea.z)
  assert.equal(sample(), 1)
  rider.x += easternSea.width * .4
  assert.ok(sample() > 0 && sample() < 1)
  rider.y -= 43
  assert.equal(sample(), 0)
  disposeScene(scene)
})

test('rock slopes and joint shadows repeat across reloads', () => {
  const a = fractureMap(), b = fractureMap()
  assert.deepEqual(a.image.data, b.image.data)
  assert.equal(a.wrapS, T.RepeatWrapping)
  assert.equal(a.wrapT, T.RepeatWrapping)
  assert.ok(a.generateMipmaps)
  const seam = a.image.data.filter((_, i) => i % 4 === 2)
  assert.ok(seam.includes(0) && seam.includes(255))
  a.dispose()
  b.dispose()
})

test('the two crag pine batches fit all four atlas orientations', () => {
  const source = new T.Group()
  for (const name of ['bark', 'pine'])
    source.add(new T.Mesh(new T.BufferGeometry(), new T.MeshBasicMaterial({ name })))
  const pine = cragPine(source)
  assert.equal(pine.children.length, 2)
  for (const part of pine.children) {
    const { attributes: { position, uv, _exposure }, index } = part.geometry
    assert.equal(position.count, uv.count)
    assert.equal(position.count, _exposure.count)
    assert.ok(index.count > 0)
    for (let i = 0; i < position.count; i++) {
      assert.ok(Math.max(Math.abs(position.getX(i)), Math.abs(position.getZ(i))) < .65)
      assert.ok(position.getY(i) >= -.04 && position.getY(i) <= 1.04)
      assert.ok(_exposure.getX(i) > 0)
    }
    part.geometry.dispose()
    part.material.dispose()
  }
})
