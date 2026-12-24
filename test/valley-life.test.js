import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { dayLength, makeBulletins, weatherAt } from '../src/world/environment/almanac.ts'
import { arrivalTime, ferryPeriod, legTime, newcomers, passengers, stopTime } from '../src/ferry/ferry.ts'
import { residentPaths } from '../src/npc/disciples.ts'
import { makeDialogue } from '../src/npc/dialogue.ts'
import { Cruise } from '../src/flight/cruise.ts'

test('a single W, reverse and reset never start cruise, and a stop tap is consumed', () => {
  const cruise = new Cruise()
  assert.equal(cruise.press('KeyW', 10), false)
  assert.equal(cruise.press('KeyW', 440), false)
  assert.equal(cruise.active, false)
  assert.equal(cruise.press('KeyS', 470), false)
  assert.equal(cruise.press('KeyW', 510), false)
  cruise.stop()
  assert.equal(cruise.press('KeyW', 610), false)
  assert.equal(cruise.press('KeyW', 745), true)
  assert.equal(cruise.active, true)
  assert.equal(cruise.press('KeyD', 780), false)
  assert.equal(cruise.active, true)
  assert.equal(cruise.press('KeyS', 800), true)
  assert.equal(cruise.active, false)
  cruise.press('KeyW', 1000)
  cruise.press('KeyW', 1200)
  assert.equal(cruise.press('KeyW', 1450), true)
  assert.equal(cruise.active, false)
})

test('automatic weather blends through dawn, rain, sunset and night without a day seam', () => {
  const dawn = weatherAt(0, 'auto')
  assert.equal(dawn.x, 1)
  assert.equal(weatherAt(95, 'auto').w, 1)
  assert.equal(weatherAt(170, 'auto').y, 1)
  assert.equal(weatherAt(220, 'auto').z, 1)
  assert.ok(dawn.sub(weatherAt(dayLength - 0.01, 'auto')).length() < 0.001)
  for (let t = 0; t < 6 * dayLength; t += 0.5) {
    const sky = weatherAt(t, 'auto')
    assert.ok(sky.toArray().every((v) => v >= 0 && v <= 1))
    assert.ok(sky.sub(weatherAt(t + 0.5, 'auto')).length() < 0.075)
    assert.equal(weatherAt(t, 'night').z, 1)
    assert.deepEqual(weatherAt(t, 'day').toArray(), [0, 0, 0, 0])
  }
})

test('trial notices use one fixed one-to-three-year date, never a short countdown', () => {
  for (const [roll, years] of [[0, 1], [0.5, 2], [0.9999, 3]]) {
    let first = true
    const news = makeBulletins(() => {
      if (!first) return 0
      first = false
      return roll
    })
    assert.equal(news(5), undefined)
    for (let day = 0; day < years * 365; day++) {
      const t = day * dayLength + 6
      const item = news(t)
      if (day % 365 === 0) {
        assert.equal(item[0], '七派传书')
        assert.ok(item[1].includes(['一年后', '两年后', '三年后'][years - 1 - day / 365]))
      } else {
        assert.notEqual(item?.[0], '七派传书')
        assert.ok(!item?.[1].includes('血色禁地'))
      }
      assert.equal(news(t), undefined)
    }
    const opening = years * 365 * dayLength + 6
    for (const [i, phrase] of ['已破', '第二日', '第三日', '第四日', '末日', '已封'].entries()) {
      const t = opening + i * dayLength
      const [source, text] = news(t)
      assert.equal(source, '七派传书')
      assert.ok(text.includes(phrase))
      assert.equal(news(t), undefined)
    }
    assert.notEqual(news(opening + 6 * dayLength)?.[0], '七派传书')
  }
})

test('only selected ferry arrivals are reported after the last passenger, excluding the pilot', () => {
  const news = makeBulletins(() => 0)
  assert.equal(passengers().length, newcomers + 1)
  assert.ok(arrivalTime > legTime && arrivalTime < legTime + stopTime)
  news(6)
  for (const t of [arrivalTime, arrivalTime + 4 * ferryPeriod]) {
    assert.equal(news(t - 0.01), undefined)
    const [source, text] = news(t)
    assert.equal(source, '接引堂')
    assert.ok(text.startsWith(newcomers.toLocaleString('zh-CN-u-nu-hanidec') + '名'))
    assert.equal(text.includes('新弟子'), t === arrivalTime)
    assert.equal(news(t + 0.1), undefined)
    assert.notEqual(news(t + ferryPeriod)?.[0], '接引堂')
  }
  assert.notEqual(news(9 * ferryPeriod)?.[0], '接引堂')
})

test('the welcome bow follows docking and the practice partners alternate', () => {
  const duties = residentPaths().filter((p) => p.role)
  const point = new Vector3()
  function gesture(path, t) {
    const state = {}
    path.sample(t, point, state)
    assert.equal(state.sword, 0)
    assert.ok(state.floor > 0)
    return state.gesture
  }
  const host = duties.find((p) => p.role === 'welcome')
  assert.equal(gesture(host, legTime - 1), 0)
  assert.equal(gesture(host, legTime + 6), 1)
  assert.equal(gesture(host, legTime + stopTime + 2), 0)
  const [a, b] = duties.filter((p) => p.role === 'practice')
  assert.ok(gesture(a, 2.6) > gesture(b, 2.6))
  assert.ok(gesture(a, 5.4) < gesture(b, 5.4))
  const gather = duties.find((p) => p.role === 'gather')
  assert.ok(gesture(gather, 2.4) > gesture(gather, 0))
  assert.equal(gesture(duties.find((p) => p.role === 'sit'), 2.4), 0)
})

test('nearby disciples speak in turns, pause and change the subject after a break', () => {
  const routes = residentPaths()
  const talk = makeDialogue(routes, () => 0)
  const [a, b] = routes.filter((p) => p.topic === 'hall')
  const here = a.sample(0, new Vector3())
  const sky = weatherAt(0, 'day')
  assert.equal(talk(0, null, sky), undefined)
  assert.equal(talk(80, here, sky), undefined)
  const turns = []
  let last
  for (let i = 0; i < 200; i++) {
    const line = talk(80 + i / 10, here, sky)
    if (line && line.text !== last) turns.push({ ...line })
    last = line?.text
  }
  assert.deepEqual(turns.map((turn) => turn.actor), [a, b, a, b])
  assert.equal(talk(100, here, sky), undefined)
  assert.equal(talk(101, new Vector3(), sky), undefined)
  assert.equal(talk(102, here, sky), undefined)
  assert.notEqual(talk(103, here, sky).text, turns[0].text)
})

test('weather, a docked ferry and a return visit change what can be overheard', () => {
  const routes = residentPaths()
  const talk = makeDialogue(routes, () => 0)
  const heard = (topic, time, mode) => {
    const p = routes.find((actor) => actor.topic === topic).sample(0, new Vector3())
    const sky = weatherAt(time, mode)
    talk(time, p, sky)
    const line = talk(time + 1, p, sky)
    assert.equal(line.actor.topic, topic)
    talk(time + 2, null, sky)
    return line.text
  }
  assert.match(heard('hall', legTime, 'day'), /枫帆/)
  assert.match(heard('hall', 51, 'night'), /灯/)
  assert.match(heard('beds', 61, 'rain'), /水/)
  assert.match(heard('basket', 70, 'night'), /灯/)
  for (const topic of ['pier', 'register', 'books', 'hall', 'beds', 'basket']) {
    const openings = new Set()
    for (const t of [81, 91, 101, 111]) openings.add(heard(topic, t, 'day'))
    assert.equal(openings.size, 4)
  }
})
