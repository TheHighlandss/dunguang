import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createPinia } from 'pinia'
import { effect, isReactive, stop } from 'vue'
import { createGameChannel } from '../src/core/channel.ts'
import { hudBuffer, useGameUI } from '../src/ui/store.ts'
import { makeFolio } from '../src/story/folio.ts'
import { residentPaths } from '../src/npc/disciples.ts'
import { Tales, chenGift } from '../src/story/tales.ts'
import { weatherAt } from '../src/world/environment/almanac.ts'

test('scene selection is separate from the pause menu, HUD and saved progression', () => {
  const ui = useGameUI(createPinia())
  const channel = createGameChannel({
    enterValley: () => channel.emit({ type: 'sceneSelect', open: false }),
  })
  channel.subscribe(ui.receive)
  assert.equal(ui.selecting, false)
  assert.equal(ui.settings.firstPerson, false)
  assert.equal(ui.settings.sensitivity, 100)
  assert.equal(ui.settings.invertY, false)
  channel.emit({ type: 'sceneSelect', open: true })
  assert.equal(ui.selecting, true)
  assert.equal(ui.pause.paused, false)
  assert.equal(ui.hud.launch, true)
  channel.commands.enterValley()
  assert.equal(ui.selecting, false)
  assert.equal(ui.pause.day, 1)
  assert.deepEqual(ui.history, [])
  assert.equal(ui.folio, null)
})

test('steady frames produce no reactive work and gauges do not invalidate menus', () => {
  const ui = useGameUI(createPinia())
  const { frame, flush } = hudBuffer(ui.hud)
  assert.equal(isReactive(frame), false)
  assert.ok(Object.values(frame).every(value => ['boolean', 'number', 'string'].includes(typeof value)))
  const speeds = [], settings = []
  const speed = effect(() => speeds.push(ui.hud.speed))
  const menu = effect(() => settings.push(ui.settings.weather))
  frame.speed = 47
  assert.equal(ui.hud.speed, 0)
  for (let i = 0; i < 180; i++) {
    frame.timer = String(i)
    flush()
  }
  ui.receive({ type: 'settings', weather: 'night', firstPerson: true, muted: false, sensitivity: 125, invertY: true })
  assert.equal(ui.settings.sensitivity, 125)
  assert.equal(ui.settings.invertY, true)
  assert.equal(ui.settings.firstPerson, true)
  assert.deepEqual(speeds, [0, 47])
  assert.deepEqual(settings, ['auto', 'night'])
  stop(speed)
  stop(menu)
})

test('commands remain synchronous, notices are bounded, and detached views stop receiving events', () => {
  let airborne = false
  const channel = createGameChannel({ takeOff: () => { airborne = true } })
  const ui = useGameUI(createPinia())
  const off = channel.subscribe(ui.receive)
  channel.commands.takeOff()
  assert.equal(airborne, true)
  for (const text of ['甲', '乙', '丙', '丁']) channel.emit({ type: 'notice', source: '传书', text })
  assert.deepEqual(ui.history.map(item => item.text), ['丁', '丙', '乙'])
  channel.emit({ type: 'pause', paused: true, day: 3, court: '迎仙渡' })
  off()
  channel.emit({ type: 'pause', paused: false, day: 4 })
  assert.equal(ui.pause.court, '迎仙渡')
  assert.equal(useGameUI(createPinia()).history.length, 0)
})

function conversation(stage, coarse = false) {
  const tales = new Tales(residentPaths(), { stage })
  const ui = useGameUI(createPinia())
  const changes = [], closed = []
  const folio = makeFolio(tales, advanced => closed.push(advanced), change => changes.push(change), ui.receive, coarse)
  return { ui, tales, folio, changes, closed }
}

test('exiting early leaves the gift available and confirming the last page grants it exactly once', () => {
  const { ui, tales, folio, changes, closed } = conversation('letter')
  folio.open(false, chenGift)
  assert.equal(ui.folio.kind, 'flowers')
  folio.reply(0)
  folio.key('Escape')
  assert.equal(ui.folio, null)
  assert.equal(tales.robe, false)
  folio.open(false, chenGift)
  for (const text of chenGift.pages) {
    assert.equal(ui.folio.passage, text)
    folio.key('KeyJ')
  }
  folio.reply(0)
  assert.deepEqual(closed, [false, true])
  assert.deepEqual(changes, ['robe'])
  assert.equal(tales.stage, 'letter')
  assert.equal(tales.robe, true)
  ui.receive({ type: 'progress', change: 'robe', saved: false })
  folio.open(true)
  assert.equal(ui.saveFailed, true)
  assert.equal(ui.folio.entries[0].title, '花间赠衣')
  assert.equal(tales.robe, true)
})

test('a courtesy visit to Ma never moves the quest forward or writes a save', () => {
  for(const stage of ['letter','record','choice','garden','lecture']) {
    const { ui, tales, folio, changes, closed } = conversation(stage,true)
    const before=tales.snapshot()
    folio.open(false,tales.gardenTalk(weatherAt(0,'day'),65))
    assert.equal(ui.folio.title,'马师兄')
    assert.deepEqual(ui.folio.choices,['告辞'])
    folio.reply(0)
    assert.deepEqual(tales.snapshot(),before)
    assert.deepEqual(changes,[])
    assert.deepEqual(closed,[false])
  }
  const {tales}=conversation('exam')
  assert.equal(tales.gardenTalk(weatherAt(0,'rain'),1),tales.chapter)
  assert.equal(tales.actor,tales.keeper)
})

test('numeric keys and pointer replies use the same herb test and only commit after confirmation', () => {
  const { ui, tales, folio, changes } = conversation('exam')
  folio.open(false)
  folio.key('Space')
  assert.equal(ui.folio.choices.length, 3)
  folio.key('Digit1')
  assert.deepEqual(ui.folio.choices, ['再辨一回'])
  folio.key('Enter')
  folio.reply(1)
  assert.equal(tales.stage, 'exam')
  assert.deepEqual(changes, [])
  folio.key('KeyJ')
  assert.equal(tales.stage, 'choice')
  assert.deepEqual(changes, ['chapter'])
  assert.equal(folio.isOpen, false)
})

test('touch replies, closing the book and changing the paper crane preserve the story outcome', () => {
  const { ui, tales, folio, changes } = conversation('choice', true)
  folio.open(false)
  folio.reply(0)
  assert.deepEqual(ui.folio.choices, tales.chapter.answers)
  assert.equal(ui.folio.help, '')
  folio.reply(1)
  folio.reply(0)
  assert.equal(tales.stage, 'lecture')
  folio.open(true)
  folio.reply(0)
  assert.equal(tales.companion, false)
  assert.equal(ui.folio.choices[0], '放出纸鹤')
  folio.reply(1)
  assert.equal(ui.folio, null)
  assert.deepEqual(changes, ['chapter', 'companion'])
})
