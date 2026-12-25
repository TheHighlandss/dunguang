import type { FrameSample } from './performance.ts'

// No scene objects or DOM nodes cross this boundary. Commands run synchronously
// in the originating click/key event so browsers can grant pointer lock or audio.
export type Weather = 'auto' | 'dawn' | 'day' | 'sunset' | 'night' | 'rain'
export type TouchButton = 'boost' | 'up' | 'down'
export const defaultFirstPerson = false

export interface GameCommands {
  enterValley(): void
  pause(value: boolean): void
  reset(): void
  switchView(): void
  setLook(sensitivity: number, invertY: boolean): void
  setWeather(value: Weather): void
  toggleSound(): void
  toggleMap(): void
  toggleScout(): void
  toggleSword(): void
  changeMount(): void
  ferry(): void
  dash(): void
  hold(button: TouchButton, down: boolean): void
  dragBoost(dx: number, dy: number): void
  interact(): void
  readBook(): void
  reply(index: number): void
  closeFolio(): void
}

export interface FolioPage {
  kind: 'book' | 'talk' | 'flowers' | 'garden'
  title: string
  passage: string
  entries: { title: string, text: string, known: boolean }[]
  choices: string[]
  help: string
}

export type GameEvent =
  | { type: 'sceneSelect', open: boolean }
  | { type: 'performance', sample: FrameSample | null }
  | { type: 'notice', source: string, text: string }
  | { type: 'settings', weather: Weather, firstPerson: boolean, muted: boolean, sensitivity: number, invertY: boolean }
  | { type: 'pause', paused: boolean, day: number, court?: string }
  | { type: 'folio', page: FolioPage | null }
  | { type: 'progress', change: 'robe' | 'chapter' | 'companion' | 'secret', saved: boolean }

// One channel per running game. A listener can be removed without affecting the
// scene, the HUD or other listeners. Frame-by-frame data never uses this path.
export function createGameChannel(commands: GameCommands) {
  const listeners = new Set<(event: GameEvent) => void>()
  return {
    commands,
    subscribe(listener: (event: GameEvent) => void) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    emit(event: GameEvent) {
      for (const listener of listeners) listener(event)
    },
  }
}

export type GameChannel = ReturnType<typeof createGameChannel>

// Reuse this flat display buffer across frames. Positions, animation curves and
// the continuous meter arcs stay on the renderer's clock.
export function createHud() {
  return {
    hidden: false, launch: true, onLeaf: false, walking: false, aboard: false, showRobe: false,
    location: '黄枫谷', airborne: false, cruising: false, arriving: false,
    mapExpanded: false, scouting: false, showScout: false, overhead: false,
    scoutName: '', scoutRange: '', scoutHint: '',
    showBulletin: false, prompt: '', taleLabel: '', showTale: false, nearTale: false,
    showBoard: false, passage: '', showMount: false, command: '',
    freeLook: false, dimHelp: false, speed: 0, height: '',
    dashing: false, cooling: false, timer: '',
  }
}
export type Hud = ReturnType<typeof createHud>
