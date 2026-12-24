<script setup lang="ts">
import { useGameUI } from './store.ts'

const { hud } = useGameUI()
</script>

<template>
  <section id="stats">
    <svg id="meter" viewBox="0 0 84 84">
      <circle cx="42" cy="42" r="39" stroke-width=".9" stroke="#f8e3a9b0" fill="#002f3e69" />
      <circle cx="42" cy="42" r="34" stroke="#ede0a4ad" stroke-dasharray="1 4.34" stroke-width="3" />
      <circle id="velocity" cx="42" cy="42" r="38" transform="rotate(132 42 42)" />
      <g transform="rotate(30 42 42)">
        <path d="m42 13-4 15 1 23h6l1-23z" fill="#bdfff4" stroke="#f6ffef" />
        <path d="M42 23v28m-11-4 5 5h12l5-5m-11 5v13" stroke="#edd296" stroke-width="2" />
        <path d="m42 61-3 4 3 4 3-4z" fill="#efce91" />
      </g>
    </svg>
    <div>
      <strong id="speed">{{ hud.speed }}</strong>
      <small>m/s</small>
      <span id="height">{{ hud.height }}</span>
    </div>
  </section>
</template>
