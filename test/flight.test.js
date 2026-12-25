import {
  ferryPose,
  passengers,
  valleyPier,
  hallPier,
  ferryPeriod,
  legTime,
  stopTime,
  deckHeightAt,
  ferryLanding,
} from '../src/ferry/ferry.ts'
import { atPier } from '../src/ferry/voyage.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as T from 'three'
import { Flight } from '../src/flight/flight.ts'
import { altitudeHint, bearing, facingPlace } from '../src/flight/navigation.ts'
import { beds, gladeWaypoint, landingHeight, landingSite, piers, surface, waypoints, world } from '../src/world/courtyard.ts'
import { arch, courses, pond, porch, rack, terrace } from '../src/world/garden.ts'
import {
  assembly,
  ancientTree,
  falls,
  glade,
  gladeRadius,
  mainHall,
  meadow,
  herbs,
  bridge,
  deckHeight,
  nearBridge,
  boundary,
  basinZ,
  ceiling,
  cliff,
  gate,
  stele,
  archZ,
  floorAt,
  riderFloor,
  flightFloor,
  cameraReach,
  ground,
  halls,
  start,
  terrain,
} from '../src/world/valley.ts'
import { shuttlePaths, residentPaths } from '../src/npc/disciples.ts'
import { visitorPaths } from '../src/npc/visitors.ts'
import { makeLandmarks } from '../src/world/landmarks.ts'
import { makeHalls } from '../src/world/halls.ts'
import { workshop, lecture, quarters, spans, spanHeight, laneCenter, laneHeight, laneStart, laneEnd, teaHouse } from '../src/world/peaks.ts'
import { abode, abodeRoof, makeSkyCrags, cragAt, lookout, openLedge, retreats, skyCrags } from '../src/world/sky-crags.ts'
import { bankX, bankZ, bough, cave, ravine, spring, stream, upstream } from '../src/world/ravine.ts'

terrain(new T.Scene(), new T.MeshBasicMaterial())

function run(flight, frames, controls = {}, dt = 1 / 60) {
  for (let i = 0; i < frames; i++) {
    flight.update(dt, { forward: 0, turn: 0, up: 0, boost: false, ...controls })
    const { x, y, z } = flight.position
    assert.ok(Math.hypot(x, z - basinZ) <= boundary + 1e-6)
    assert.ok(y <= ceiling && y >= floorAt(x, z) - 1e-6)
  }
}

test('a cliff start waits for forward input, clears the lip, then catches the rider above the lake', () => {
  for (const fps of [20, 30, 60, 120]) {
    const f = new Flight()
    f.startOnCliff()
    const origin = f.position.clone()
    const controls = { forward: 0, turn: 1, up: -1, boost: true }
    f.update(1, controls)
    assert.deepEqual(f.position, origin)
    assert.equal(f.launch.elapsed, 0)
    assert.equal(f.dash(), false)
    assert.equal(f.launch.sword, 0)
    let sawJump = false,
      sawSword = false,
      sawLanding = false
    for (let i = 0; f.launch; i++) {
      assert.ok(i < 3.2 * fps)
      const old = f.position.clone()
      f.update(1 / fps, { ...controls, turn: 0, up: 0, boost: false, forward: i === 0 ? 1 : 0 })
      const { x, y, z } = f.position
      assert.ok(old.distanceTo(f.position) < 36 / fps)
      assert.ok(z <= old.z && y >= ground(x, z) - 1e-6)
      if (!f.launch) break
      const { airTime, sword, impact } = f.launch
      if (airTime <= 0) {
        assert.equal(y, cliff.y)
        assert.ok(z >= cliff.z)
        assert.equal(sword, 0)
      } else {
        assert.ok(z < cliff.z + 1e-6)
        if (sword === 0 && y > cliff.y + 0.4) sawJump = true
        if (sword > 0 && sword < 1) {
          assert.ok(sawJump)
          sawSword = true
          assert.equal(f.dash(), false)
        }
        if (sword === 1 && impact > 0.8) {
          assert.ok(sawSword && y < cliff.y)
          sawLanding = true
        }
      }
    }
    assert.ok(sawLanding)
    run(f, fps)
    assert.deepEqual(f.position, start)
    assert.equal(f.speed, 0)
    assert.ok(f.dash())
  }
})

test('the cliff launch hands held forward input to flight without stalling, and restarts on reset', () => {
  const f = new Flight()
  f.startOnCliff()
  const origin = f.position.clone()
  const input = { forward: 1, turn: 0, up: 0, boost: false }
  f.update(1.8, input)
  assert.ok(f.launch.sword > 0)
  f.startOnCliff()
  assert.deepEqual(f.position, origin)
  assert.equal(f.launch.sword, 0)
  for (let i = 0; i < 187; i++) f.update(1 / 60, input)
  assert.ok(f.launch)
  f.update(1 / 60, input)
  assert.equal(f.launch, null)
  assert.ok(f.speed > 29 && f.speed < 31)
  assert.ok(f.position.z < start.z)
  run(f, 10, { forward: 1, turn: 1, up: 1 })
  assert.ok(f.position.x > 0 && f.position.y > start.y)
  f.dash()
  f.startOnCliff()
  assert.equal(f.dashRemaining, 0)
  assert.deepEqual(f.position, origin)
})

test('starts at rest, holds on release and turns without moving', () => {
  const f = new Flight()
  run(f, 120, { boost: true })
  assert.deepEqual(f.position, start)
  run(f, 90, { forward: 1 })
  assert.ok(f.position.z < start.z - 30)
  const here = f.position.clone()
  run(f, 120)
  assert.deepEqual(f.position, here)
  assert.equal(f.speed, 0)
  run(f, 99, { turn: 1 })
  assert.ok(f.heading.z > 0.99)
  assert.deepEqual(f.position, here)
  run(f, 90, { forward: 1 })
  assert.ok(f.position.z > here.z + 30)
  f.reset()
  run(f, 50, { forward: -1 })
  assert.ok(f.position.z > start.z)
})
test('vertical flight never advances and respects lake and ceiling', () => {
  const f = new Flight()
  run(f, 205, { up: -1 })
  assert.equal(f.position.y, 1.05)
  run(f, 760, { up: 1, boost: true })
  assert.equal(f.position.y, ceiling)
  assert.equal(f.position.z, start.z)
})
test('a single dash lasts five seconds from rest and recovers four seconds later', () => {
  for (const fps of [20, 30, 60, 120]) {
    const f = new Flight()
    assert.ok(f.dash())
    run(f, fps, {}, 1 / fps)
    assert.ok(Math.abs(f.speed - 120) < 1e-6)
    assert.equal(f.dash(), false)
    run(f, 4 * fps - 1, {}, 1 / fps)
    assert.ok(f.dashRemaining > 0)
    assert.equal(f.cooldown, 0)
    run(f, 1, {}, 1 / fps)
    assert.equal(f.dashRemaining, 0)
    assert.ok(Math.abs(f.cooldown - 4) < 1e-6)
    // The launch and deceleration ramps leave 4.7 seconds of full-speed travel.
    assert.ok(Math.abs(start.z - f.position.z - 564) < 0.01)
    run(f, 4 * fps - 1, {}, 1 / fps)
    assert.equal(f.speed, 0)
    assert.equal(f.dash(), false)
    run(f, 1, {}, 1 / fps)
    assert.ok(f.dash())
  }
})
test('early braking returns to hover or held flight with the full cooldown', () => {
  for (const forward of [0, 1]) {
    const f = new Flight()
    f.endDash()
    assert.ok(f.dash())
    run(f, 60, { forward })
    const before = f.position.clone()
    f.endDash()
    assert.equal(f.dashRemaining, 0)
    assert.equal(f.cooldown, 4)
    run(f, 1, { forward })
    if (forward) assert.ok(f.speed > 35 && f.speed <= 36)
    else assert.ok(f.position.equals(before))
    f.endDash()
    run(f, 238)
    assert.equal(f.dash(), false)
    run(f, 1)
    assert.ok(f.dash())
  }
})
test('dash allows steering and climb, then resumes held inputs without stacking speeds', () => {
  const f = new Flight()
  // Cross the eastern ridge high enough to test handoff without a collision.
  const altitude = ceiling - 50
  f.position.y = altitude
  f.dash()
  run(f, 60, { turn: 1, up: 1 })
  assert.ok(f.position.x > 40 && f.position.y > altitude + 24)
  const boost = { forward: 1, boost: true }
  run(f, 120, boost)
  assert.ok(Math.abs(f.speed - 120) < 1e-4)
  run(f, 125, boost)
  assert.ok(Math.abs(f.speed - 68) < 1e-4)
  f.reset()
  assert.ok(f.dash())
  run(f, 30)
  f.reset()
  run(f, 60)
  assert.deepEqual(f.position, start)
  assert.equal(f.dashRemaining, 0)
  assert.equal(f.cooldown, 0)
})
test('air wall holds all headings, including a dash at low frame rates', () => {
  for (let i = 0; i < 16; i++) {
    const f = new Flight()
    f.yaw = (Math.PI * i) / 8
    f.position.set(0, ceiling, basinZ)
    run(f, Math.ceil((boundary / 68 + 1) / 0.06), { forward: 1, boost: true }, 0.06)
    assert.ok(Math.abs(Math.hypot(f.position.x, f.position.z - basinZ) - boundary) < 0.01)
    assert.ok(f.limit.includes('边界'))
    assert.ok(f.dash())
    assert.equal(f.dash(), false)
    run(f, 84, {}, 0.06)
    assert.ok(f.limit.includes('边界'))
    assert.equal(f.dashRemaining, 0)
    assert.equal(f.dash(), false)
    run(f, 60, { forward: -1 }, 0.06)
    assert.ok(Math.hypot(f.position.x, f.position.z - basinZ) < boundary - 25)
    assert.equal(f.dash(), false)
    run(f, 7, {}, 0.06)
    assert.ok(f.dash())
  }
})
test('terraces and flight collision bounds match hall coordinates', () => {
  const scene = new T.Scene()
  makeHalls(scene, halls)
  for (const [i, [x, z, base]] of halls.entries()) {
    const building = scene.children[i]
    assert.deepEqual(building.position.toArray(), [x, base, z])
    assert.ok(Math.abs(ground(x, z) - base) < 0.1)
    assert.ok(floorAt(x, z) > new T.Box3().setFromObject(building).max.y)
  }
})
test('courtyards meet the hillside and flight clears every roof and ridge', () => {
  const { hall, palace, garden } = makeLandmarks(new T.Scene())
  for (const [mesh, site] of [
    [hall, assembly],
    [palace, mainHall],
    [garden, herbs],
  ]) {
    assert.equal(ground(site.x, site.z), site.y)
    mesh.updateMatrixWorld()
    const p = new T.Vector3()
    const vertices = mesh.geometry.attributes.position
    let clearance = Infinity
    for (let i = 0; i < vertices.count; i++) {
      p.fromBufferAttribute(vertices, i).applyMatrix4(mesh.matrixWorld)
      clearance = Math.min(clearance, floorAt(p.x, p.z) - p.y)
    }
    assert.ok(clearance > 0)
  }
})

