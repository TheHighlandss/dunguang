import assert from 'node:assert/strict'
import { test } from 'node:test'
import { MeshBasicMaterial, Scene, Vector3 } from 'three'
import { weatherAt } from '../src/world/environment/almanac.ts'
import { surface, waypoints } from '../src/world/courtyard.ts'
import { residentPaths } from '../src/npc/disciples.ts'
import { Flight } from '../src/flight/flight.ts'
import { Tales, findSecret, summitAction } from '../src/story/tales.ts'
import { abode, kiln, nursery } from '../src/world/sky-crags.ts'
import { ancientTree, assembly, falls, glade, herbs, mainHall, terrain } from '../src/world/valley.ts'

terrain(new Scene(), new MeshBasicMaterial())
const still = { up: 0, forward: 0, turn: 0, boost: false }
test('walk through the passage, draw water only inside, then revive the herb once across saves', () => {
  const f = new Flight()
  const found = new Set()
  const land = (site, z) => {
    f.reset()
    f.position.set(site.x, site.y + 31, site.z + z)
    assert.ok(f.toggleSword())
    f.update(6, still)
    assert.equal(f.visit.court.site, site)
  }
  const walk = (x, z) => {
    const dx = x - f.visit.point.x,
      dz = z - f.visit.point.z,
      d = Math.hypot(dx, dz)
    f.update(d / 5.4, { ...still, forward: -dz / d, strafe: dx / d, boost: true })
    assert.ok(Math.hypot(f.visit.point.x - x, f.visit.point.z - z) < 0.01)
  }
  land(nursery, 6)
  walk(0, -1)
  assert.equal(summitAction(f, found), undefined)
  land(abode, 23)
  walk(0, 4)
  assert.ok(f.visit.cameraLimit(Math.PI / 2, 8).radius < 2.5)
  assert.equal(f.toggleSword(), false)
  walk(0, -4)
  walk(-3.6, -7.8)
  assert.equal(summitAction(f, found), undefined)
  walk(-3.6, -10.6)
  assert.equal(summitAction(f, found), 'dew')
  found.add('dew')
  assert.equal(summitAction(f, found), undefined)
  walk(-3.6, -5)
  walk(0, -2)
  walk(0, 20)
  assert.ok(f.toggleSword())
  land(kiln, 9)
  walk(0, -2)
  assert.equal(summitAction(f, found), 'ashes')
  assert.equal(f.toggleSword(), false)
  land(nursery, 6)
  walk(0, -1)
  assert.equal(summitAction(f, found), 'orchid')
  const restored = new Tales(residentPaths(), { found: ['dew', 'orchid'] })
  assert.equal(summitAction(f, restored.found), undefined)
})

function arrive(flight, site) {
  flight.reset()
  const { point } = waypoints.find((w) => w.site === site)
  flight.position.copy(point).setY(site.y + 35)
  assert.ok(flight.toggleSword())
  flight.update(5, still)
  assert.equal(flight.visit.phase, 'walking')
}

test('the letter is optional and an incorrect answer leaves the herb test open', () => {
  const tales = new Tales(residentPaths())
  const flight = new Flight()
  flight.startOnCliff()
  assert.equal(tales.nearby(flight), true)
  flight.launch.requested = true
  assert.equal(tales.nearby(flight), false)
  flight.startOnCliff()
  flight.enterMeadow()
  assert.ok(tales.nearby(flight))
  tales.complete(tales.chapter.next)
  assert.equal(tales.destination, assembly)
  assert.ok(!tales.nearby(flight))
  arrive(flight, assembly)
  assert.ok(tales.nearby(flight))
  tales.complete(tales.chapter.next)
  arrive(flight, herbs)
  assert.ok(tales.nearby(flight))
  assert.equal(tales.answer(0).next, null)
  assert.equal(tales.answer(2).next, null)
  const resumed = new Tales(residentPaths(), JSON.parse(JSON.stringify(tales.snapshot())))
  assert.equal(resumed.stage, 'exam')
  assert.equal(resumed.actor.site, herbs)
  resumed.complete(resumed.answer(1).next)
  assert.equal(resumed.destination, mainHall)
})

test('Ma remains on the same terrace and the nearby apprentice never blocks him', () => {
  const f = new Flight()
  const residents = residentPaths()
  const tales = new Tales(residents, {stage:'garden'})
  assert.equal(residents.filter(r=>r.topic==='beds').length,1)
  const p = new Vector3()
  for(const t of [0, 35, 167, 358]) {
    assert.ok(tales.keeper.sample(t,p).equals(tales.keeperPoint))
  }
  assert.ok(!tales.nearKeeper(f))
  arrive(f, herbs)
  assert.ok(tales.nearby(f))
  assert.ok(!tales.nearKeeper(f))
  f.position.copy(tales.keeperPoint)
  assert.ok(tales.nearKeeper(f))
  assert.match(tales.gardenTalk(weatherAt(0,'night'),205).pages[0],/银光/)
  assert.match(tales.gardenTalk(weatherAt(0,'rain'),80).pages[0],/雨/)
  assert.match(tales.gardenTalk(weatherAt(0,'day'),32).pages[0],/秦禾/)
  f.position.copy(tales.anchor)
  assert.ok(!tales.nearKeeper(f))
})

