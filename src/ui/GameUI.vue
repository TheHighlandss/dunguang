<script setup lang="ts">
import { computed } from 'vue'
import Ability from './Ability.vue'
import FlightStats from './FlightStats.vue'
import Folio from './Folio.vue'
import Performance from './Performance.vue'
import PauseMenu from './PauseMenu.vue'
import SceneSelect from './SceneSelect.vue'
import type { GameCommands } from '../core/channel.ts'
import { useGameUI } from './store.ts'

const { commands } = defineProps<{ commands: GameCommands }>()
const ui = useGameUI()
const hud = ui.hud
const mapLabel = computed(() => (hud.mapExpanded ? '收起舆图 (M)' : '查看黄枫谷全图 (M)'))
const soundLabel = computed(() => (ui.settings.muted ? '开启声音 (N)' : '静音'))
const mouseHint = computed(() =>
  hud.freeLook ? (hud.walking ? '移鼠环顾 · Esc 释放' : '移鼠控向 · Esc 释放') : '单击画面 · 鼠标控向'
)
const canFullscreen = document.fullscreenEnabled
function fullscreen() {
  if (document.fullscreenElement) document.exitFullscreen()
  else document.documentElement.requestFullscreen()
}
</script>

<template>
  <Teleport v-if="ui.selecting" to="#entryPanel">
    <SceneSelect @enter="commands.enterValley" />
  </Teleport>
  <div
    id="hud"
    :hidden="hud.hidden || !!ui.folio"
    :class="{ launch: hud.launch, walking: hud.walking, showRobe: hud.showRobe, aboard: hud.aboard }"
  >
    <header>
      <h1 class="wordmark" aria-label="云游 · 凡人世界">云游</h1>
      <span class="seal">筑基</span>
      <span class="location" id="location">{{ hud.location }}</span>
    </header>
    <nav>
      <button
        id="scout"
        title="随朝向探查附近地标 (V)"
        :aria-pressed="hud.scouting"
        :hidden="!hud.airborne"
        @click="commands.toggleScout()"
      >
        <kbd>V</kbd>探路
      </button>
      <button id="sound" :title="soundLabel" :aria-label="soundLabel" @click="commands.toggleSound()">
        <svg viewBox="0 0 24 24">
          <path d="M3 9h4l6-5v16l-6-5H3z" />
          <path
            id="soundIcon"
            :d="ui.settings.muted ? 'm17 10 5 5m0-5-5 5' : 'M16 8q4 4 0 8m3-11q6 7 0 14'"
          />
        </svg>
      </button>
      <button id="pause" @click="commands.pause(true)" title="暂停 (P)" aria-label="暂停">
        <svg viewBox="0 0 24 24"><path stroke-width="3" d="M8 5v14M16 5v14" /></svg>
      </button>
      <button id="full" :hidden="!canFullscreen" @click="fullscreen" title="全屏" aria-label="全屏">
        <svg viewBox="0 0 24 24"><path d="M4 9V4h5m6 0h5v5m0 6v5h-5M9 20H4v-5" /></svg>
      </button>
    </nav>
    <button
      id="map"
      :title="mapLabel"
      :aria-label="mapLabel"
      :aria-expanded="hud.mapExpanded"
      @click="commands.toggleMap()"
    >
      <canvas></canvas>
      <span>舆图 · M</span>
    </button>
    <div id="cruise" :hidden="!hud.cruising">巡航中　W / S 停下</div>
    <div id="scoutInfo" :hidden="!hud.showScout">
      <svg id="compass" :class="{ overhead: hud.overhead }" aria-hidden="true" viewBox="0 0 48 48">
        <circle cx="24" cy="24" r="21" stroke-opacity=".65" stroke-width=".8" />
        <circle cx="24" cy="24" r="18" stroke-width="2.3" stroke-dasharray="1 6.069" />
        <path d="M21 1L24 5 27 1" fill="#ffe2a3" stroke-width=".7" />
        <path id="descent" d="M24 13V29M17 23L24 30 31 23M18 35H30" stroke-width="2" />
        <g id="needle">
          <path d="M24 7L29 27 24 23 19 27Z" fill="#fff3cb" stroke-width=".7" />
          <path d="M21 29L24 36 27 29 24 26Z" fill="#cf9363" stroke-width=".6" />
        </g>
      </svg>
      <div>
        <span id="scoutName">{{ hud.scoutName }}</span>
        <span id="scoutRange">{{ hud.scoutRange }}</span>
        <small id="scoutHint">{{ hud.scoutHint }}</small>
      </div>
    </div>
    <div id="guide" aria-hidden="true" hidden><i></i></div>
    <div id="bulletin" :class="{ show: hud.showBulletin }" role="status">
      <b id="sender">{{ ui.history[0]?.source }}</b>
      <span id="dispatch">{{ ui.history[0]?.text }}</span>
    </div>
    <div id="prompt">{{ hud.prompt }}</div>
    <div id="dialogue" hidden></div>
    <button
      id="taleAction"
      :hidden="!hud.showTale"
      :class="{ ready: hud.nearTale }"
      @click="commands.interact()"
    >
      <kbd>J</kbd>
      <span id="taleLabel">{{ hud.taleLabel }}</span>
    </button>
    <div v-if="hud.arriving" id="arrival">
      <span class="keys"><kbd>W A S D</kbd> 走动　{{ hud.freeLook ? '移鼠环顾' : '点击画面环顾' }}　<kbd>B</kbd> 切换视角</span>
      <span class="swipe">左侧滑动行走　右侧滑动环顾</span>
      <small>沿石径走出崖口，可跃崖御剑</small>
    </div>
    <FlightStats />
    <Performance />
    <button id="board" :hidden="!hud.showBoard" @click="commands.ferry()">
      <kbd>G</kbd>
      <span id="passage">{{ hud.passage }}</span>
    </button>
    <button id="mount" :hidden="!hud.showMount" @click="commands.toggleSword()">
      <kbd>F</kbd>
      <span id="command">{{ hud.command }}</span>
    </button>
    <div id="help" :class="{ dim: hud.dimHelp }">
      <span><kbd>W</kbd><kbd>S</kbd> 前后</span>
      <span class="air"><kbd>A</kbd><kbd>D</kbd> <span id="lateral">{{ hud.freeLook ? '横移' : '转向' }}</span></span>
      <span class="foot"><kbd>A</kbd><kbd>D</kbd> 横移</span>
      <span id="mouseHint">{{ mouseHint }}</span>
      <span class="air level"><kbd>C</kbd> 平飞</span>
      <span class="foot"><kbd>←</kbd><kbd>→</kbd> 转向</span>
      <span class="extra"><kbd>Shift</kbd> 加速</span>
      <span class="air">双击 W 巡航</span>
      <span><kbd>P</kbd> 设置</span>
    </div>
    <div id="touch">{{ hud.walking ? '左侧滑动行走　右侧滑动环顾' : '上下拖动进退　左右拖动转向' }}</div>
    <Ability :commands="commands" />
    <div id="stick" hidden><i></i></div>
    <div id="markers"></div>
  </div>
  <PauseMenu :commands="commands" />
  <Folio :commands="commands" />
</template>