test('the main hall walking axis follows the rendered quay, stairs, gate, aisle and dais', () => {
  const { palace } = makeLandmarks(new T.Scene())
  const ray = new T.Raycaster()
  palace.updateMatrixWorld()
  for (const z of [71, 63, 53.6, 43, 27.8, 18, 11, 3, -12, -15, -18, -23, -39, -41]) {
    const y = surface(mainHall, 0, z)
    assert.notEqual(y, null)
    const origin = world(mainHall, new T.Vector3(0, y + 1.75, z), new T.Vector3())
    ray.set(origin, new T.Vector3(0, -1, 0))
    const first = ray.intersectObject(palace)[0]
    assert.ok(first && Math.abs(first.distance - 1.75) < 0.08, `paving at ${z}`)
  }
  for (const [x, z] of [[9.45, 29], [11, 6.6], [21, -4], [8, -18], [7.5, -22], [0, -43.6]]) {
    assert.equal(surface(mainHall, x, z), null)
  }
})

test('the cliff shoulder stays below the main court and exposes the landing beams', () => {
  const p = new T.Vector3()
  for (let z = 4; z <= 72; z += 0.5) {
    for (let x = -53; x <= 53; x += 0.5) {
      const y = surface(mainHall, x, z)
      if (y === null) continue
      world(mainHall, p.set(x, y, z), p)
      assert.ok(ground(p.x, p.z) < p.y, `rock through paving at ${x}, ${z}`)
    }
  }
  for (let x = -38; x <= 38; x += 7.6) {
    world(mainHall, p.set(x, -14, 66.2), p)
    assert.ok(ground(p.x, p.z) < p.y)
  }
})

test('the three eastern summits and both spans clear the terrain and match the walkable surfaces', () => {
  const { peaks } = makeLandmarks(new T.Scene())
  const p = new T.Vector3()
  for (const mesh of [peaks.forge, peaks.school, peaks.homes]) {
    const vertices = mesh.geometry.attributes.position
    for (let i = 0; i < vertices.count; i++) {
      p.fromBufferAttribute(vertices, i).add(mesh.position)
      assert.ok(floorAt(p.x, p.z) > p.y)
    }
  }
  for (const [i, span] of spans.entries()) {
    const { from, to, cross, start, end, east } = span
    const bridge = peaks.bridges[i]
    bridge.updateMatrixWorld()
    const ray = new T.Raycaster()
    for (let a = start; a <= end; a += .25) {
      const y = spanHeight(span, a)
      for (const offset of [-1.6, 0, 1.6]) {
        const x = east ? a : cross + offset, z = east ? cross + offset : a
        assert.ok(ground(x, z) < y - .15)
        for (const site of [from, to])
          assert.ok(Math.abs(site.y + surface(site, x - site.x, z - site.z) - y) < 1e-6)
      }
    }
    for (const t of [.18, .42, .67, .86]) {
      const a = start + (end - start) * t, y = spanHeight(span, a)
      ray.set(p.set(east ? a : cross, y + 1.7, east ? cross : a), new T.Vector3(0, -1, 0))
      const deck = ray.intersectObject(bridge)[0]
      assert.ok(deck && Math.abs(deck.distance - 1.7) < .06)
    }
  }
})

test('a dash can cross the span above or below without passing through the deck', () => {
  const x = (bridge.west + bridge.east) / 2
  const deck = deckHeight(x)
  for (const y of [52, deck, deck + 9]) {
    const f = new Flight()
    f.position.set(x, y, bridge.z + 24)
    f.dash()
    let crossed = false
    for (let i = 0; i < 10; i++) {
      run(f, 1, {}, 0.06)
      if (nearBridge(x, f.position.z)) {
        crossed = true
        assert.ok(y < deck ? f.position.y <= deck - 4 : f.position.y >= deck + 4)
      }
    }
    assert.ok(crossed && f.position.z < bridge.z - 10)
  }
})

test('climbing and diving stop on opposite sides of the bridge', () => {
  const f = new Flight()
  const x = (bridge.west + bridge.east) / 2
  for (const up of [1, -1]) {
    f.position.set(x, deckHeight(x) - up * 17, bridge.z)
    run(f, 120, { up })
    assert.equal(f.position.y, deckHeight(x) - up * 4)
  }
})

test('steep slopes stop the pilot locally, with no checkpoint or forced return', () => {
  const f = new Flight()
  f.yaw = -1.09
  f.position.y = 2
  run(f, 400, { forward: 1 })
  assert.ok(f.limit.includes('上升'))
  const atWall = f.position.clone()
  run(f, 20, { forward: 1, boost: true })
  assert.ok(f.position.distanceTo(atWall) < 1)
  run(f, 400, { up: 1, boost: true })
  run(f, 80, { forward: 1 })
  assert.ok(f.position.distanceTo(atWall) > 30)
})

test('a low-altitude dash cannot skip the eastern cliff between frames', () => {
  const f = new Flight()
  f.position.y = 65
  f.yaw = Math.PI / 2
  f.dash()
  run(f, 84, {}, 0.06)
  assert.ok(f.limit.includes('上升'))
  assert.ok(f.position.x < 500)
  assert.equal(f.dashRemaining, 0)
})

test('turning around at the northern cliff keeps a clear chase-camera arc', () => {
  // The old stop must still allow the full eight-metre orbit.
  const approachZ = -343.51
  for (let i = 0; i < 36; i++) {
    const a = (i * Math.PI) / 18
    assert.equal(cameraReach(0, start.y + 1.59, approachZ, a, -0.13, 8), 8)
    for (let r = 1; r <= 8; r++) {
      assert.ok(floorAt(Math.sin(a) * r, approachZ + Math.cos(a) * r) < start.y + 1.59 + r * 0.3)
    }
  }
  const f = new Flight()
  run(f, 620, { forward: 1, boost: true })
  assert.ok(f.limit.includes('上升'))
  const { x, y, z } = f.position
  assert.ok(z < approachZ - 7 && ground(x, z - 3) > y)
  for (let i = 0; i < 360; i++) {
    const a = (i * Math.PI) / 180
    for (const tilt of [-0.6, -0.13, 0, 0.35]) {
      const distance = cameraReach(x, y + 1.59, z, a, tilt, 8)
      assert.ok(distance > 1 && distance <= 8)
      for (let j = 1; j <= 32; j++) {
        const d = distance * j / 32, r = d * Math.cos(tilt)
        assert.ok(floorAt(x - Math.sin(a) * r, z + Math.cos(a) * r) < y + 1.59 - d * Math.sin(tilt))
      }
    }
  }
})

test('brief contact, repeated contact and climbing do not spam mountain warnings', () => {
  for (const fps of [20, 60, 120]) {
    const f = new Flight()
    f.position.z = -349
    const input = { forward: 1, up: 0, turn: 0, boost: true }
    let alerts = 0
    const advance = (seconds, up = 0) => {
      for (let i = 0; i < seconds * fps; i++) {
        f.update(1 / fps, { ...input, up })
        if (f.warning) alerts++
      }
    }
    advance(0.4)
    assert.ok(f.limit)
    assert.equal(alerts, 0)
    advance(2)
    assert.equal(alerts, 1)
    run(f, 2, {}, 1 / fps)
    advance(10)
    assert.equal(alerts, 1)
    advance(1, 1)
    assert.equal(alerts, 1)
  }
})

test('travellers follow smooth routes above the terrain and away from the player', () => {
  let seed = 327
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const p = new T.Vector3(),
    next = new T.Vector3()
  for (let run = 0; run < 5; run++) {
    const visitors = visitorPaths(random)
    assert.equal(visitors.length, 8)
    let acrossLake = false,
      farAway = false
    for (const { sample } of visitors) {
      sample(0, p)
      if (p.distanceTo(start) > 250) farAway = true
      if (p.z < start.z && Math.abs(p.x) < 0.75 * (start.z - p.z) && p.distanceTo(start) < 95) acrossLake = true
      for (let i = 0; i <= 1800; i++) {
        const t = i * 0.1
        sample(t, p)
        assert.ok(p.y > flightFloor(p.x, p.z) + 8 && p.y < ceiling)
        if (nearBridge(p.x, p.z)) assert.ok(p.y > deckHeight(p.x) + 8)
        assert.ok(Math.hypot(p.x, p.z - basinZ) < boundary)
        sample(t + 0.1, next)
        assert.ok(p.distanceTo(next) > 0.65 && p.distanceTo(next) < 3.9)
      }
      // Drawing a paused frame again must leave the visitor in place.
      assert.deepEqual(sample(12, p), sample(12, next))
    }
    assert.ok(acrossLake && farAway)
  }
})

const still = { forward: 0, turn: 0, up: 0, boost: false }

test('the flower meadow is screened from the courts and the way out over the NE clouds is open', () => {
  for (const site of [lecture, quarters, workshop, herbs, abode]) {
    assert.ok(Math.hypot(site.x-glade.x, site.z-glade.z) > 620)
    let ridge = 0
    for (let i=1; i<100; i++) {
      const x = T.MathUtils.lerp(site.x,ancientTree.x,i/100)
      const z = T.MathUtils.lerp(site.z,ancientTree.z,i/100)
      const y = T.MathUtils.lerp(site.y+30,glade.y+70,i/100)
      ridge = Math.max(ridge,ground(x,z)-y)
    }
    assert.ok(ridge > 25)
  }
  for (let x=225; x<280; x+=5) assert.ok(ground(ancientTree.x+x,ancientTree.z-x*.33)<128)
  for (let z=-160; z<160; z+=4) for (let x=-200;x<=200;x+=4) {
    const u=ancientTree.x+x, v=ancientTree.z+z
    if (gladeRadius(u,v)<1) assert.ok(Math.hypot(u,v-basinZ) < boundary-20)
  }
})

