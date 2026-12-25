import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { ChunkStream } from '../src/core/chunks.ts'
import { disposeScene } from '../src/core/dispose.ts'
import { FrameMonitor } from '../src/core/performance.ts'
import { makeHorizon } from '../src/world/environment/horizon.ts'
import { basinZ, boundary, ground, sun, terrain } from '../src/world/valley.ts'
import { makeVisitors } from '../src/npc/visitors.ts'

test('120 m/s dash, immediate reversal and re-entry keep continuous terrain without late builds', () => {
  const scene = new T.Scene(), stream = new ChunkStream(scene)
  const material = new T.MeshBasicMaterial()
  const eye = new T.Vector3(), heading = new T.Vector3(1, 0, 0)
  let disposed = 0, created = 0
  const tiles = Array.from({ length: 32 }, (_, i) => {
    const fallback = new T.Mesh(new T.PlaneGeometry(), material)
    scene.add(fallback)
    return stream.add(material, new T.Vector3(i * 32, 0, 0), 90, () => {
      created++
      const geo = new T.PlaneGeometry()
      geo.addEventListener('dispose', () => { disposed++ })
      return geo
    }, { fallback })
  })
  let materialDisposed = false
  material.addEventListener('dispose', () => { materialDisposed = true })
  for (const direction of [1, -1, 1]) {
    heading.x = direction
    for (let i = 0; i < 150; i++) {
      stream.update(eye, heading, 120)
      for (const { mesh, fallback, center } of tiles) {
        const near = center.distanceTo(eye) < 90
        assert.equal(mesh.visible && mesh.geometry.drawRange.count > 0, near)
        assert.equal(fallback.visible, !near)
      }
      eye.x += direction * 6 // Even at 20 fps, move six metres every frame.
    }
  }
  assert.equal(stream.stats.late, 0)
  assert.ok(disposed > 0 && created > tiles.length)
  assert.equal(created - disposed, stream.stats.loaded)
  stream.dispose()
  stream.dispose()
  assert.equal(created, disposed)
  assert.equal(materialDisposed, false)
  assert.equal(scene.children.length, tiles.length)
  disposeScene(scene)
  assert.equal(materialDisposed, true)
})

test('directional prefetch warms offscreen buffers within budget and drops obsolete work', () => {
  const scene = new T.Scene(), stream = new ChunkStream(scene)
  const mat = new T.MeshBasicMaterial(), eye = new T.Vector3(), heading = new T.Vector3(1, 0, 0)
  const tiles = Array.from({ length: 12 }, (_, i) =>
    stream.add(mat, new T.Vector3(205 + i, 0, 0), 10, () => new T.PlaneGeometry()))
  stream.update(eye, heading, 0)
  assert.equal(stream.stats.loaded, 0)
  stream.update(eye, heading, 120)
  assert.ok(stream.stats.built > 0 && stream.stats.built <= 4)
  assert.equal(stream.stats.pending, tiles.length - stream.stats.built)
  assert.equal(tiles[0].mesh.geometry.drawRange.count, 0)
  stream.update(eye, heading.negate(), 120)
  assert.equal(stream.stats.pending, 0)
  assert.equal(tiles[0].mesh.visible, false)
  assert.equal(stream.stats.released, 0)
})

const landscape = new T.Scene(), chunks = new ChunkStream(landscape)
const land = terrain(landscape, new T.MeshBasicMaterial(), chunks)