test('each ending relocates the same apprentice after departure and permits a return conversation', () => {
  for (const [choice, site] of [[0, herbs], [1, assembly]]) {
    const tales = new Tales(residentPaths(), { stage: 'choice' })
    const flight = new Flight()
    arrive(flight, mainHall)
    const actor = tales.actor
    assert.ok(tales.nearby(flight))
    tales.complete(tales.answer(choice).next)
    assert.ok(tales.finished)
    tales.update(flight)
    assert.equal(actor.site, mainHall)
    assert.ok(!tales.nearby(flight))
    assert.equal(tales.destination, site)
    flight.startOnCliff()
    tales.update(flight)
    assert.equal(tales.actor, actor)
    assert.equal(actor.site, site)
    arrive(flight, site)
    if (site === assembly) flight.update(4, { ...still, forward: 1 })
    assert.ok(tales.nearby(flight))
    const local = new Vector3().subVectors(tales.anchor, site).applyAxisAngle(new Vector3(0, 1, 0), -site.angle)
    assert.ok(Math.abs(surface(site, local.x, local.z) - local.y) < 1e-6)
    tales.complete()
    tales.companion = false
    tales.found.add('moon')
    const resumed = new Tales(residentPaths(), tales.snapshot())
    assert.ok(resumed.revisited && resumed.nearby(flight))
    assert.equal(resumed.actor.site, site)
    assert.deepEqual([...resumed.found], ['moon'])
    assert.equal(resumed.companion, false)
  }
})

test('Chen only offers her robe on foot among the flowers and never after accepting it', () => {
  const original = { stage: 'exam', found: ['tree'], companion: false, revisited: false }
  const tales = new Tales(residentPaths(), original)
  assert.equal(tales.robe, false)
  const flight = new Flight()
  flight.position.copy(tales.chen.point).setY(glade.y + 20)
  assert.equal(tales.nearChen(flight), false)
  assert.ok(flight.toggleSword())
  assert.equal(tales.nearChen(flight), false)
  flight.update(4, still)
  assert.ok(tales.nearChen(flight))
  assert.equal(tales.nearby(flight), false)
  const resumed = new Tales(residentPaths(), tales.snapshot())
  assert.ok(resumed.nearChen(flight))
  resumed.robe = true
  assert.equal(resumed.nearChen(flight), false)
  assert.deepEqual(resumed.snapshot(), { ...original, robe: true })
  const restored = new Tales(residentPaths(), JSON.parse(JSON.stringify(resumed.snapshot())))
  assert.equal(restored.nearChen(flight), false)
  assert.equal(restored.actor.site, herbs)
  flight.position.x += 10
  assert.equal(tales.nearChen(flight), false)
})

test('incomplete or invalid records never unlock unknown chapters or rumors', () => {
  for (const data of [null, {}, { stage: 'toString', found: 'spring', robe: 'true' }, { stage: ['garden'], found: ['sun'] }]) {
    const tales = new Tales(residentPaths(), data)
    assert.equal(tales.stage, 'letter')
    assert.equal(tales.found.size, 0)
    assert.equal(tales.robe, false)
  }
})

test('five encounters depend on actual location, altitude, vessel, time and stance', () => {
  const flight = new Flight()
  const day = weatherAt(0, 'day'), night = weatherAt(0, 'night')
  flight.position.set(115, 70, 8)
  assert.equal(findSecret(flight, day), undefined)
  flight.position.y = 19
  assert.equal(findSecret(flight, day), 'bridge')
  flight.position.set(falls.x + 75, 55, falls.z)
  assert.equal(findSecret(flight, day), undefined)
  flight.position.y = 6
  assert.equal(findSecret(flight, day), 'spring')
  arrive(flight, herbs)
  assert.equal(findSecret(flight, night), undefined)
  flight.update(2, { ...still, forward: 1 })
  assert.equal(findSecret(flight, day), undefined)
  assert.equal(findSecret(flight, night), 'moon')
  assert.ok(flight.toggleSword())
  assert.equal(findSecret(flight, night), undefined)
  flight.reset()
  flight.position.set(ancientTree.x + 48, glade.y + 20, ancientTree.z)
  assert.ok(flight.toggleSword())
  flight.update(4, still)
  assert.equal(findSecret(flight, day), undefined)
  flight.update(7, { ...still, forward: 1, boost: true })
  assert.equal(findSecret(flight, day), 'tree')
  flight.startOnCliff()
  flight.time = 0
  assert.ok(flight.ferry())
  flight.update(4, still)
  assert.ok(flight.visit.onDeck)
  flight.visit.point.set(17, 0, 1.3)
  assert.equal(findSecret(flight, day), undefined)
  flight.update(10, still)
  assert.equal(findSecret(flight, day), 'bow')
})