test('the paved lane connects both courtyard gates, the tea table and the open air', () => {
  const f = new Flight()
  f.position.set(lecture.x,lecture.y+30,lecture.z+17)
  f.toggleSword()
  f.update(5,still)
  function walk(x,z) {
    const dx=x-f.position.x, dz=z-f.position.z, length=Math.hypot(dx,dz)
    f.update(length/5.4,{ ...still, strafe:dx/length, forward:-dz/length, boost:true })
    assert.ok(Math.hypot(x-f.position.x,z-f.position.z)<.01)
    assert.ok(f.position.y>ground(x,z))
  }
  walk(laneCenter(laneStart),lecture.z+17)
  for (let z=laneStart;z<=laneEnd;z++) {
    walk(laneCenter(z),z)
    assert.ok(Math.abs(f.position.y-laneHeight(z))<.01)
    if (z===teaHouse.z) {
      walk(teaHouse.x+2,z)
      assert.equal(f.toggleSword(),false)
      walk(laneCenter(z),z)
    }
  }
  walk(laneCenter(laneEnd),laneEnd+19)
  assert.equal(f.visit.court.site,quarters)
  assert.equal(f.visit.court.name,'弟子住所')
  for (let z=laneEnd;z>=laneStart;z--) walk(laneCenter(z),z)
  walk(laneCenter(laneStart),laneStart-6)
  assert.equal(f.visit.court.name,'传功堂')
  for (const manual of [true,false]) {
    const rider=new Flight()
    const z=laneStart+32
    rider.position.set(laneCenter(z),laneHeight(z)+13,z)
    if (manual) assert.ok(rider.toggleSword())
    rider.update(5,{...still,up:-1})
    assert.equal(rider.visit?.court.name,'松风径')
    assert.ok(Math.abs(rider.position.y-laneHeight(z))<.01)
    assert.ok(rider.toggleSword())
    rider.update(5,still)
    assert.ok(rider.airborne)
  }
})

test('suspended rock vertices clear the terrain and remain solid, with a dash corridor underneath', () => {
  const scene=new T.Scene()
  makeSkyCrags(scene,new T.MeshBasicMaterial())
  for (const mesh of scene.children) {
    const p=mesh.geometry.attributes.position
    for (let i=0;i<p.count;i++) {
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
      assert.ok(y-ground(x,z)>32)
      assert.ok(cragAt(x,y,z))
    }
  }
  const [x,y,z,,,depth] = skyCrags[0]
  for (const low of [true,false]) {
    const f = new Flight()
    f.position.set(x,low ? y-depth-20 : y-42,z+83)
    f.dash()
    for (let i=0;i<40;i++) {
      f.update(.034,still)
      assert.ok(!cragAt(f.position.x,f.position.y,f.position.z))
    }
    if (low) assert.ok(f.position.z<z-40)
    else assert.ok(f.position.z>z)
  }
})

test('every open ledge has a walkable floor, supports landing and gives a clear takeoff', () => {
  for (const site of [abode, ...retreats]) {
    const { x, y, z } = site
    for (let i = -site.width; i < site.width; i += 0.5) {
      for (let j = -site.depth; j < site.depth; j += 0.5) {
        if (!openLedge(site, i, j)) continue
        assert.equal(surface(site, i, j), 0, site.name + ' ' + [i, j])
        assert.equal(landingSite(new T.Vector3(x + i, y + 2, z + j))?.site, site)
        assert.equal(cragAt(x + i, y + 2, z + j), undefined)
        assert.ok(riderFloor(x + i, z + j) <= y + 2.01)
      }
    }
    for (const manual of [true, false]) {
      const f = new Flight()
      f.position.set(x, y + 34, z + (site === abode ? 23 : manual ? 0 : 12 * site.scale))
      if (manual) assert.ok(f.toggleSword())
      f.update(6, { ...still, up: -1 })
      assert.equal(f.visit?.phase, 'walking')
      assert.equal(f.visit.court.site, site)
      assert.equal(f.position.y, y)
      assert.ok(f.toggleSword())
      f.update(4, still)
      assert.ok(f.airborne && f.position.y > y + 15)
      assert.ok(!cragAt(f.position.x, f.position.y, f.position.z))
    }
  }
})

test('the home and hanging peaks cannot look directly into the hidden meadow', () => {
  assert.ok(Math.hypot(abode.x - glade.x, abode.z - glade.z) > 1200)
  const views = [
    { x: abode.x, z: abode.z + 23, y: abode.y + landingHeight },
    ...retreats.map(({ x, y, z }) => ({ x, z, y: y + 30 })),
  ]
  // Sample actual terrain between the approaches and the flower field,
  // independently of fog, forest density and draw distance.
  for (const view of views) {
    for (let dx = -150; dx <= 150; dx += 15) {
      for (let dz = -135; dz <= 135; dz += 15) {
        const x = ancientTree.x + dx, z = ancientTree.z + dz
        if (gladeRadius(x, z) >= 1) continue
        const targetY = ground(x, z) + 2
        let screened = false
        for (let i = 1; i < 240; i++) {
          const t = i / 240
          if (ground(T.MathUtils.lerp(view.x, x, t), T.MathUtils.lerp(view.z, z, t)) >
              T.MathUtils.lerp(view.y, targetY, t)) {
            screened = true
            break
          }
        }
        assert.ok(screened, `exposed sightline from ${view.x},${view.z} to ${x},${z}`)
      }
    }
  }
})

test('the eastern retreat opens onto a continuous shoulder above the ravine', () => {
  const { x, y, z } = abode
  assert.ok(x > quarters.x && x > ravine.x && z > quarters.z && z < ravine.z)
  // A level lawn ending abruptly in a pit or a rim would still allow landing.
  for (const side of [-1, 1]) {
    for (let offset = 21; offset <= 40; offset++) {
      assert.ok(Math.abs(ground(x + side * offset, z + 23) - y) < 13)
    }
  }
  for (let offset = 38; offset <= 60; offset++) {
    const height = ground(x, z + offset)
    assert.ok(height <= y + 1 && height >= y - 12)
  }
  for (let u = -16; u <= 16; u++) {
    for (let v = -34; v <= 4; v++) {
      assert.ok(floorAt(x + u, z + v) >= y + abodeRoof(u, v) + 1)
    }
  }
})

test('the retreat shelf is part of a high mountainside with an impassable overhang', () => {
  const { x, y, z } = abode
  assert.ok(ground(x, z - 40) > y + 65)
  for (let i = -18; i <= 18; i += 2) assert.ok(Math.abs(ground(x + i, z + 20) - y) < 0.15)
  assert.ok(ground(x, z + 110) < y - 50)
  assert.ok(!landingSite(new T.Vector3(x, y + 26, z)))
  const f = new Flight()
  f.position.set(x, y + 40, z + 7)
  f.update(4, { ...still, up: -1 })
  assert.ok(f.airborne && f.position.y >= y + 15)
})

test('the western lookout accepts a landing only on the open side, then lifts clear of its roof', () => {
  const {x,y,z}=lookout
  for (const manual of [true,false]) {
    const f=new Flight()
    f.position.set(x,y+30,z)
    assert.equal(f.destination,null)
    f.position.z+=8
    if (manual) assert.ok(f.toggleSword())
    f.update(5,{...still,up:-1})
    assert.equal(f.visit?.court.site,lookout)
    assert.equal(f.position.y,y)
    f.update(1.7,{...still,boost:true,forward:1})
    assert.equal(f.toggleSword(),false)
    f.update(1.7,{...still,boost:true,forward:-1})
    assert.ok(f.toggleSword())
    f.update(4,still)
    assert.ok(f.airborne && f.position.y>y+15)
    assert.ok(!cragAt(x,f.position.y,z))
  }
})

test('a continuous walk from the workshop to the lecture court, then to the well and back', () => {
  const f = new Flight()
  f.position.set(workshop.x, workshop.y + 42, workshop.z + 15)
  assert.ok(f.toggleSword())
  f.update(6, still)
  const walk = (x, z, site) => {
    const dx = x - f.position.x, dz = z - f.position.z, distance = Math.hypot(dx, dz)
    f.update(distance / 5.4, { ...still, boost: true, forward: -dz / distance, strafe: dx / distance })
    assert.equal(f.visit.court.site, site)
    assert.equal(f.visit.phase, 'walking')
    assert.ok(Math.hypot(x - f.position.x, z - f.position.z) < .01)
  }
  const turnX = spans[1].cross, turnZ = spans[0].cross
  walk(workshop.x, turnZ, workshop)
  walk(turnX, turnZ, lecture)
  walk(turnX, quarters.z - 9, quarters)
  walk(quarters.x, quarters.z - 9, quarters)
  walk(quarters.x, quarters.z + 16, quarters)
  walk(quarters.x, quarters.z - 9, quarters)
  walk(turnX, quarters.z - 9, quarters)
  walk(turnX, turnZ, lecture)
  walk(workshop.x, turnZ, workshop)
  assert.ok(f.toggleSword())
})

test('suspension bridges allow manual sword landing, stop at the rail and preserve the lower flight corridor', () => {
  for (const span of spans) {
    const mid = (span.start + span.end) / 2, y = spanHeight(span, mid)
    const x = span.east ? mid : span.cross, z = span.east ? span.cross : mid
    const f = new Flight()
    f.position.set(x, y + 16, z)
    assert.ok(f.destination.onBridge)
    assert.ok(f.toggleSword())
    f.update(4, still)
    assert.ok(Math.abs(f.position.y - y) < 1e-6)
    f.update(1, { ...still, boost: true, strafe: +!span.east, forward: +span.east })
    const offset = Math.hypot(f.position.x - x, f.position.z - z)
    assert.ok(offset > 1.5 && offset < 1.67)
    assert.ok(f.toggleSword())
    f.update(4, still)
    assert.ok(f.airborne && f.position.y > y + 6)
    for (const sign of [-1, 1]) {
      const pilot = new Flight()
      pilot.position.set(x, y + sign * 10, z)
      if (sign < 0) assert.equal(pilot.destination, null)
      pilot.update(1.6, { ...still, up: -sign })
      assert.ok(pilot.airborne && (pilot.position.y - y) * sign >= 3.99)
    }
  }
})

