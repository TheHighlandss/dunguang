import { createApp } from 'vue'
import { createPinia } from 'pinia'
import type { GameChannel } from '../core/channel.ts'
import { hudBuffer, useGameUI } from './store.ts'
import { createOverlay } from './overlay.ts'
import GameUI from './GameUI.vue'

export function mountInterface(channel: GameChannel) {
  const pinia = createPinia()
  const store = useGameUI(pinia)
  const app = createApp(GameUI, { commands: channel.commands }).use(pinia)
  app.onUnmount(channel.subscribe(store.receive))
  app.mount('#ui')
  return { ...hudBuffer(store.hud), overlay: createOverlay(), unmount: () => app.unmount() }
}