test('outer ranges join every terrain edge, meet at the corners and stay outside flight space', () => {
  const scene = new T.Scene(), trees = []
  const rock = new T.ShaderMaterial()
  makeHorizon(scene, land, {}, '', rock, (anchors, tints) => {
    assert.equal(anchors.length, tints.length)
    assert.ok(tints.every(Number.isFinite))
    trees.push(anchors)
  })
  const ranges = scene.children.filter(o => o.name === 'outer-range')
  assert.equal(ranges.length, 4)
  const width = land.map.image.width
  const corners = new Map()
  for (const { geometry } of ranges) {
    const pos = geometry.attributes.position
    for (let i = 0; i < width; i++) {
      const x = pos.getX(i), z = pos.getZ(i)
      assert.equal(Math.max(Math.abs(x), Math.abs(z - basinZ)), land.width / 2)
      assert.equal(pos.getY(i), Math.fround(ground(x, z)))
    }
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i)
      if (Math.abs(x) !== Math.abs(z - basinZ)) continue
      const key = [x, z].join(',')
      if (corners.has(key)) {
        assert.equal(corners.get(key), pos.getY(i))
        corners.delete(key)
      } else corners.set(key, pos.getY(i))
    }
    assert.ok(geometry.index.array.every(i => i < pos.count))
  }
  assert.equal(corners.size, 0)
  assert.equal(trees.length, 2)
  for (const anchors of trees) {
    assert.ok(anchors.length > 0 && anchors.every(Number.isFinite))
    for (let i = 0; i < anchors.length; i += 4)
      assert.ok(Math.hypot(anchors[i], anchors[i+2] - basinZ) > boundary)
  }
  for (const mesh of scene.children) {
    const pos = mesh.geometry.attributes.position
    assert.ok(pos.array.every(Number.isFinite))
    for (let i = 0; i < pos.count; i++)
      assert.ok(Math.hypot(pos.getX(i), pos.getZ(i) - basinZ) > boundary)
  }
  assert.ok(scene.getObjectByName('village').geometry.boundingSphere.center.z > 0)
  assert.ok(scene.getObjectByName('market').geometry.boundingSphere.center.x > boundary)
  const pass = scene.getObjectByName('pass').geometry.boundingSphere.center
  assert.ok(pass.x < 0 && pass.z < basinZ - boundary)
  disposeScene(scene)
  rock.dispose()
})

test('the mist shadow ceiling follows the sun over the ridges and preserves lake lighting', () => {
  const { width, data } = land.map.image
  const step = land.width / (width - 1)
  const ceiling = k => data[4 * k + 2] * 2
  let valleys = 0
  for (let j = 1; j < width; j += 9) {
    for (let i = 1; i < width - 1; i += 9) {
      const k = i + j * width
      const x = i * step - land.width / 2, z = basinZ + j * step - land.width / 2
      assert.equal(data[4 * k], Math.round(land.lightAt(x, z) * 255))
      const level = Math.max(0, ground(x, z))
      const incoming = T.MathUtils.lerp(ceiling(k - width), ceiling(k - width + 1), sun.x / -sun.z)
      const expected = Math.max(level, incoming - step * sun.y / -sun.z)
      // The current and previous rows each round to the nearest two metres.
      assert.ok(Math.abs(ceiling(k) - expected) <= 2)
      if (ceiling(k) - level > 30) valleys++
    }
  }
  assert.ok(valleys > 0)
})

test('far terrain retains every edge vertex and the same shading after unloading and returning', () => {
  const fallback = landscape.children.find(o => {
    const center = o.geometry.boundingSphere?.center
    return center?.x === 0 && center.z === 0
  })
  const far = fallback.geometry
  const eye = new T.Vector3(0, 70, 0), heading = new T.Vector3(1, 0, 0)
  const visit = () => {
    chunks.update(eye, heading, 120)
    assert.equal(fallback.visible, false)
    return landscape.children.find(o =>
      o.visible && o.geometry.boundingSphere?.center.equals(far.boundingSphere.center)
    ).geometry
  }
  const near = visit()
  const { position } = near.attributes
  const edge = new Map()
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), z = position.getZ(i)
    assert.equal(position.getY(i), ground(x, z))
    if (Math.abs(x) === 104 || Math.abs(z) === 104) edge.set(x + ',' + z, i)
  }
  assert.equal(edge.size, 256)
  const coarse = far.attributes.position
  assert.ok(coarse.count < position.count / 4)
  for (let i = 0; i < coarse.count; i++) {
    const key = coarse.getX(i) + ',' + coarse.getZ(i)
    if (!edge.has(key)) continue
    const v = edge.get(key)
    for (const [name, a] of Object.entries(far.attributes)) {
      const b = near.attributes[name]
      for (let k = 0; k < a.itemSize; k++) assert.equal(a.getComponent(i, k), b.getComponent(v, k))
    }
    edge.delete(key)
  }
  assert.equal(edge.size, 0)
  const away = new T.Vector3(1150, 380, 0)
  for (let i = 0; i < 60; i++) chunks.update(away, heading, 0)
  assert.equal(fallback.visible, true)
  const rebuilt = visit()
  assert.notEqual(rebuilt, near)
  for (const [name, a] of Object.entries(near.attributes)) {
    assert.deepEqual(rebuilt.attributes[name].array, a.array)
  }
})