test('the gate opens on foot, with no automatic run or forced facing', () => {
  const f = new Flight()
  f.startAtGate()
  assert.equal(f.visit.phase, 'walking')
  assert.equal(f.launch, null)
  assert.equal(f.boardingSite, meadow)
  f.update(2, still)
  assert.deepEqual(f.position, gate)
  f.update(0.5, { ...still, strafe: 1 })
  f.update(0.5, { ...still, forward: -1 })
  assert.ok(f.position.x > gate.x + 1 && f.position.z > gate.z + 1)
  f.update(0.3, { ...still, turn: -1 })
  assert.ok(f.yaw < -0.5)
  f.startAtGate()
  f.update(0.5, { ...still, forward: 1 })
  f.update(2, still)
  assert.ok(f.position.z > gate.z - 1.2 && f.position.z < gate.z - 1.1)
  assert.equal(f.visit.phase, 'walking')
  assert.equal(f.launch, null)
})

test('a running or walking departure follows the point and heading where the player clears the lip', () => {
  for (const [hz, boost] of [[20, false], [60, true], [120, true]]) {
    const f = new Flight()
    f.startAtGate()
    const dt = 1 / hz
    f.yaw = 0.09
    for (let i = 0; i < 7 * hz && !f.launch; i++) {
      const before = f.position.clone()
      f.update(dt, { ...still, forward: 1, boost })
      assert.ok(before.distanceTo(f.position) <= 5.41 * dt)
    }
    assert.ok(f.launch && !f.visit)
    const lip = f.position.clone()
    assert.ok(lip.x > 1 && lip.z >= cliff.z && lip.z <= cliff.z + 0.22)
    f.update(0.91, still)
    assert.ok(f.launch.sword > 0 && f.position.x > lip.x)
    f.update(1.7, still)
    assert.ok(f.airborne)
    assert.ok(f.position.z < cliff.z - 30)
    assert.ok(f.position.x > lip.x + 2.8)
    f.update(0.4, still)
    assert.equal(f.speed, 0)
  }
})

test('a diagonal jump towards the ferry clears the eastern spur all the way to free flight', () => {
  const f = new Flight()
  f.startAtGate()
  f.update((gate.z - cliff.z - 1.6) / 2.3, { ...still, forward: 1 })
  f.yaw = 0.7
  for (let i = 0; i < 60 && !f.launch; i++) f.update(1 / 60, { ...still, forward: 1 })
  assert.ok(f.launch)
  for (let i = 0; i < 150 && f.launch; i++) {
    f.update(1 / 60, { ...still, forward: 1 })
    const { x, y, z } = f.position
    if (z < cliff.z - 3) assert.ok(y > riderFloor(x, z))
  }
  assert.ok(f.airborne && f.position.x > 20)
})

test('the monument and pillars are solid, with a walkable pass and an open path to the pier', () => {
  const height = (x, z) => surface(meadow, x - meadow.x, z - meadow.z)
  assert.equal(height(stele.x, stele.z), null)
  assert.ok(floorAt(stele.x, stele.z) >= cliff.y + stele.height)
  const snout = new T.Vector3(0, 0, 2.63).applyAxisAngle(new T.Vector3(0, 1, 0), stele.angle)
  assert.equal(height(stele.x + snout.x, stele.z + snout.z), null)
  assert.ok(floorAt(stele.x + snout.x, stele.z + snout.z) < cliff.y + 3)
  assert.notEqual(height(stele.x + snout.x + 1.44, stele.z + snout.z), null)
  assert.equal(height(3.36, archZ), null)
  assert.notEqual(height(0, archZ), null)
  const f = new Flight()
  f.startAtGate()
  f.update((archZ - gate.z) / 2.3, { ...still, forward: -1 })
  assert.ok(Math.abs(f.position.z - archZ) < 0.01)
  assert.equal(f.toggleSword(), false)
  f.startAtGate()
  f.update((gate.z - cliff.z - 5.55) / 2.3, { ...still, forward: 1 })
  f.update(9, { ...still, strafe: 1, boost: true })
  assert.ok(f.position.x > meadow.x - 5)
  assert.equal(f.boardingSite, meadow)
})

test('summoning and landing at the gate keep the same spot, and the ferry shortcut remains available', () => {
  const f = new Flight()
  f.startAtGate()
  assert.ok(f.toggleSword())
  f.update(4, still)
  assert.equal(f.destination?.site, meadow)
  assert.ok(f.toggleSword())
  f.update(5, still)
  assert.equal(f.visit.phase, 'walking')
  assert.ok(gate.distanceTo(f.position) < 0.001)
  assert.ok(f.ferry())
  assert.equal(f.visit.waiting, true)
  assert.ok(f.ferry())
  assert.equal(f.time, ferryPeriod)
  f.update(4, still)
  assert.ok(f.visit.onDeck)
})

function approach(site) {
  const f = new Flight()
  // The public courts are now behind mountain passes. Cross at altitude,
  // then descend until the landing envelope is reached.
  f.yaw = Math.atan2(site.x, start.z - site.z)
  run(f, 615, { up: 1, boost: true })
  for (let i = 0; i < 2310 && !f.destination; i++) {
    const near = Math.hypot(site.x - f.position.x, site.z - f.position.z) < 31
    run(f, 1, near ? { up: -1, boost: true } : { forward: 1, boost: true })
  }
  assert.equal(f.destination?.site, site)
  assert.ok(f.toggleSword())
  assert.equal(f.toggleSword(), false)
  return f
}

test('both courts support a full landing and a vertical pouch launch with no automatic drive', () => {
  for (const site of [assembly, herbs])
    for (const fps of [16, 60, 120]) {
      const f = approach(site)
      let previousSword = 1
      for (let i = 0; f.visit.phase === 'landing'; i++) {
        assert.ok(i < 4 * fps)
        f.update(1 / fps, still)
        assert.ok(f.visit.sword <= previousSword)
        previousSword = f.visit.sword
        assert.ok(f.position.y >= ground(f.position.x, f.position.z))
        assert.equal(f.dash(), false)
      }
      assert.equal(previousSword, 0)
      const landed = f.position.clone()
      f.update(0.5, { ...still, up: 1 })
      assert.ok(f.position.distanceTo(landed) < 1e-6)
      assert.equal(f.speed, 0)
      assert.ok(f.toggleSword())
      assert.equal(f.toggleSword(), false)
      for (let i = 0; f.visit; i++) {
        assert.ok(i < 4 * fps)
        assert.equal(f.dash(), false)
        f.update(1 / fps, still)
        const sword = f.visit?.sword ?? 1
        assert.ok(sword >= previousSword)
        previousSword = sword
        assert.equal(f.position.x, landed.x)
        assert.equal(f.position.z, landed.z)
      }
      assert.ok(f.position.y > flightFloor(f.position.x, f.position.z))
      run(f, 30)
      assert.equal(f.speed, 0)
      assert.ok(f.dash())
      assert.equal(f.toggleSword(), false)
    }
})

test('walking climbs and descends both flights of steps without crossing the hall or jumping off the plaza', () => {
  const f = approach(assembly)
  f.update(4, still)
  const initial = f.position.clone()
  let steps = 0
  for (let i = 0; i < 250; i++) {
    const previous = f.position.y
    f.update(0.025, { ...still, forward: 1, boost: true })
    const dy = f.position.y - previous
    assert.ok(dy >= 0 && dy < 0.26)
    if (dy > 0.2) steps++
  }
  assert.equal(steps, 28)
  assert.equal(f.position.y, assembly.y + 6.575)
  assert.equal(f.speed, 0)
  assert.equal(f.toggleSword(), false)
  for (let i = 0; i < 360; i++) f.update(1 / 60, { ...still, forward: -1, boost: true })
  assert.equal(f.position.y, initial.y)
  assert.ok(f.visit.point.z < 28.5)
  assert.equal(f.speed, 0)
  assert.ok(f.toggleSword())
  f.startOnCliff()
  assert.equal(f.visit, null)
  assert.equal(f.toggleSword(), false)
})

test('herb beds block lateral motion, while the cross path leads past the cottage to the wall', () => {
  const f = approach(herbs)
  f.update(4, still)
  f.update(1, { ...still, strafe: 1 })
  assert.ok(f.visit.point.x > 0.6 && f.visit.point.x < 0.8)
  assert.equal(f.visit.point.z, 11.39)
  f.update(0.608, { ...still, forward: 1 })
  f.update(3, { ...still, strafe: 1, boost: true })
  assert.ok(f.visit.point.x > 16)
  f.update(2, { ...still, strafe: 1 })
  assert.ok(f.visit.point.x < 20)
  assert.ok(f.toggleSword())
  f.update(4, still)
  assert.equal(f.visit, null)
  assert.ok(f.position.y > flightFloor(f.position.x, f.position.z))
})

test('the garden stair reaches the dispensary and a gate launch clears the roof before climbing', () => {
  const f = approach(herbs)
  f.update(4, still)
  const visit = f.visit
  const start = visit.point.clone()
  const { garden } = makeLandmarks(new T.Scene())
  const ray = new T.Raycaster()
  const down = new T.Vector3(0,-1,0)
  for (let i=0;i<94;i++) {
    f.update(.04, { ...still, forward:1, boost:true })
    if (i%5 === 0) {
      ray.set(new T.Vector3(0, visit.point.y + .36, visit.point.z),down)
      const hit=ray.intersectObject(garden,false)[0]
      assert.ok(hit && Math.abs(hit.point.y-visit.point.y)<.022)
    }
  }
  assert.ok(visit.point.z < -8.7 && visit.point.y > terrace(courses.length))
  for (const {x,z} of [porch, pond, rack, ...beds]) assert.equal(surface(herbs,x,z), null)
  f.update((start.z-visit.point.z)/2.3,{...still,forward:-1})
  assert.ok(visit.point.distanceTo(start)<.01)
  f.update((start.z-arch)/2.3,{...still,forward:1})
  assert.equal(visit.openSky,false)
  assert.ok(f.toggleSword())
  const local = new T.Vector3()
  for (let i=0;i<180 && f.visit;i++){
    f.update(1/60, still)
    local.copy(f.position).sub(herbs).applyAxisAngle(new T.Vector3(0,1,0),-herbs.angle)
    if (local.z < arch+1.52) assert.ok(local.y+1.8 < 4.7)
  }
  assert.ok(f.airborne && local.z > arch+2 && local.y>10)
})

