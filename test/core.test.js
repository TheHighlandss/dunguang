import test from 'node:test'
import assert from 'node:assert/strict'
import { gameViewport, MovementInput } from '../src/core/input.ts'
import { FrameClock } from '../src/core/clock.ts'
import { hasFoundGlade, loadTales, markGladeFound, saveTales } from '../src/core/progress.ts'

test('side keys turn or strafe and trim keys only adjust a stationary sword', () => {
  const input = new MovementInput()
  input.keys.add('KeyE')
  assert.equal(input.read(false, false).up, 1)
  assert.equal(input.read(false, true).up, 0)
  input.keys.add('KeyD')
  assert.equal(input.read(false, false).turn, 1)
  assert.deepEqual(input.read(true, false), { forward: 0, turn: 0, strafe: 1, up: 0, boost: false })
  input.keys.add('KeyW')
  input.keys.add('ShiftRight')
  input.touch.y = 0.73
  input.touch.x = 0.13
  assert.deepEqual(input.read(true, false), { forward: 1, turn: 0, strafe: 1, up: 0, boost: true })
})

test('rotation lock keeps joystick, look and boost drags aligned with the landscape camera', () => {
  const portrait = gameViewport(390, 844, true)
  const landscape = gameViewport(844, 390, false)
  assert.equal(portrait.width, landscape.width)
  assert.equal(portrait.height, landscape.height)
  assert.deepEqual(portrait.point(390, 0), { x: 0, y: 0 })
  assert.deepEqual(portrait.point(0, 844), { x: 844, y: 390 })
  assert.deepEqual(portrait.delta(15, 30), landscape.delta(30, -15))
  assert.deepEqual(portrait.point(115, 740), landscape.point(740, 275))

  const input = new MovementInput()
  const stick = portrait.point(80, 105)
  input.startStick(1, stick.x, stick.y, 40)
  const finger = portrait.point(112, 129)
  input.moveStick(finger.x, finger.y)
  assert.deepEqual(input.read(false, false), { forward: 0.8, turn: 0, strafe: 0.6, up: 0, boost: false })

  const desktop = gameViewport(600, 850, false)
  assert.equal(desktop.width, 600)
  assert.deepEqual(desktop.point(180, 635), { x: 180, y: 635 })
})

test('the stick moves relative to the view without turning, on foot or in flight', () => {
  const input = new MovementInput()
  input.startStick(4, 100, 170, 40)
  input.moveStick(108, 154)
  for (const mouseSteering of [false, true]) {
    assert.deepEqual(input.read(mouseSteering, false), { forward: 0.4, turn: 0, strafe: 0.2, up: 0, boost: false })
  }
  input.moveStick(40, 90)
  Object.assign(input.touch, { up: true, boost: true })
  assert.deepEqual(input.read(false, false), { forward: 0.8, turn: 0, strafe: -0.6, up: 1, boost: true })
  input.endStick()
  assert.equal(input.touch.id, null)
  assert.deepEqual(input.read(false, false), { forward: 0, turn: 0, strafe: 0, up: 1, boost: true })
})

test('releasing input clears touch, keyboard and double-tap cruise together', () => {
  const input = new MovementInput()
  input.cruise.press('KeyW', 0)
  input.cruise.press('KeyW', 300)
  assert.equal(input.read(true, false).forward, 1)
  input.keys.add('KeyA')
  Object.assign(input.touch, { id: 2, down: true, boost: true, x: -0.5 })
  assert.equal(input.read(true, false).up, -1)
  input.clear()
  assert.equal(input.touch.id, null)
  assert.deepEqual(input.read(true, false), { forward: 0, turn: 0, strafe: 0, up: 0, boost: false })
  assert.equal(input.cruise.press('KeyW', 390), false)
})

test('the clock caps simulation steps and ignores pauses and startup in the resolution budget', () => {
  const clock = new FrameClock()
  clock.start(100)
  assert.equal(clock.tick(96, 0, false), 0)
  assert.equal(clock.tick(1010, 2, false), 0.06)
  for (let i = 1; i <= 100; i++) assert.equal(clock.tick(1010 + i * 50, 2, true), 0)
  for (let i = 1; i <= 100; i++) assert.equal(clock.tick(6010 + i * 50, 0, false), 0.05)
  assert.equal(clock.quality, 1)
  assert.equal(clock.pixelRatio(800, 600, 3), 1.65)
  assert.equal(clock.pixelRatio(3840, 2160, 2), Math.sqrt(2400000 / (3840 * 2160)))
})

test('sustained slow frames reduce resolution and recovery requires seven fast windows', () => {
  const clock = new FrameClock()
  clock.start(0)
  let now = 0
  const frames = (count, ms) => {
    for (let i = 0; i < count; i++) clock.tick(now += ms, 3, false)
  }
  frames(30, 50)
  assert.equal(clock.quality, 0.88)
  frames(6 * 94, 16)
  assert.equal(clock.quality, 0.88)
  frames(94, 16)
  assert.equal(clock.quality, 0.94)
  frames(180, 50)
  assert.equal(clock.quality, 0.62)
})

test('existing story and glade keys survive independent writes, malformed JSON and denied storage', (t) => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous)
    else delete globalThis.localStorage
  })
  const data = new Map([['dunguang:tales', '{"robe":true}']])
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
  } })
  assert.equal(loadTales().robe, true)
  assert.equal(hasFoundGlade(), false)
  assert.equal(markGladeFound(), true)
  const snapshot = { stage: 'garden', found: ['moon'], companion: true, robe: true, revisited: false }
  assert.ok(saveTales(snapshot))
  assert.equal(data.get('dunguang:glade'), '1')
  assert.deepEqual(loadTales(), snapshot)
  data.set('dunguang:tales', '{')
  assert.equal(loadTales(), undefined)
  assert.equal(hasFoundGlade(), true)
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw Error('denied') } })
  assert.equal(loadTales(), undefined)
  assert.equal(saveTales(snapshot), false)
  assert.equal(hasFoundGlade(), false)
  assert.equal(markGladeFound(), false)
})
