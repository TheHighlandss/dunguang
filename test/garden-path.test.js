import assert from 'node:assert/strict'
import { test } from 'node:test'
import { MeshBasicMaterial, Raycaster, Scene, Vector3 } from 'three'
import { Flight } from '../src/flight/flight.ts'
import { surface, waypoints, world } from '../src/world/courtyard.ts'
import { arch, gardenPathEnd, gardenPathWidth, gardenPathX } from '../src/world/garden.ts'
import { makeLandmarks } from '../src/world/landmarks.ts'
import { ground, herbs, riderFloor, terrain } from '../src/world/valley.ts'

terrain(new Scene(), new MeshBasicMaterial())
const still = { forward: 0, turn: 0, up: 0, boost: false }

test('walk through the garden gate, follow both bends to the overlook and return to the dispensary', () => {
  const f = new Flight()
  f.position.copy(waypoints.find(w => w.site === herbs).point)
  f.position.y += 20
  assert.ok(f.toggleSword())
  f.update(5, still)
  const visit = f.visit
  function walk(x, z) {
    const u = x - visit.point.x, v = z - visit.point.z
    const d = Math.hypot(u, v)
    f.update(d / 5.4, { ...still, boost: true, strafe: u / d, forward: -v / d })
    assert.equal(f.visit, visit)
    assert.equal(visit.phase, 'walking')
    assert.ok(Math.hypot(visit.point.x - x, visit.point.z - z) < .001, 'unreachable ' + [x,z])
    assert.ok(f.position.y >= ground(f.position.x, f.position.z) - .001)
  }
  walk(0, -8)
  const door = f.position.clone()
  walk(0, arch)
  assert.equal(visit.openSky, false)
  for (let z = 8; z <= 87; z++) walk(gardenPathX(z), z)
  assert.ok(visit.point.y > 23 && visit.openSky)
  assert.ok(gardenPathWidth(87) > 14)
  for (const side of [-12, 12, 0]) walk(gardenPathX(87) + side, 87)
  for (let z = 86; z >= 8; z--) walk(gardenPathX(z), z)
  walk(0, -8)
  assert.ok(f.position.distanceTo(door) < .001)
  assert.equal(surface(herbs, gardenPathX(gardenPathEnd), gardenPathEnd + 1), null)
})

test('manual and low flight land on the hillside in place and can take off again', () => {
  for (const z of [24, 38, 54, 69, 81, 90, 97]) {
    for (const manual of [false, true]) {
      const f = new Flight()
      const x = gardenPathX(z) + (z === 90 ? 9 : 0)
      world(herbs, new Vector3(x, 0, z), f.position)
      f.position.y = riderFloor(f.position.x, f.position.z) + (manual ? 11 : 0)
      if (manual) assert.ok(f.toggleSword())
      f.update(4, still)
      assert.equal(f.visit?.court.site, herbs)
      assert.equal(f.visit.phase, 'walking')
      assert.ok(Math.hypot(f.visit.point.x - x, f.visit.point.z - z) < .001)
      assert.ok(f.toggleSword())
      f.update(4, still)
      assert.ok(f.airborne)
      assert.ok(f.position.y > riderFloor(f.position.x, f.position.z))
    }
  }
})

test('the rendered trail and walking height agree through the garden exit and steep bends', () => {
  const { garden } = makeLandmarks(new Scene())
  const ray = new Raycaster()
  const down = new Vector3(0, -1, 0)
  for (let z = 17; z <= 84; z += 2) {
    const x = gardenPathX(z) + .5
    const y = surface(herbs, x, z)
    ray.set(new Vector3(x, y + .8, z), down)
    const hit = ray.intersectObject(garden, false)[0]
    assert.ok(hit && Math.abs(hit.point.y - y) < .08, 'paving at ' + z)
  }
})