test('skimming every open approach lands in place, then a new launch stays airborne', () => {
  for (const { site, point, name } of [...waypoints, gladeWaypoint]) {
    const f = new Flight()
    f.position.copy(point).setY(flightFloor(point.x, point.z) + 5)
    f.yaw = 1.23
    f.update(0.3, still)
    assert.ok(f.airborne, name)
    assert.equal(f.destination.site, site)
    f.update(0.45, { ...still, up: -1 })
    assert.equal(f.visit?.phase, 'landing', name)
    assert.equal(f.visit.court.site, site)
    f.update(3, still)
    assert.equal(f.visit.phase, 'walking')
    assert.equal(f.visit.sword, 0)
    assert.equal(f.yaw, 1.23)
    assert.ok(Math.hypot(f.position.x - point.x, f.position.z - point.z) < 1e-6)
    const { x, z } = f.visit.point
    assert.equal(f.position.y, site.y + surface(site, x, z))
    assert.ok(f.toggleSword())
    f.update(5, still)
    assert.ok(f.airborne && f.position.y > flightFloor(f.position.x, f.position.z))
  }
})

test('a low forward glide lands under the rider, while climbing, dashing and obstacles prevent capture', () => {
  const p = gladeWaypoint.point.clone()
  p.x += 12
  p.y = flightFloor(p.x, p.z)
  const f = new Flight()
  f.position.copy(p)
  f.update(1 / 60, { ...still, forward: 1 })
  assert.equal(f.visit.phase, 'landing')
  assert.equal(f.visit.to.x, p.x)
  assert.ok(f.visit.to.z < p.z)
  for (const command of ['rise', 'climb', 'dash']) {
    const rider = new Flight()
    rider.position.copy(p)
    if (command === 'climb') rider.aim(0, 0.5)
    if (command === 'dash') rider.dash()
    rider.update(0.1, { ...still, forward: 1, up: command === 'rise' ? 1 : 0 })
    assert.ok(rider.airborne, command)
  }
  for (const [site, x, z] of [
    [herbs, beds[0].x, beds[0].z],
    [assembly, 7.3, 24.75],
    [mainHall, 0, 0],
    [glade, ancientTree.x - glade.x, ancientTree.z - glade.z],
    [meadow, 0, 45],
  ]) {
    const rider = new Flight()
    world(site, new T.Vector3(x, 0, z), rider.position)
    rider.position.y = flightFloor(rider.position.x, rider.position.z)
    rider.update(0.25, { ...still, up: -1 })
    assert.ok(rider.airborne)
  }
})

test('landing requires a nearby courtyard and resetting in mid-descent returns to the cliff', () => {
  const f = new Flight()
  assert.equal(f.toggleSword(), false)
  f.position.set(herbs.x, ceiling, herbs.z)
  assert.equal(f.toggleSword(), false)
  f.position.y = 40
  assert.ok(f.toggleSword())
  f.update(0.58, still)
  f.startOnCliff()
  assert.equal(f.visit, null)
  assert.equal(f.launch.sword, 0)
  assert.equal(f.position.y, cliff.y)
})

test('landing from behind the hall stays above the ridge until the rider clears the eaves', () => {
  const f = new Flight()
  const vertical = new T.Vector3(0, 1, 0)
  f.position.set(36, 0, -19).applyAxisAngle(vertical, assembly.angle).add(assembly)
  f.position.y = flightFloor(f.position.x, f.position.z)
  assert.ok(f.toggleSword())
  const local = new T.Vector3()
  let crossedRoof = false
  for (let i = 0; i < 300 && f.visit.phase === 'landing'; i++) {
    f.update(1 / 60, still)
    local.copy(f.position).sub(assembly).applyAxisAngle(vertical, -assembly.angle)
    if (Math.abs(local.x) < 21.6 && local.z < 3) {
      crossedRoof = true
      assert.ok(local.y > 33)
    }
  }
  assert.ok(crossedRoof)
  assert.equal(f.visit.phase, 'walking')
})

test('the entrance leads into a separate reception valley and leaves the original jump intact', () => {
  assert.ok(Math.hypot(assembly.x - meadow.x, assembly.z - meadow.z) > 240)
  const f = new Flight()
  f.startOnCliff()
  const start = f.position.clone()
  assert.ok(f.enterMeadow())
  assert.equal(f.visit.court.site, meadow)
  assert.deepEqual(f.position, start)
  for (let i = 0; i < 590; i++) {
    const prev = f.position.clone()
    f.update(1 / 60, { ...still, forward: 1, boost: true })
    assert.ok(f.position.distanceTo(prev) < 0.135)
    assert.ok(f.position.y >= ground(f.position.x, f.position.z) - 0.005)
  }
  assert.ok(Math.abs(f.position.x - meadow.x) < 1)
  assert.ok(f.toggleSword())
  f.update(5, still)
  assert.equal(f.visit, null)
  assert.equal(f.destination?.site, meadow)
  assert.ok(f.toggleSword())
  f.update(5, still)
  assert.equal(f.visit.phase, 'walking')
  f.startOnCliff()
  f.update(0.5, { ...still, forward: 1 })
  assert.equal(f.enterMeadow(), false)
})

test('the flared hull clears both berths and the sweeping oars retract before docking', () => {
  const { sail } = makeLandmarks(new T.Scene())
  const ship = sail(0)
  const oars = ship.children.find(mesh => mesh.isInstancedMesh)
  const p = new T.Vector3(), stroke = new T.Matrix4()
  const hull = ship.geometry.attributes.position
  oars.geometry.computeBoundingBox()
  const length = oars.geometry.boundingBox.max.z
  let clearance = Infinity, strokes = 0
  for (let i = 0; i < ferryPeriod * 10; i++) {
    const t = i / 10
    sail(t)
    ship.updateMatrix()
    for (let j = 0; j < hull.count; j++) {
      if (hull.getY(j) > 0.25) continue
      p.fromBufferAttribute(hull, j).applyMatrix4(ship.matrix)
      clearance = Math.min(clearance, p.y - ground(p.x, p.z))
    }
    if (t % legTime <= stopTime) assert.equal(oars.visible, false)
    if (!oars.visible) continue
    strokes++
    for (let j = 0; j < oars.count; j++) {
      oars.getMatrixAt(j, stroke)
      stroke.premultiply(ship.matrix)
      // Test full extension even while the blade is being drawn in.
      for (let k = 0; k <= 12; k++) {
        p.set(0, 0, length * k / 12).applyMatrix4(stroke)
        clearance = Math.min(clearance, p.y - ground(p.x, p.z))
      }
    }
  }
  assert.ok(strokes > 0)
  assert.ok(clearance > 0.55)
})

test('the ferry completes its trip, loads four novices and leaves them on the hall side', () => {
  const ship = new T.Object3D(),
    p = new T.Vector3()
  const riders = passengers(),
    state = {}
  for (const [time, at] of [
    [0, valleyPier],
    [8.9, valleyPier],
    [legTime, hallPier],
    [legTime + 8.9, hallPier],
    [ferryPeriod, valleyPier],
  ]) {
    ferryPose(time, ship)
    assert.ok(ship.position.distanceTo(at) < 1e-5)
  }
  for (let i = 0; i < ferryPeriod * 10; i++) {
    ferryPose(i / 10, ship)
    for (let x = -20; x <= 22; x += 2) {
      for (let z = -4; z <= 4; z += 2) {
        p.set(x, -6 + Math.abs(z) * 0.87 + Math.max(0, Math.abs(x) - 12) * 0.5, z)
          .applyQuaternion(ship.quaternion)
          .add(ship.position)
        assert.ok(p.y > ground(p.x, p.z))
      }
    }
  }
  for (const rider of riders.slice(0, 4)) {
    rider.sample(0, p, state)
    assert.ok(p.z > valleyPier.z + 8)
    for (let i = 0; i < 12 * (legTime - 8.9); i++) {
      const t = 8.9 + i / 12
      ferryPose(t, ship)
      rider.sample(t, p, state)
      p.sub(ship.position).applyQuaternion(ship.quaternion.clone().invert())
      assert.ok(Math.abs(p.x) < 6 && Math.abs(p.z) < 5 && Math.abs(p.y) < 0.09)
    }
    rider.sample(legTime + 12, p, state)
    p.sub(mainHall).applyAxisAngle(new T.Vector3(0, 1, 0), -mainHall.angle)
    assert.ok(Math.abs(p.x) < 16 && p.z > 62 && p.z < 66)
    assert.ok(Math.abs(p.y - 0.27) < 0.15)
  }
})

