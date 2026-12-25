<script setup lang="ts">
import { onMounted, onUnmounted, reactive, ref, useTemplateRef } from 'vue'
import city from '../assets/scene-city.webp'
import clouds from '../assets/scene-clouds.webp'
import lotus from '../assets/scene-lotus.webp'

const emit = defineEmits<{ start: [], enter: [] }>()
const previews = [
  { id: 'city', name: '天星城', suffix: '', art: city },
  { id: 'clouds', name: '落云宗', suffix: '', art: clouds },
  { id: 'lotus', name: '韩立结婴', suffix: '(围观)', art: lotus },
] as const
const scenes = [{ id: 'valley', name: '黄枫谷', suffix: '' }, ...previews] as const
type Scene = typeof scenes[number]

const list = useTemplateRef<HTMLElement>('list')
const selected = ref<Scene>(scenes[0])
const covers = reactive<Partial<Record<Scene['id'], 'ready' | 'failed'>>>({})
const leaving = ref(false)

async function choose(scene: Scene) {
  if (leaving.value) return
  selected.value = scene
  if (scene.id !== 'valley') return

  leaving.value = true
  // Fullscreen needs the original tap, before awaiting the cover transition.
  emit('start')
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const screen = document.getElementById('opening')!
    const exit = screen.animate([
      { opacity: 1, transform: 'scale(1)' },
      { opacity: 1, transform: 'scale(1.025)', offset: 0.26 },
      { opacity: 0, transform: 'scale(1.12)' },
    ], { duration: 780, easing: 'cubic-bezier(.4,0,.2,1)' })
    await exit.finished
  }
  emit('enter')
}

function key(event: KeyboardEvent) {
  if (leaving.value || event.ctrlKey || event.metaKey || event.altKey) return
  const buttons = Array.from(list.value!.querySelectorAll('button'))
  const focused = buttons.findIndex(button => button === document.activeElement)
  const index = focused < 0 ? scenes.findIndex(scene => scene.id === selected.value.id) : focused
  const delta = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0
  if (delta) {
    event.preventDefault()
    const next = (index + delta + buttons.length) % buttons.length
    buttons[next].focus({ preventScroll: true })
  } else if (event.key === 'Enter' || (event.key === ' ' && focused >= 0)) {
    event.preventDefault()
    if (!event.repeat) choose(scenes[index])
  } else if (event.key === 'Escape') {
    selected.value = scenes[0]
    buttons[0].focus({ preventScroll: true })
  }
}

onMounted(() => window.addEventListener('keydown', key))
onUnmounted(() => window.removeEventListener('keydown', key))
</script>

