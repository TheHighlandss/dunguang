<script setup lang="ts">
import type { GameCommands, Weather } from '../core/channel.ts'
import { useGameUI } from './store.ts'

const { commands } = defineProps<{ commands: GameCommands }>()
const ui = useGameUI()

function changeWeather(event: Event) {
  if (event.target instanceof HTMLSelectElement) commands.setWeather(event.target.value as Weather)
}

function adjustLook(event: Event) {
  if (event.target instanceof HTMLInputElement) commands.setLook(event.target.valueAsNumber, ui.settings.invertY)
}
</script>

<template>
  <section id="screen" :hidden="!ui.pause.paused || !!ui.folio">
    <h2 id="title">暂歇片刻</h2>
    <p id="summary">黄枫谷　·　{{ ui.pause.court ?? (ui.hud.onLeaf ? '踏叶御风' : '自由御剑') }}</p>
    <div id="settings">
      <span id="date">入谷第 {{ ui.pause.day }} 日</span>
      <select id="weather" :value="ui.settings.weather" @change="changeWeather" aria-label="选择时景">
        <option value="auto">自然流转</option>
        <option value="dawn">晨雾</option>
        <option value="day">晴昼</option>
        <option value="sunset">暮霞</option>
        <option value="night">月夜</option>
        <option value="rain">细雨</option>
      </select>
      <button id="view" @click="commands.switchView()" title="切换视角 (B)">
        {{ ui.settings.firstPerson ? '第一人称' : '第三人称' }}
      </button>
      <button v-if="ui.hud.walking" id="changeMount" title="切换飞行法器 (L)" @click="commands.changeMount()">
        {{ ui.hud.onLeaf ? '换回飞剑' : '换用青叶' }}
      </button>
    </div>
    <div id="lookControls">
      <label for="sensitivity">视角灵敏度</label>
      <input id="sensitivity" type="range" min="50" max="180" step="5"
        :value="ui.settings.sensitivity" :aria-valuetext="ui.settings.sensitivity + '%'" @input="adjustLook" />
      <output for="sensitivity">{{ ui.settings.sensitivity }}%</output>
      <label>
        <input type="checkbox" :checked="ui.settings.invertY"
          @change="commands.setLook(ui.settings.sensitivity, !ui.settings.invertY)" />反转上下
      </label>
    </div>
    <ol id="history" aria-label="最近传讯">
      <li v-for="(item, index) in ui.history" :key="index">{{ item.source }}　{{ item.text }}</li>
    </ol>
    <small>
      双击 W 巡航，再按 W 或 S 停下　·　B 视角　·　M 舆图
      <br />
      L 切换法器　·　N 声音　·　H 隐藏界面　·　Esc 释放鼠标
    </small>
    <div>
      <button id="play" @click="commands.pause(false)">{{ ui.pause.court ? '继续游历' : '继续飞行' }}</button>
      <button id="readBook" @click="commands.readBook()">游历手记</button>
      <button id="reset" @click="commands.reset()">返回起点</button>
    </div>
  </section>
</template>