test('disciples visit each platform and take off again clear of the valley pier and garden gate', () => {
  let seed = 717
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const p = new T.Vector3(),
    q = p.clone(),
    local = p.clone(),
    up = new T.Vector3(0, 1, 0)
  const state = {}
  const stops = new Set()
  const ferry = new T.Object3D()
  for (const pilot of shuttlePaths(rand)) {
    for (let j = 0; j < 24; j++) {
      const t = pilot.first + j * pilot.period
      pilot.sample(t + 1, p, state)
      assert.equal(state.sword, 0)
      assert.equal(p.y, state.floor)
      const site = [herbs, meadow, assembly, mainHall].find(
        (site) => Math.hypot(site.x - p.x, site.z - p.z) < (site === mainHall ? 61 : 34)
      )
      assert.ok(site)
      stops.add(site)
      pilot.sample(t + 1, q)
      assert.ok(p.equals(q))
      pilot.sample(t + 14, p, state)
      assert.equal(state.sword, 1)
    }
    for (let k = 0; k < 24 * pilot.period * 12; k++) {
      pilot.sample(k / 12, p)
      assert.ok(p.y >= ground(p.x, p.z) - 0.01 && p.y < ceiling)
      ferryPose(k / 12, ferry)
      local.copy(p).sub(ferry.position).applyQuaternion(ferry.quaternion.invert())
      assert.ok(Math.abs(local.x) > 24 || Math.abs(local.z) > 5 || local.y > 6 || local.y < -6)
      local.copy(p).sub(valleyPier)
      assert.ok(Math.abs(local.x) > 31 || Math.abs(local.z) > 7 || local.y > 29 || local.y < -7)
      local.copy(p).sub(herbs).applyAxisAngle(up, -herbs.angle)
      assert.ok(Math.abs(local.x) > 5 || Math.abs(local.z - 18.5) > 2 || local.y > 6.6 || local.y < 2)
    }
  }
  assert.equal(stops.size, 4)
})

test('plaza patrols stay on foot along the terraces and stairs', () => {
  const p = new T.Vector3(),
    before = p.clone(),
    state = {}
  for (const route of residentPaths()) {
    route.sample(0, before)
    for (let i = 1; i <= 1800; i++) {
      route.sample(i / 30, p, state)
      assert.equal(state.sword, 0)
      assert.ok(p.distanceTo(before) < 0.16)
      assert.ok(p.y >= ground(p.x, p.z) - 0.01)
      before.copy(p)
    }
  }
})

function embark() {
  const f = new Flight()
  f.startOnCliff()
  assert.ok(f.ferry())
  assert.equal(f.visit.phase, 'boarding')
  assert.equal(f.dash(), false)
  f.update(3, still)
  assert.equal(f.visit.phase, 'walking')
  assert.equal(f.visit.onDeck, true)
  return f
}

test('automatic disembarkation goes around the novice chest on either side', () => {
  for (const [x, z] of [[3.85, .43], [3.85, 3], [12, 1.4], [16, 1.9], [19.1, 1.7]]) {
    const f = embark()
    const v = f.visit
    v.point.set(x, deckHeightAt(x, z), z)
    f.time = 0
    assert.ok(f.ferry())
    for (let i = 0; i < 540 && f.visit === v; i++) {
      f.update(1 / 60, still)
      if (v.point.x > 1.5) assert.notEqual(deckHeightAt(v.point.x, v.point.z), null)
    }
    assert.notEqual(f.visit, v)
  }
})

test('walking across either pier preserves the step, permits backing out, and reaches the opposite shore', () => {
  for (const site of [meadow, mainHall]) {
    const f = new Flight()
    f.time = site === meadow ? 0 : legTime
    const arrival = f.time + legTime
    f.visit = atPier(f, site)
    const yaw = f.yaw
    const forward = { ...still, forward: 1 }
    const start = f.position.clone()
    let stride = 0
    for (let i = 0; i < 48; i++) {
      f.update(1 / 16, forward)
      assert.ok(Math.abs(f.speed - 2.3) < 1e-6)
      assert.ok(f.visit.stride > stride)
      assert.equal(f.visit.phase, 'walking')
      assert.ok(Math.abs(f.yaw - yaw) < 1e-6)
      stride = f.visit.stride
    }
    assert.ok(f.visit.onDeck)
    f.update(0.2, still)
    f.update(3, { ...still, forward: -1 })
    assert.equal(f.visit.court.site, site)
    assert.ok(f.position.distanceTo(start) < 1e-6)
    // The shortcut window has closed, but running aboard is still possible.
    f.update(2, { ...forward, boost: true })
    assert.ok(f.visit.onDeck)
    f.update(arrival - f.time + 0.1, still)
    f.update(3.6, forward)
    assert.equal(f.visit.court.site, site === meadow ? mainHall : meadow)
    assert.equal(f.visit.phase, 'walking')
  }
})

test('only the docked gate connects to land, with a safe edge on both sides after departure', () => {
  const run = { ...still, forward: 1, boost: true }
  for (const [site, pier] of piers) {
    const f = new Flight()
    f.time = (site === meadow ? 0 : legTime) + stopTime - 0.1
    f.visit = atPier(f, site)
    f.update(3, run)
    assert.equal(f.visit.court.site, site)
    assert.ok(Math.abs(f.visit.point.z - pier.edge) < 0.1)
    const edge = f.position.clone()
    f.update(1, run)
    assert.ok(f.position.distanceTo(edge) < 1e-6)
  }
  const f = embark()
  f.update(2, { ...still, strafe: 1, boost: true })
  assert.ok(f.visit.onDeck)
  assert.ok(f.visit.point.z <= 6)
  f.update(stopTime - f.time, still)
  f.update(4, { ...still, strafe: -1, boost: true })
  assert.ok(f.visit.onDeck)
  assert.ok(Math.abs(f.visit.point.z + 6) < 0.1)
})

test('sword landing tracks the moving deck through departure, bank, docking and the return leg', () => {
  const ship = new T.Object3D()
  const target = new T.Vector3()
  for (const time of [0, 8.8, 12, 20, 31.8, 35, 42.8, 49, 55, 66.6]) {
    const f = new Flight()
    f.time = time
    ferryPose(time, ship)
    const x = time % 2 ? 19 : -12
    f.position.set(x, 39, x > 0 ? -3 : 2).applyQuaternion(ship.quaternion).add(ship.position)
    if (time === 35) assert.equal(landingSite(f.position).site, mainHall)
    assert.ok(f.destination.onDeck)
    assert.ok(f.toggleSword())
    assert.equal(f.visit.phase, 'landing')
    assert.equal(f.toggleSword(), false)
    assert.equal(f.ferry(), false)
    const local = f.visit.point.clone()
    assert.equal(local.y, deckHeightAt(local.x, local.z))
    for (let i = 0; i < 90; i++) {
      f.update(1 / 20, still)
      assert.ok(f.position.distanceTo(f.previous) < 6)
      if (f.visit.elapsed < f.visit.duration + 0.62) continue
      ferryPose(f.time, ship)
      target.copy(local).applyQuaternion(ship.quaternion).add(ship.position)
      assert.ok(f.position.distanceTo(target) < 1e-6)
    }
    assert.equal(f.visit.phase, 'walking')
    assert.equal(f.visit.sword, 0)
    assert.equal(f.speed, 0)
    f.update(0.3, { ...still, forward: 1 })
    assert.ok(f.visit.point.x > local.x)
    assert.ok(f.toggleSword())
    f.update(3, still)
    assert.ok(f.airborne)
  }
})

test('skimming a moving ferry attaches to the actual open deck spot without pressing F', () => {
  const f = new Flight()
  f.time = 19
  const ship = ferryPose(f.time, new T.Object3D())
  for (const [x, y, z] of [[0.35, 2, 0], [3, 2, 7], [3, -1, 3], [3, 6, 3]]) {
    f.position.set(x, y, z).applyQuaternion(ship.quaternion).add(ship.position)
    assert.equal(ferryLanding(f.time, f.position, 2.5), null)
  }
  f.position.set(3, 2.2, 3).applyQuaternion(ship.quaternion).add(ship.position)
  f.update(1 / 60, still)
  assert.equal(f.visit?.phase, 'landing')
  assert.ok(f.visit.onDeck)
  const { point, from } = f.visit
  assert.equal(point.x, from.x)
  assert.equal(point.z, from.z)
  const local = point.clone()
  f.update(2, still)
  assert.equal(f.visit.phase, 'walking')
  ferryPose(f.time, ship)
  assert.ok(f.position.distanceTo(local.applyQuaternion(ship.quaternion).add(ship.position)) < 1e-6)
  assert.ok(f.toggleSword())
  f.update(4, still)
  assert.ok(f.airborne)
})

test('a docked ferry accepts a descent even where the main pier limits the flight height', () => {
  for (const time of [0, 35]) {
    const f = new Flight()
    f.time = time
    const ship = ferryPose(time, new T.Object3D())
    f.position.set(2, 12, 3).applyQuaternion(ship.quaternion).add(ship.position)
    const floor = flightFloor(f.position.x, f.position.z)
    if (time === 35) assert.ok(floor > ship.position.y + 2.5)
    f.update(0.15, still)
    assert.ok(f.airborne)
    f.update(0.8, { ...still, up: -1 })
    assert.ok(f.visit?.onDeck)
    assert.equal(f.visit.phase, 'landing')
    f.update(2, still)
    assert.equal(f.visit.phase, 'walking')
    assert.ok(Math.abs(f.visit.point.x - 2) < 1e-6 && Math.abs(f.visit.point.z - 3) < 1e-6)
  }
})

test('the ferry cannot catch a dash, a rider below deck or a distant flyby', () => {
  const f = new Flight()
  f.time = 19
  const ship = ferryPose(f.time, new T.Object3D())
  for (const [x, y, z] of [
    [0, -2, 0],
    [25, 2, 0],
    [0, landingHeight + 1, 0],
    [0, 12, 14],
    [34, 8, 0],
  ]) {
    f.position.set(x, y, z).applyQuaternion(ship.quaternion).add(ship.position)
    assert.equal(ferryLanding(f.time, f.position), null)
  }
  f.position.copy(ship.position)
  f.position.y += 30
  assert.ok(f.destination.onDeck)
  assert.ok(f.dash())
  assert.equal(f.toggleSword(), false)
})

test('riding the entire loop preserves a stationary deck position, including turns and roll', () => {
  const ship = new T.Object3D(),
    at = new T.Vector3()
  for (const fps of [17, 60]) {
    const f = embark()
    const local = f.visit.point.clone()
    for (let i = 0; i < fps * ferryPeriod; i++) {
      f.update(1 / fps, still)
      ferryPose(f.time, ship)
      at.copy(local).applyQuaternion(ship.quaternion).add(ship.position)
      assert.ok(at.distanceTo(f.position) < 1e-6)
      assert.equal(f.speed, 0)
      assert.equal(f.visit.sword, 0)
    }
  }
})

