import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { Flight } from '../src/flight/flight.ts'
import { cameraReach, ground, ravineSurface, riderFloor, terrain } from '../src/world/valley.ts'
import { bankX, bankZ, bough, cave, clearRavineTrunks, ravine, ravineBank, ravineSteps, ravineTrail,
  registerRavineTrunk, stream, upstream } from '../src/world/ravine.ts'

terrain(new T.Scene(), new T.MeshBasicMaterial())
const idle = { forward: 0, strafe: 0, up: 0, turn: 0, boost: false }
const along = Math.PI / 2 - ravine.angle

function land(s, v, automatic = false) {
  const f = new Flight()
  const x = bankX(s, v), z = bankZ(s, v)
  f.position.set(x, ground(x, z) + 9, z)
  assert.equal(f.destination?.site, ravineBank)
  if (automatic) f.update(.8, { ...idle, up: -1 })
  else assert.ok(f.toggleSword())
  f.update(3, idle)
  assert.equal(f.visit?.phase, 'walking')
  assert.ok(f.position.distanceTo(new T.Vector3(x, ground(x, z), z)) < .001)
  return f
}

function walkTo(f, s, v) {
  const ds = s - f.visit.point.x, dv = v - f.visit.point.z
  f.yaw = Math.atan2(ds, -dv) - ravine.angle
  f.update(Math.hypot(ds, dv) / 5.4, { ...idle, forward: 1, boost: true })
  const p = f.visit.point
  assert.ok(Math.hypot(p.x - s, p.z - v) < .001, 'blocked at ' + s + ', ' + v)
}

function summon(f) {
  assert.ok(f.toggleSword())
  f.update(4, idle)
  assert.ok(f.airborne)
  assert.ok(f.position.y > riderFloor(f.position.x, f.position.z))
}

test('the rider can land and follow either hillside past the roots to the upper stream', () => {
  for (const side of [-1, 1]) {
    const f = land(-165, ravineTrail(-165, side), side === 1)
    for (let s = -164; s <= (side > 0 ? 235 : 180); s++) {
      walkTo(f, s, ravineTrail(s, side))
      const { x, y, z } = f.position
      assert.ok(Math.abs(y - ground(x, z)) < .001)
    }
    summon(f)
  }
})

test('stepping stones join the banks without interrupting a low pass above the stream', () => {
  const f = land(26, ravineTrail(26, -1))
  for (const stone of ravineSteps) {
    walkTo(f, stone.s, stone.v)
    assert.ok(Math.abs(f.position.y - stone.y) < .001)
  }
  walkTo(f, 26, ravineTrail(26, 1))
  walkTo(f, 26, 0)
  summon(f)
  f.position.set(bankX(12, 0), 1.1, bankZ(12, 0))
  f.yaw = along
  f.update(.78, { ...idle, forward: 1 })
  assert.ok(f.airborne && upstream(f.position.x, f.position.z) > 30)
  assert.equal(ravineSurface(31, 0), null)
  assert.equal(ravineSurface(0, 25), null)
  assert.equal(ravineSurface(78, stream(78) + 15), null)
})

test('trunks block landing, running, the chase camera and dashing but allow vertical escape', t => {
  const s = -39, v = 20
  registerRavineTrunk(bankX(s, v), bankZ(s, v), .48, 15)
  t.after(clearRavineTrunks)
  assert.equal(ravineSurface(s, v), null)
  const f = land(s - 4, v)
  assert.ok(f.visit.cameraLimit(along + Math.PI, 6).radius < 4)
  f.yaw = along
  f.update(1, { ...idle, forward: 1, boost: true })
  assert.ok(f.visit.point.x < s - .9 && f.visit.point.x > s - 1.2)
  summon(f)
  f.position.set(bankX(s - 7, v), 10, bankZ(s - 7, v))
  assert.ok(cameraReach(f.position.x, 10, f.position.z, along + Math.PI, 0, 8) < 7)
  assert.ok(f.dash())
  f.update(.6, { ...idle, forward: 1 })
  assert.ok(upstream(f.position.x, f.position.z) < s - .9)
  f.endDash()
  f.update(.8, { ...idle, up: 1 })
  f.update(.5, { ...idle, forward: 1 })
  assert.ok(upstream(f.position.x, f.position.z) > s + 2)
})

test('the bough and the hidden shelf retain their own landing and takeoff heights', () => {
  for (const site of [bough, cave]) {
    const f = new Flight()
    f.position.set(site.x, site.y + 5, site.z)
    assert.equal(f.destination?.site, site)
    assert.ok(f.toggleSword())
    f.update(2, idle)
    assert.equal(f.visit?.phase, 'walking')
    f.update(.5, { ...idle, forward: 1 })
    assert.ok(f.visit.point.length() > 1)
    summon(f)
    if (site === cave) assert.ok(f.position.y < 11)
  }
})