<template>
  <Teleport to="#opening">
    <div class="scene-gallery" :class="{ visible: selected.id !== 'valley' }" aria-hidden="true">
      <img
        v-for="scene in previews"
        :key="scene.id"
        :src="scene.art"
        :class="[scene.id, { current: selected.id === scene.id && covers[scene.id] === 'ready' }]"
        fetchpriority="low"
        decoding="async"
        alt=""
        @load="covers[scene.id] = 'ready'"
        @error="covers[scene.id] = 'failed'"
      />
    </div>
  </Teleport>
  <div class="scene-select" :class="{ leaving }">
    <div class="scene-preview" role="status" aria-atomic="true">
      <div v-if="selected.id !== 'valley'" :key="selected.id" class="scene-inscription">
        <div>{{ selected.name }}<small v-if="selected.suffix">{{ selected.suffix }}</small></div>
        <div class="scene-heading"><i />制作中，敬请期待<i /></div>
        <span v-if="covers[selected.id] !== 'ready'">{{ covers[selected.id] === 'failed' ? '封面加载失败' : '封面加载中…' }}</span>
      </div>
    </div>
    <div class="scene-heading" id="sceneHeading"><i />选择场景<i /></div>
    <div ref="list" class="scene-list" role="group" aria-labelledby="sceneHeading">
      <button
        v-for="(scene, index) in scenes"
        :key="scene.id"
        :class="['scene-entry', { selected: scene.id === selected.id }]"
        :style="{ '--order': index }"
        :aria-label="scene.id === 'valley' ? scene.name : scene.name + scene.suffix + '，制作中'"
        :aria-current="scene.id === selected.id"
        @click="choose(scene)"
      >
        <svg v-if="scene.id === selected.id" class="scene-brush" viewBox="0 0 440 84" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="goldWash">
              <stop stop-color="#c09248" stop-opacity=".5" />
              <stop offset=".12" stop-color="#efca87" />
              <stop offset=".46" stop-color="#ffedbf" />
              <stop offset=".82" stop-color="#edc787" />
              <stop offset="1" stop-color="#eabd70" stop-opacity=".24" />
            </linearGradient>
            <filter id="dryBrush" x="-5%" y="-10%" width="110%" height="120%">
              <feTurbulence type="fractalNoise" baseFrequency=".018 .45" numOctaves="3" seed="19" />
              <feDisplacementMap in="SourceGraphic" scale="15" xChannelSelector="R" yChannelSelector="G" />
            </filter>
          </defs>
          <g fill="url(#goldWash)" filter="url(#dryBrush)">
            <path d="M5 11L95 6 35 6Q188 3 315 6L409 3 373 9 431 10 390 15 424 17 407 25 434 30 396 30 422 33 407 43 437 44 400 46 430 50 420 61 430 64 372 66 423 70 351 73 393 76 221 77 37 81 85 75 10 76 27 70 4 67 43 64 14 60 23 53 7 46 37 40 2 39 34 36 12 29 25 24 7 20 50 17 19 13Z" />
            <path d="M5 8L194 2 60 9ZM16 81L431 73 313 80ZM384 53l55-8-6 11Z" opacity=".6" />
          </g>
        </svg>
        <svg class="scene-glyph" viewBox="0 0 40 40" aria-hidden="true">
          <g v-if="scene.id === 'valley'">
            <path d="M2 31l10-15 4 6 6-13 14 22M8 31l6-7 3 3 5-10 3 6 1-2 5 10M5 32h30M13 35h12" />
            <circle cx="11" cy="10" r="3.3" fill="currentColor" stroke="none" />
          </g>
          <g v-else-if="scene.id === 'city'">
            <path d="M20 4v3M8 13q8-1 12-6 4 5 12 6l-3 2H11zM13 15v4m14-4v4M5 21q11-1 15-5 4 4 15 5l-3 2H8zM10 23v9m20-9v9M15 23v9m10-9v9M7 32h26M4 35h32" />
            <path d="M31 4v5m-2.5-2.5h5" />
          </g>
          <g v-else-if="scene.id === 'clouds'">
            <path d="M4 21c-1-6 5-8 9-6 0-6 7-10 12-6 6 4 2 11-2 9-3-1-2-5 1-5M8 22h18c7 0 6-7 3-8M5 26h25c8 0 8-9 2-9M10 30h15c6 0 3 6-1 4M2 30h3M17 34h-4" />
          </g>
          <g v-else>
            <path d="M20 8q-11 12 0 22 11-10 0-22ZM20 30Q7 29 6 14l7 3m7 13q13-1 14-16l-7 3M8 23l-6-2q3 12 18 9 15 3 18-9l-6 2M14 34h12" />
            <circle cx="20" cy="4" r="1" fill="currentColor" />
          </g>
        </svg>
        <span>{{ scene.name }}<small v-if="scene.suffix">{{ scene.suffix }}</small></span>
        <svg v-if="scene.id === 'valley'" class="scene-go" viewBox="0 0 54 22" aria-hidden="true">
          <path d="M2 11h44M8 8l5 3-5 3M34 4l15 7-15 7 6-7z" />
        </svg>
        <svg v-else class="scene-lock" viewBox="0 0 24 26" aria-hidden="true">
          <path d="M6.5 11V8a5.5 5.5 0 0 1 11 0v3M4 11h16v11H4zM12 15v3" />
        </svg>
      </button>
    </div>
    <div class="scene-caption">
      <span class="scene-keys"><kbd>↑</kbd><kbd>↓</kbd>选择<kbd>↵</kbd>确认</span>
    </div>
  </div>
  <div v-if="selected.id === 'valley'" aria-hidden="true" class="maple-drift">
    <svg v-for="n in 7" :key="n" :style="{ '--n': n }" viewBox="0 0 40 40">
      <path d="M21 35l-2-11-9 5 2-5L0 19l10-1-4-10 10 6 3-14 4 13 10-6-3 11 10 1-12 5 2 5-9-5z" />
    </svg>
  </div>
</template>