test('reflections add visible disciples without changing pose, outfit, colour or actor identity', () => {
  const scene = new T.Scene()
  const uniforms = { weather: { value: new T.Vector4() }, rider: { value: new T.Vector3() } }
  const { updateVisitors, stats } = makeVisitors(scene, uniforms, '')
  const people = scene.children.find(o => o.geometry?.attributes.pose)
  function camera(z) {
    const cam = new T.PerspectiveCamera(75, 1.6, 0.1, 2500)
    cam.position.set(0, 120, 0)
    cam.lookAt(0, 80, z)
    cam.updateMatrixWorld()
    return cam
  }
  function actors(view, reflection) {
    updateVisitors(18, false, null, view, reflection)
    const { outfit, duty, pose } = people.geometry.attributes
    const byId = new Map()
    for (let i = 0; i < people.count; i++) {
      const data = [outfit, duty, pose, people.geometry.attributes.expression, people.instanceMatrix, people.instanceColor]
      byId.set(outfit.getY(i), data.map(a => a.array.slice(i * a.itemSize, (i + 1) * a.itemSize)))
    }
    assert.equal(byId.size, stats.visible)
    return byId
  }
  const north = camera(-450), south = camera(450)
  const first = actors(north), second = actors(south)
  assert.ok(first.size > 0 && second.size > 0 && first.size < stats.total)
  const both = actors(north, south)
  assert.ok(both.size > first.size)
  assert.deepEqual(both, new Map([...first, ...second]))
  assert.deepEqual(actors(north), first)
})

test('the crowd has a sculpted nose and clear eye line without a portrait atlas or a second face batch', () => {
  const scene = new T.Scene()
  const uniforms = { weather: { value: new T.Vector4() }, rider: { value: new T.Vector3() } }
  makeVisitors(scene, uniforms, '')
  const batches = scene.children.filter(o => o.geometry?.attributes.pose)
  assert.equal(batches.length, 1)
  const { geometry, material } = batches[0]
  assert.ok(!geometry.attributes.portrait && !material.uniforms.portraits)
  assert.ok(!material.fragmentShader.includes('sampler2D'))
  const model = new T.Mesh(geometry, new T.MeshBasicMaterial({ side: T.DoubleSide }))
  const ray = new T.Raycaster()
  function front(x, h) {
    ray.set(new T.Vector3(x, 1.456 + h, -1), new T.Vector3(0, 0, 1))
    const hit = ray.intersectObject(model)[0]
    return { part: geometry.attributes.part.getX(hit.face.a), z: hit.point.z }
  }
  const nose = front(0, .071)
  assert.equal(nose.part, 9)
  assert.ok(nose.z < front(0, .115).z - .014)
  for (const side of [-1, 1]) {
    assert.equal(front(side * .032, .115).part, 9)
    assert.equal(front(side * .026, .054).part, 8)
  }
  assert.equal(front(0, .042).part, 9)
})

test('the keeper closes both eyelids and reopens them while the conversation pose stays still', t => {
  let now = 1000
  t.mock.method(performance, 'now', () => now)
  const scene = new T.Scene(), rider = new T.Vector3()
  const uniforms = { weather: { value: new T.Vector4() }, rider: { value: rider } }
  const { residents, updateVisitors } = makeVisitors(scene, uniforms, '')
  const people = scene.children.find(o => o.geometry?.attributes.pose)
  const { outfit, expression } = people.geometry.attributes
  const keeper = residents.find(actor => actor.topic === 'beds')
  const point = keeper.sample(0, new T.Vector3())
  rider.copy(point)
  const camera = new T.PerspectiveCamera(46, 1.5, .08, 500)
  camera.position.copy(point).add(new T.Vector3(0, 1.62, 1.65))
  camera.lookAt(point.x, point.y + 1.25, point.z)
  camera.updateMatrixWorld()
  const matrix = new T.Matrix4()
  const states = new Set()
  for (let i = 0; i < 270; i++) {
    updateVisitors(0, false, keeper, camera, null)
    let slot = 0
    while (slot < people.count && outfit.getX(slot) !== 5) slot++
    assert.ok(slot < people.count)
    if (!i) people.getMatrixAt(slot, matrix)
    const current = new T.Matrix4()
    people.getMatrixAt(slot, current)
    assert.ok(matrix.equals(current))
    const opening = expression.getX(slot)
    states.add(opening === 0 ? 'closed' : opening === 1 ? 'open' : 'moving')
    if (states.has('closed') && opening === 1) break
    now += 24
  }
  assert.deepEqual(states, new Set(['open', 'moving', 'closed']))
})

