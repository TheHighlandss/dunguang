import { defineStore } from 'pinia'
import { ref, shallowReactive, shallowRef, toRaw } from 'vue'
import type { FrameSample } from '../core/performance.ts'
import { createHud, defaultFirstPerson, type FolioPage, type GameEvent, type Hud, type Weather } from '../core/channel.ts'

export const useGameUI = defineStore('game-ui', () => {
  const hud = shallowReactive(createHud())
  const selecting = ref(false)
  const settings = shallowRef({ firstPerson: defaultFirstPerson, muted: true, weather: 'auto' as Weather, sensitivity: 100, invertY: false })
  const pause = shallowRef<{ paused: boolean, day: number, court?: string }>({ paused: false, day: 1 })
  const history = shallowRef<{ source: string, text: string }[]>([])
  const folio = shallowRef<FolioPage | null>(null)
  const sample = shallowRef<FrameSample | null>(null)
  const saveFailed = ref(false)

  function receive(event: GameEvent) {
    switch (event.type) {
      case 'sceneSelect':
        selecting.value = event.open
        break
      case 'performance':
        sample.value = event.sample
        break
      case 'notice':
        history.value = [{ source: event.source, text: event.text }, ...history.value.slice(0, 2)]
        break
      case 'settings':
        settings.value = event
        break
      case 'pause':
        pause.value = event
        break
      case 'folio':
        folio.value = event.page
        break
      case 'progress':
        saveFailed.value = !event.saved
        break
    }
  }

  return { hud, selecting, settings, pause, history, folio, sample, saveFailed, receive }
})

// Keep the frame loop out of Pinia's action instrumentation. Only assign changed
// primitives so a stationary player schedules no redundant component renders.
export function hudBuffer(target: Hud) {
  const frame = createHud()
  const current = toRaw(target)
  const keys = Object.keys(frame) as (keyof Hud)[]
  function copy<K extends keyof Hud>(key: K) {
    if (frame[key] !== current[key]) target[key] = frame[key]
  }
  function flush() {
    for (const key of keys) copy(key)
  }
  return { frame, flush }
}
