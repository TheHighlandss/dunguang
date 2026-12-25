<script setup lang="ts">
import { computed, onUnmounted, ref, useTemplateRef } from 'vue'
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
const touch = matchMedia('(pointer: coarse)').matches
const appleMobile = 'standalone' in navigator || /iPhone|iPad|iPod/.test(navigator.userAgent)
const installed = matchMedia('(display-mode: standalone)').matches ||
  ('standalone' in navigator && navigator.standalone === true)
const canFullscreen = document.fullscreenEnabled && !!document.documentElement.requestFullscreen
const full = ref(!!document.fullscreenElement)
const guide = useTemplateRef<HTMLDialogElement>('guide')
const fullLabel = computed(() => full.value ? '退出全屏' : canFullscreen ? '全屏' : '全屏指南')
function fullChanged() {
  full.value = !!document.fullscreenElement
}
document.addEventListener('fullscreenchange', fullChanged)
onUnmounted(() => document.removeEventListener('fullscreenchange', fullChanged))
// Browsers omit click for a second finger while the first is steering.
function secondaryTap(event: PointerEvent) {
  if (event.isPrimary || event.pointerType !== 'touch' || !(event.target instanceof Element)) return
  const button = event.target.closest('button')
  if (button?.contains(document.elementFromPoint(event.clientX, event.clientY))) button.click()
}

let resumeAfterGuide = false
function showGuide() {
  resumeAfterGuide = !ui.selecting && !ui.pause.paused
  if (resumeAfterGuide) commands.pause(true)
  guide.value?.showModal()
}
function closeGuide() {
  if (resumeAfterGuide && !document.hidden) commands.pause(false)
  resumeAfterGuide = false
}
async function fullscreen(automatic = false) {
  if (automatic && !touch) return
  if (!automatic && !canFullscreen) return showGuide()
  try {
    if (!automatic && document.fullscreenElement) return await document.exitFullscreen()
    if (canFullscreen && !installed && !document.fullscreenElement) {
      await document.documentElement.requestFullscreen({ navigationUI: 'hide' })
    }
  } catch {
    if (!automatic) return showGuide()
  }
  if (touch) {
    const orientation = screen.orientation as ScreenOrientation & { lock?(mode: 'landscape'): Promise<void> }
    try { await orientation?.lock?.('landscape') } catch { /* mobile.css handles portrait viewports. */ }
  }
}
</script>

