<script setup lang="ts">
import type { GameCommands, TouchButton } from '../core/channel.ts'
import { useGameUI } from './store.ts'

const { commands } = defineProps<{ commands: GameCommands }>()
const ui = useGameUI()
const hud = ui.hud
let boostX = 0, boostY = 0

function hold(event: PointerEvent, button: TouchButton) {
  const key = event.currentTarget
  if (!(key instanceof HTMLElement) || key.dataset.held) return
  key.setPointerCapture(event.pointerId)
  key.dataset.held = String(event.pointerId)
  if (button === 'boost') {
    boostX = event.clientX
    boostY = event.clientY
  }
  commands.hold(button, true)
}

function dragBoost(event: PointerEvent) {
  const key = event.currentTarget
  if (!(key instanceof HTMLElement) || key.dataset.held !== String(event.pointerId) || event.pointerType === 'mouse') return
  commands.dragBoost(event.clientX - boostX, event.clientY - boostY)
  boostX = event.clientX
  boostY = event.clientY
}

function release(event: PointerEvent, button: TouchButton) {
  const key = event.currentTarget
  if (!(key instanceof HTMLElement) || key.dataset.held !== String(event.pointerId)) return
  delete key.dataset.held
  commands.hold(button, false)
}
</script>

<template>
  <div id="vertical">
    <button id="up" aria-label="上升" @pointerdown="hold($event, 'up')" @lostpointercapture="release($event, 'up')">
      <svg viewBox="0 0 32 16" aria-hidden="true"><path d="M3 13 16 3 29 13 16 8Z" fill="currentColor" /></svg>
      升
    </button>
    <button id="down" aria-label="下降" @pointerdown="hold($event, 'down')" @lostpointercapture="release($event, 'down')">
      降
      <svg viewBox="0 0 32 16" aria-hidden="true"><path d="M3 3 16 13 29 3 16 8Z" fill="currentColor" /></svg>
    </button>
  </div>
  <section id="ability">
    <button
      id="boost"
      @pointerdown="hold($event, 'boost')"
      @pointermove="dragBoost"
      @lostpointercapture="release($event, 'boost')"
    >
      <svg viewBox="0 0 32 18" aria-hidden="true">
        <path d="M1 8 15 2 8 15 9 8Z M13 8 28 2 20 16 22 8Z" fill="currentColor" />
      </svg>
      {{ hud.walking ? '疾行' : '加速' }}
    </button>
    <div>
      <b id="dashName">{{ hud.dashing ? '收势' : hud.cooling ? '冷却' : '冲刺' }}</b>
      <kbd>SPACE</kbd>
    </div>
    <button
      id="dash"
      :class="{ active: hud.dashing, wait: hud.cooling }"
      @click="commands.dash()"
      :title="hud.dashing ? '收势，结束冲刺 (空格)' : '飞行冲刺 5 秒 (空格)'"
      :aria-label="hud.dashing ? '结束冲刺' : '飞行冲刺'"
    >
      <svg viewBox="0 0 80 80">
        <circle cx="40" cy="40" r="38" stroke="#ffe8a4" />
        <circle cx="40" cy="40" r="34" stroke-width=".7" stroke-dasharray="40 4 5 4.41" />
        <circle
          id="progress"
          cx="40"
          cy="40"
          r="34"
          transform="rotate(-90 40 40)"
          pathLength="100"
          stroke-dasharray="100"
        />
        <g transform="rotate(43 40 40)">
          <path d="M40 9 36.5 21 37.5 48 40 50 42.5 48 43.5 21Z" fill="#e9ffff" stroke="#ecfffa" />
          <path d="M40 20V45" stroke="#4a9086" stroke-width="1.15" />
          <path d="M29 45Q40 55 51 45M40 51V62M40 61 37 65 40 68 43 65Z" stroke="#ffdfa1" stroke-width="2" />
          <path d="M32 22Q23 38 26 55M49 27Q56 40 53 60M56 34Q61 43 60 51" stroke="#93fbec" />
        </g>
      </svg>
      <span id="timer">{{ hud.timer }}</span>
    </button>
  </section>
</template>
