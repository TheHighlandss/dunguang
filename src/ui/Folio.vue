<script setup lang="ts">
import { computed, useTemplateRef, watch } from 'vue'
import type { GameCommands } from '../core/channel.ts'
import { useGameUI } from './store.ts'

const { commands } = defineProps<{ commands: GameCommands }>()
const ui = useGameUI()
const page = computed(() => ui.folio)
const chapter = computed(() =>
  page.value?.kind === 'book'
    ? '黄枫谷　·　游历手记'
    : page.value?.kind === 'flowers'
      ? '听风坪　·　花间赠衣'
      : page.value?.kind === 'garden' ? '百药园　·　访旧' : '谷中轶事　·　一年之约'
)
const panel = useTemplateRef<HTMLElement>('panel')
watch(panel, (el) => el?.focus({ preventScroll: true }), { flush: 'post' })
</script>

<template>
  <section
    id="folio"
    role="dialog"
    aria-modal="true"
    aria-labelledby="folioTitle"
    tabindex="-1"
    v-if="page"
    ref="panel"
    :class="{ book: page.kind === 'book', flowers: page.kind === 'flowers' || page.kind === 'garden' }"
  >
    <article>
      <header>
        <div>
          <small id="chapterTitle">{{ chapter }}</small>
          <h2 id="folioTitle">{{ page.title }}</h2>
        </div>
        <button id="putAway" @click="commands.closeFolio()">收起</button>
      </header>
      <p id="passageText" aria-live="polite">{{ page.passage }}</p>
      <ul id="entries" :hidden="page.kind !== 'book'">
        <li v-for="(entry, index) in page.entries" :key="index" :class="{ rumor: !entry.known }">
          <b>{{ entry.title }}</b>{{ entry.text }}
        </li>
      </ul>
      <div id="replies">
        <button v-for="(label, index) in page.choices" :key="label" @click="commands.reply(index)">
          {{ label }}
        </button>
      </div>
      <footer id="folioHelp">{{ page.help }}</footer>
      <small id="saveNote" :hidden="!ui.saveFailed">浏览器未允许存储，手记只在本次游历中保留。</small>
    </article>
  </section>
</template>