<template>
  <Teleport v-if="ui.selecting" to="#entryPanel">
    <SceneSelect @start="fullscreen(true)" @enter="commands.enterValley" />
  </Teleport>
  <Teleport v-if="ui.selecting && touch && !installed && !canFullscreen" to="#opening">
    <button id="fullHelp" @click="showGuide">全屏指南</button>
  </Teleport>
  <Teleport to="body">
    <dialog ref="guide" id="fullGuide" aria-labelledby="guideTitle" @keydown.stop @close="closeGuide">
      <h2 id="guideTitle">全屏游玩</h2>
      <template v-if="appleMobile && !installed">
        <p>从主屏幕打开游戏，就能隐藏 Safari 的地址栏和标签页。</p>
        <ol>
          <li>用 Safari 打开游戏，点「共享」。</li>
          <li>选「添加到主屏幕」，如有「作为网页 App 打开」选项，请开启。</li>
          <li>点「添加」，回到主屏幕点「云游」。</li>
        </ol>
        <small>主屏幕版可能使用独立存档。</small>
      </template>
      <p v-else>当前浏览器未允许全屏。可在浏览器菜单中选择「安装应用」或「添加到主屏幕」，再从桌面启动。</p>
      <form method="dialog"><button>知道了</button></form>
    </dialog>
  </Teleport>
  <div
    id="hud"
    @pointerup="secondaryTap"
    :hidden="hud.hidden || !!ui.folio"
    :class="{ launch: hud.launch, walking: hud.walking, leaf: hud.onLeaf, showRobe: hud.showRobe, aboard: hud.aboard }"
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
      <button
        id="cameraView"
        :aria-label="ui.settings.firstPerson ? '切换第三人称' : '切换第一人称'"
        :aria-pressed="ui.settings.firstPerson"
        @click="commands.switchView()"
      >
        <svg viewBox="0 0 24 24">
          <path d="M2 12Q12 -1 22 12Q12 25 2 12Z" /><circle cx="12" cy="12" r="3.4" />
        </svg>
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
      <button id="full" :hidden="installed || (!canFullscreen && !touch)" @click="fullscreen()" :title="fullLabel" :aria-label="fullLabel">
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
      <span class="swipe">左摇杆移动　右侧滑动转向</span>
      <small>沿石径走出崖口，可{{ hud.onLeaf ? '踏叶御风' : '跃崖御剑' }}</small>
    </div>
    <FlightStats />
    <Performance />
    <button id="board" :hidden="!hud.showBoard" @click="commands.ferry()">
      <kbd>G</kbd>
      <span id="passage">{{ hud.passage }}</span>
    </button>
    <button id="mount" :hidden="!hud.showMount" :aria-label="hud.command" @click="commands.toggleSword()">
      <kbd>F</kbd>
      <svg v-if="hud.walking && hud.onLeaf" viewBox="0 0 48 48" aria-hidden="true">
        <path d="M8 39Q4 16 23 11L42 3Q41 20 32 31Q21 42 8 39Z" fill="#86d475" stroke="#e7ffc4" />
        <path d="M5 44L35 12M15 33L16 21M15 33L28 30M23 24L24 16M23 24L33 21" stroke="#fcffd7" />
      </svg>
      <svg v-else-if="hud.walking" viewBox="0 0 48 48" aria-hidden="true">
        <path d="M24 2 21 10 22 30 24 32 26 30 27 10Z" fill="#faffec" />
        <path d="M24 10V29" stroke="#287878" stroke-width="1" />
        <path d="M15 29Q24 35 33 29M24 32V43M21 41H27" stroke="#ffe1a0" stroke-width="2" />
        <path d="M18 13Q11 20 10 31M30 13Q37 20 38 31M11 20 6 29M37 20 42 29" stroke="#a5fff0" />
      </svg>
      <span id="command">{{ hud.command }}</span>
    </button>
    <div id="help" :class="{ dim: hud.dimHelp }">
      <span><kbd>W</kbd><kbd>S</kbd> 前后</span>
      <span class="air"><kbd>A</kbd><kbd>D</kbd> <span id="lateral">{{ hud.freeLook ? '横移' : '转向' }}</span></span>
      <span class="foot"><kbd>A</kbd><kbd>D</kbd> 横移</span>
      <span class="foot extra"><kbd>L</kbd> {{ hud.onLeaf ? '换回飞剑' : '换用青叶' }}</span>
      <span id="mouseHint">{{ mouseHint }}</span>
      <span class="air level"><kbd>C</kbd> 平飞</span>
      <span class="foot"><kbd>←</kbd><kbd>→</kbd> 转向</span>
      <span class="extra"><kbd>Shift</kbd> 加速</span>
      <span class="air">双击 W 巡航</span>
      <span><kbd>P</kbd> 设置</span>
    </div>
    <Ability :commands="commands" />
    <div id="stick" aria-hidden="true">
      <svg viewBox="0 0 120 120">
        <circle cx="60" cy="60" r="58" stroke-opacity=".62" />
        <circle cx="60" cy="60" r="51" stroke-dasharray="1 4.007" stroke-opacity=".59" />
        <circle cx="60" cy="60" r="37" stroke-opacity=".28" />
        <path d="M53 13 60 6 67 13 60 11Z M53 107 60 114 67 107 60 109Z M13 53 6 60 13 67 11 60Z M107 53 114 60 107 67 109 60Z" fill="currentColor" />
      </svg>
      <i></i>
    </div>
    <div id="markers"></div>
  </div>
  <PauseMenu :commands="commands" />
  <Folio :commands="commands" />
</template>