test('the player can run to the bow, slide against rails and leave through the gate at either stop', () => {
  const f = embark()
  f.update(stopTime, still)
  assert.equal(f.ferry(), false)
  const move = { ...still, forward: 1, boost: true }
  f.update(5, move)
  assert.ok(f.visit.point.x > 21 && f.visit.point.x <= 21.7)
  assert.ok(f.visit.point.y > 1.6)
  f.update(2, { ...still, strafe: 1, boost: true })
  assert.ok(f.visit.point.z > 2 && f.visit.point.z < 2.6)
  assert.equal(f.visit.point.y, deckHeightAt(f.visit.point.x, f.visit.point.z))
  assert.equal(deckHeightAt(0.35, 0), null)
  assert.equal(deckHeightAt(14.5, 0), null)
  f.update(legTime + 0.05 - f.time, still)
  assert.ok(f.ferry())
  f.update(7, still)
  assert.equal(f.visit.court.site, mainHall)
  assert.equal(f.visit.phase, 'walking')
  assert.ok(Math.abs(f.visit.point.z - 66) < 0.01)
  f.update(12, move)
  assert.ok(f.visit.point.z < 5)
  assert.ok(Math.abs(f.position.y - mainHall.y - 10.83) < 1e-6)
  assert.ok(f.ferry())
  assert.ok(f.visit.waiting)
  assert.ok(f.ferry())
  assert.equal(f.time, ferryPeriod + legTime)
  f.update(legTime + 0.2, still)
  assert.ok(f.ferry())
  f.update(4, still)
  assert.equal(f.visit.court.site, meadow)
  assert.ok(Math.abs(f.visit.point.z + 32) < 0.01)
  assert.equal(f.visit.phase, 'walking')
})

test('walk through the gallery and hall, return outside and summon the sword', () => {
  const f = new Flight()
  world(mainHall, new T.Vector3(0, 33, 50), f.position)
  assert.ok(f.toggleSword())
  f.update(6, still)
  assert.equal(f.visit.court.site, mainHall)
  const walkTo = z => {
    const delta = f.visit.point.z - z
    f.update(Math.abs(delta) / 5.4, { ...still, forward: Math.sign(delta), boost: true })
    assert.ok(Math.abs(f.visit.point.z - z) < 0.01)
    assert.ok(Math.abs(f.position.y - mainHall.y - surface(mainHall, 0, z)) < 0.001)
  }
  for (const z of [12, -16, -28, -41]) {
    walkTo(z)
    assert.equal(f.toggleSword(), false)
  }
  walkTo(4)
  assert.equal(f.visit.openSky, true)
  walkTo(44)
  assert.ok(f.toggleSword())
  f.update(4, still)
  assert.ok(f.airborne)
})

test('late arrivals can wait, walk away, or explicitly skip to the next boarding window', () => {
  const f = new Flight()
  f.startOnCliff()
  f.update(stopTime - 0.4, still)
  assert.ok(f.ferry())
  assert.ok(f.visit.waiting)
  f.update(0.2, { ...still, forward: -1 })
  assert.ok(!f.visit.waiting)
  assert.ok(f.ferry())
  assert.ok(f.visit.waiting)
  assert.ok(f.ferry())
  assert.equal(f.time, ferryPeriod)
  f.update(3, still)
  assert.ok(f.visit.onDeck)
  f.startOnCliff()
  assert.equal(f.time, ferryPeriod + 3)
  f.update(ferryPeriod - 4, still)
  assert.ok(f.enterMeadow())
  assert.ok(f.ferry())
  for (let i = 0; i < 240; i++) f.update(1 / 60, still)
  assert.equal(f.visit.phase, 'walking')
  assert.ok(f.visit.onDeck)
})

test('pouch summon leaves a moving vessel clear of the deck and returns to a stationary hover', () => {
  for (const time of [4, 9.1, 13, 19, 25, 29.7, 33.9, 38, 45, 51, 60, 66.2]) {
    for (const [x, z] of [
      [-6.9, -4.8],
      [1.46, 1.36],
      [21, 0.5],
    ]) {
      const f = embark()
      f.visit.point.set(x, deckHeightAt(x, z), z)
      f.update(time - f.time, still)
      const foot = f.position.clone()
      assert.ok(f.toggleSword())
      assert.equal(f.toggleSword(), false)
      assert.equal(f.ferry(), false)
      f.update(0.4, still)
      assert.ok(f.visit.sword > 0 && f.visit.sword < 1)
      assert.ok(f.position.distanceTo(foot) < 24)
      f.update(2.1, still)
      assert.equal(f.visit, null)
      assert.ok(f.position.y >= flightFloor(f.position.x, f.position.z))
      const pos = f.position.clone()
      f.update(0.5, still)
      assert.ok(f.position.equals(pos))
      assert.equal(f.speed, 0)
      assert.ok(f.dash())
    }
  }
})

test('scouting follows the view through complete turns and never points to the hidden field', () => {
  assert.deepEqual(new Set(waypoints.map((w) => w.site)), new Set([mainHall, assembly, herbs, meadow, workshop, lecture, quarters]))
  assert.equal(facingPlace(start, 0).site, mainHall)
  for (const target of waypoints) {
    const yaw = bearing(start, 0, target)
    for (const turns of [-3, 0, 4]) {
      const angle = yaw + turns * 2 * Math.PI
      assert.equal(facingPlace(start, angle), target)
      for (const previous of waypoints) assert.equal(facingPlace(start, angle, previous), target)
      assert.ok(Math.abs(bearing(start, angle, target)) < 1e-10)
    }
    assert.notEqual(facingPlace(glade, yaw).site, glade)
  }
  const palace = facingPlace(start, 0)
  const hall = waypoints.find((w) => w.site === assembly)
  const halfway = (bearing(start, 0, palace) + bearing(start, 0, hall)) / 2
  assert.equal(facingPlace(start, halfway - 0.02, palace), palace)
  assert.equal(facingPlace(start, halfway - 0.14, palace), hall)
})

test('only a chart with the discovered glade guides the rider there, clear of the crown', () => {
  const known = [...waypoints, gladeWaypoint]
  const yaw = bearing(start, 0, gladeWaypoint)
  assert.notEqual(facingPlace(start, yaw), gladeWaypoint)
  assert.equal(facingPlace(start, yaw, null, known), gladeWaypoint)
  const p = gladeWaypoint.point.clone().setY(glade.y + 50)
  assert.equal(facingPlace(p, Math.PI, null, known), gladeWaypoint)
  assert.equal(altitudeHint(p, gladeWaypoint).text, '降至 279 m')
  assert.equal(landingSite(p), null)
  p.y = 279
  assert.equal(landingSite(p).site, glade)
  p.set(ancientTree.x, 320, ancientTree.z)
  assert.match(altitudeHint(p, gladeWaypoint).text, /树冠/)
})

test('scouting recommends a climb across ridges, a descent over the court and no descent onto the roof', () => {
  const palace = facingPlace(start, 0)
  assert.match(altitudeHint(start, palace).text, /^升至/)
  assert.equal(altitudeHint(start.clone().setY(250), palace).text, '可平飞')
  const rooftop = new T.Vector3(mainHall.x, mainHall.y + 100, mainHall.z)
  assert.equal(altitudeHint(rooftop, palace).text, '移向殿前广场')
  for (const target of waypoints) {
    const p = target.point.clone()
    p.y += landingHeight
    assert.equal(landingSite(p), null)
    assert.equal(facingPlace(p, Math.PI), target)
    assert.equal(altitudeHint(p, target).overhead, true)
    p.y -= 5
    assert.ok(p.y >= floorAt(p.x, p.z))
    assert.equal(landingSite(p).site, target.site)
  }
})

test('public sites are separated by mountain passes, and the glade only reveals itself locally', () => {
  const f = new Flight()
  // The council court is now the first stop beyond the palace. The
  // residential peaks and the herb beds are past the snow pass.
  assert.equal(assembly.x, -490)
  assert.equal(assembly.z, -690)
  assert.ok(Math.hypot(assembly.x - meadow.x, assembly.z - meadow.z) > 1000)
  for (const site of [meadow, workshop, lecture, quarters, herbs]) {
    assert.ok(Math.hypot(site.x - mainHall.x, site.z - mainHall.z) > 500)
    assert.ok(Math.hypot(site.x - glade.x, site.z - glade.z) > 240)
  }
  assert.ok(Math.hypot(assembly.x - herbs.x, assembly.z - herbs.z) > 500)
  assert.ok(mainHall.width * mainHall.depth > 5 * assembly.width * assembly.depth)
  f.position.set(glade.x, glade.y + 50, glade.z)
  assert.equal(f.destination, null)
  f.position.set(glade.x - 40, glade.y + 17, glade.z)
  assert.equal(f.destination, null)
  f.position.x = glade.x
  assert.equal(f.destination.site, glade)
  assert.ok(f.toggleSword())
  f.update(4, still)
  assert.equal(f.visit.phase, 'walking')
  assert.equal(f.ferry(), false)
  f.update(4, { ...still, forward: 1, boost: true })
  assert.ok(f.position.z < glade.z)
  assert.ok(Math.abs(f.position.y - ground(f.position.x, f.position.z)) < 1e-6)
  assert.ok(f.toggleSword())
  f.update(4, still)
  assert.equal(f.visit, null)
  assert.ok(f.position.y > flightFloor(f.position.x, f.position.z))
})

test('the white meadow joins two high ridges, with an open drop to the east', () => {
  const { x, z } = ancientTree
  for (let d = 0; d <= 235; d += 5) {
    assert.ok(ground(x - d, z) > glade.y - 20)
    assert.ok(ground(x, z - d) > glade.y - 20)
  }
  assert.ok(ground(x + 220, z) < glade.y - 130)
  assert.ok(ground(x - 220, z) > glade.y)
  assert.ok(ground(x, z - 220) > glade.y)
  assert.equal(landingSite(new T.Vector3(x, glade.y + 22, z)), null)
  assert.ok(flightFloor(x, z) > glade.y + 55)
  assert.ok(!waypoints.some((target) => target.site === glade))
})