test('sparring disciples keep one coverage for body and blade, yield and resume practice', () => {
  const scene = new T.Scene()
  const rider = new T.Vector3()
  const uniforms = { weather: { value: new T.Vector4() }, rider: { value: rider } }
  const { updateVisitors, residents } = makeVisitors(scene, uniforms, '')
  const people = scene.children.find(o => o.geometry?.attributes.pose)
  const { duty, pose, outfit } = people.geometry.attributes
  const partner = residents.find(actor => actor.role === 'practice')
  const origin = partner.sample(2.5, new T.Vector3())
  const camera = new T.PerspectiveCamera(65, 1.5, .08, 500)
  function frame(dx, dz, x, z, talking = null) {
    rider.copy(origin).add(new T.Vector3(dx, 0, dz))
    camera.position.copy(origin).add(new T.Vector3(x, 1.08, z))
    camera.lookAt(origin.x, origin.y + 1.08, origin.z)
    camera.updateMatrixWorld()
    updateVisitors(2.5, true, talking, camera, null)
    const position = new T.Vector3()
    for (let i = 0; i < people.count; i++) {
      if (!duty.getX(i)) continue
      position.fromArray(people.instanceMatrix.array, i * 16 + 12)
      if (position.distanceTo(origin) < 1)
        return { opacity: outfit.getZ(i), swing: pose.getW(i), space: rider.distanceTo(position) }
    }
  }
  const aligned = frame(0, -2, 0, 4)
  assert.ok(aligned.opacity >= .4 && aligned.opacity < 1)
  const between = frame(.9, -2, 0, 4)
  assert.ok(between.opacity > aligned.opacity && between.opacity < 1)
  assert.equal(frame(0, -2, 0, 4, partner).opacity, 1)
  const near = frame(.48, 0, 0, 4)
  assert.ok(near.space > .8 && near.swing < 0)
  assert.equal(near.opacity, 1)
  assert.ok(frame(0, 0, 0, 4).space > .8)
  const far = frame(4, 0, 0, 4)
  assert.equal(far.opacity, 1)
  assert.ok(far.swing > .9)
  assert.deepEqual(frame(0, -2, 0, 4), aligned)
  assert.deepEqual(frame(4, 0, 0, 4), far)
})

test('teardown releases shared GPU resources once and leaves target textures to their owner', () => {
  const scene = new T.Scene(), texture = new T.Texture(), target = new T.WebGLRenderTarget()
  const geo = new T.PlaneGeometry()
  const mat = new T.MeshBasicMaterial({ map: texture })
  const shader = new T.ShaderMaterial({ uniforms: { atlas: { value: texture }, mirror: { value: target.texture } } })
  const mesh = new T.InstancedMesh(geo, mat, 1)
  scene.add(mesh, new T.Mesh(geo, [mat, shader]))
  const refs = [texture, geo, mat, shader, mesh, target.texture]
  const released = refs.map(() => 0)
  refs.forEach((o, i) => o.addEventListener('dispose', () => released[i]++))
  disposeScene(scene)
  assert.deepEqual(released, [1, 1, 1, 1, 1, 0])
  target.dispose()
})

test('frame samples are isolated, report uncapped stalls, and exclude pauses', () => {
  const monitor = new FrameMonitor()
  const info = { render: { calls: 30, triangles: 200 }, memory: { geometries: 10, textures: 1 } }
  const chunks = new ChunkStream(new T.Scene()).stats, visitors = { visible: 4, total: 10 }
  const frame = now => monitor.sample(now, 3, info, 0.88, chunks, visitors)
  for (let t = 0; t <= 380; t += 20) assert.equal(frame(t), undefined)
  const report = frame(500)
  assert.equal(report.fps, 40)
  assert.equal(report.p95, 20)
  assert.equal(report.worst, 120)
  assert.equal(report.quality, 88)
  assert.equal(report.triangles, 200)
  visitors.visible = 2
  chunks.released++
  assert.equal(report.visitors.visible, 4)
  assert.equal(report.chunks.released, 0)
  monitor.reset()
  assert.equal(frame(10000), undefined)
})