test('the glade can be reached from the cliff and explored on foot up to the cloud overlook', () => {
  const f = new Flight()
  f.startOnCliff()
  f.update(0.1, { ...still, forward: 1 })
  f.update(3.1, still)
  const dx = ancientTree.x + 60 - f.position.x, dz = f.position.z - ancientTree.z - 48
  f.aim(Math.atan2(dx, dz) - f.yaw, 0)
  f.update(11, { ...still, up: 1, boost: true })
  f.level()
  f.update(Math.hypot(dx, dz) / 68 + .17, { ...still, forward: 1, boost: true })
  f.update(4.2, { ...still, up: -1, boost: true })
  assert.equal(f.destination.site, glade)
  const position = f.position.clone()
  assert.ok(f.toggleSword())
  f.update(4, still)
  assert.equal(f.visit.phase, 'walking')
  assert.ok(Math.hypot(f.position.x - position.x, f.position.z - position.z) < 0.01)
  const move = { ...still, forward: 1, boost: true }
  f.update(23, move)
  const trunk = Math.hypot(f.position.x - ancientTree.x, f.position.z - ancientTree.z)
  assert.ok(trunk >= 5.6 && trunk < 7)
  assert.ok(f.toggleSword())
  f.update(4, still)
  assert.ok(f.airborne)
  assert.ok(f.position.y >= flightFloor(f.position.x, f.position.z))
  assert.ok(Math.hypot(f.position.x - ancientTree.x, f.position.z - ancientTree.z) > ancientTree.radius)
  f.position.set(ancientTree.x + 60, glade.y + 20, ancientTree.z)
  assert.ok(f.toggleSword())
  f.update(4, still)
  f.yaw = Math.PI / 2
  f.update(24, move)
  assert.ok(f.position.x > ancientTree.x + 145)
  assert.ok(gladeRadius(f.position.x, f.position.z) <= 0.992)
  assert.ok(Math.abs(f.position.y - ground(f.position.x, f.position.z)) < 0.01)
  assert.ok(f.toggleSword())
  f.update(4, still)
  assert.ok(f.airborne)
})

test('the lake feeds a continuous flight channel under the root arch all the way to the waterfall', () => {
  for (let s = -570; s <= 237; s++) {
    for (const offset of [-3, 0, 3]) {
      const v = stream(s) + offset
      const x = bankX(s,v), z = bankZ(s,v)
      assert.ok(ground(x,z) < 0, 'dry riverbed at ' + s)
      assert.ok(riderFloor(x,z) < 1.1, 'blocked stream at ' + s)
    }
  }
  const f = new Flight()
  f.position.set(bankX(-24,0), 2, bankZ(-24,0))
  f.yaw = Math.PI / 2 - ravine.angle
  assert.ok(f.dash())
  run(f, 32, { forward: 1 })
  assert.ok(upstream(f.position.x,f.position.z) > 15)
  assert.equal(f.position.y, 2)
  assert.equal(f.destination, null)
})

test('the high bough and the shelf behind the veil support landing, walking and takeoff', () => {
  const point = new T.Vector3()
  for (let i = -10; i <= 10; i++) {
    for (let j = -10; j <= 10; j++) {
      world(cave, point.set(i * cave.width / 10, 0, j * cave.depth / 10), point)
      assert.ok(Math.abs(ground(point.x, point.z) - cave.y) < .05)
    }
  }
  for (const site of [bough, cave]) {
    const f = new Flight()
    if (site === cave) {
      f.position.set(bankX(219, spring.v), 6, bankZ(219, spring.v))
      f.yaw = Math.PI / 2 - ravine.angle
      run(f, 66, {forward: 1})
    } else f.position.set(site.x, site.y+7, site.z)
    assert.equal(f.destination?.site, site)
    assert.ok(f.toggleSword())
    f.update(2,still)
    assert.equal(f.visit.phase, 'walking')
    const p = f.position.clone()
    f.yaw = -site.angle
    f.update(.6,{ ...still, forward:1 })
    assert.ok(f.position.distanceTo(p)>1)
    assert.ok(f.toggleSword())
    f.update(4,still)
    assert.ok(f.airborne)
    assert.ok(f.position.y > riderFloor(f.position.x,f.position.z))
    if (site === cave) {
      assert.ok(f.position.y < 11)
      f.yaw = -Math.PI/2 - ravine.angle
      f.update(1,{ ...still, forward:1 })
      assert.ok(upstream(f.position.x,f.position.z) < 235)
    }
    f.position.set(site.x,site.y+6,site.z)
    f.update(.75,{ ...still, up:-1 })
    assert.equal(f.visit?.court.site,site)
  }
  assert.equal(landingSite(new T.Vector3(bough.x, 4, bough.z)), null)
  assert.equal(landingSite(new T.Vector3(cave.x, 45, cave.z)), null)
})

test('the outer range includes a high headwater, deep pool, snow line and northern gorge', () => {
  assert.ok(ground(falls.x - 45, falls.z) < falls.y)
  assert.ok(flightFloor(falls.x - 45, falls.z) >= falls.y + 2)
  assert.ok(ground(falls.x + 25, falls.z) < 0)
  assert.ok(ground(-150, -880) > 300)
  assert.ok(ground(135, 492) > 0)
  assert.ok(ground(0, -1490) < 0)
  assert.ok(ground(0, -1990) > 180)
  const behind = boundary - Math.hypot(meadow.x, meadow.z - basinZ)
  assert.ok(behind > meadow.depth && behind < 125)
  for (const place of [gate, meadow, falls, mainHall, herbs, glade, assembly])
    assert.ok(Math.hypot(place.x, place.z - basinZ) < boundary - 50)
  for (let z = basinZ - boundary; z <= basinZ + boundary; z += 19)
    for (let x = -boundary; x <= boundary; x += 19)
      if (Math.hypot(x, z - basinZ) < boundary) assert.ok(flightFloor(x,z) < ceiling)
})

test('steering on deck keeps the chosen view relative to the rail during docking', () => {
  const f = embark()
  f.update(0.45, { ...still, turn: 1 })
  const heading = f.yaw + f.visit.frame.rotation.y
  f.update(legTime - f.time + 0.2, still)
  assert.ok(Math.abs(f.yaw + f.visit.frame.rotation.y - heading) < 1e-6)
  assert.ok(f.ferry())
  f.startOnCliff()
  assert.equal(f.visit, null)
  assert.ok(f.launch)
  assert.ok(f.ferry())
  assert.ok(f.visit.waiting)
  assert.ok(f.toggleSword())
  f.update(4, still)
  assert.equal(f.visit, null)
})

test('a full turn plus a quarter turn at hover aims the sword without moving at any frame rate', () => {
  for (const fps of [17, 60, 120]) {
    const f = new Flight()
    f.aim(2.5 * Math.PI, Math.PI / 6)
    run(f, fps, {}, 1 / fps)
    assert.deepEqual(f.position, start)
    assert.ok(Math.abs(f.yaw - 2.5 * Math.PI) < 1e-6)
    assert.ok(Math.abs(f.heading.length() - 1) < 1e-6)
    assert.ok(Math.abs(f.heading.y - 0.5) < 1e-6)
    assert.ok(f.heading.x > 0.86 && Math.abs(f.heading.z) < 1e-6)
    run(f, fps, { forward: 1 }, 1 / fps)
    assert.ok(f.position.y > start.y + 14 && f.position.x > 25)
    assert.ok(Math.abs(f.position.z - start.z) < 1e-6)
    const at = f.position.clone()
    run(f, fps, {}, 1 / fps)
    assert.deepEqual(f.position, at)
    f.level()
    run(f, 6, { forward: 1 })
    assert.equal(f.position.y, at.y)
    assert.ok(f.position.x > at.x)
  }
})

test('mouse steering bends an ongoing flight, and strafing keeps the same cruise speed', () => {
  const f = new Flight()
  f.position.y = 208
  run(f, 75, { forward: 1 })
  f.aim(Math.PI / 2, -Math.PI / 4)
  run(f, 60, { forward: 1 })
  assert.ok(f.position.x > 22 && f.position.y < 185 && f.position.z < start.z - 36)
  assert.ok(Math.abs(f.speed - 36) < 0.01)
  const x = f.position.x,
    y = f.position.y,
    z = f.position.z
  run(f, 60, { strafe: 1 })
  assert.ok(f.position.z > z + 29)
  assert.ok(Math.abs(f.position.x - x) < 1e-5)
  assert.equal(f.position.y, y)
  run(f, 90, { forward: 1, strafe: -1, boost: true })
  assert.ok(f.speed > 67 && f.speed <= 68.00001)
})

test('dash uses a unit sight line and can curve from a climb into a dive', () => {
  const f = new Flight()
  f.position.y = 160
  f.aim(0, Math.PI / 6)
  run(f, 48)
  assert.ok(f.dash())
  run(f, 60)
  assert.ok(f.position.y > 208 && f.position.z < 160)
  assert.ok(Math.abs(f.speed - 120) < 0.01)
  const here = f.position.clone()
  f.aim(-Math.PI / 2, -Math.PI / 3)
  run(f, 45)
  assert.ok(f.position.x < -60 && f.position.y < here.y - 32)
  assert.ok(Math.abs(f.speed - 120) < 0.01)
  f.startOnCliff()
  f.aim(2, 2)
  assert.equal(f.pitch, 0)
  assert.equal(f.targetPitch, 0)
  assert.equal(f.pendingYaw, 0)
})

test('pitch stops short of inversion and respects the lake, bridge and ceiling', () => {
  const f = new Flight()
  f.aim(0, -Math.PI)
  run(f, 130, { forward: 1 })
  assert.ok(f.heading.y < -0.99 && f.heading.z < 0)
  assert.equal(f.position.y, 1.05)
  f.aim(0, 2 * Math.PI)
  run(f, Math.ceil((ceiling / 67 + 1) * 60), { forward: 1, boost: true })
  assert.ok(f.heading.y > 0.99 && f.heading.z < 0)
  assert.equal(f.position.y, ceiling)
  const x = (bridge.east + bridge.west) / 2
  for (const sign of [-1, 1]) {
    f.reset()
    f.position.set(x, deckHeight(x) - sign * 12, bridge.z)
    f.aim(0, sign * Math.PI)
    run(f, 60)
    run(f, 30, { forward: 1 })
    assert.equal(f.position.y, deckHeight(x) - sign * 4)
  }
})
