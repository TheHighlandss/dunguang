<script setup lang="ts">
import { useGameUI } from './store.ts'

const ui = useGameUI()
</script>

<template>
  <aside v-if="ui.sample" id="performance" aria-label="性能监控">
    <strong>{{ ui.sample.fps }} FPS</strong>　分辨率 {{ ui.sample.quality }}%　F3 关闭
    <div>帧间隔 P95 {{ ui.sample.p95.toFixed(1) }}　最长 {{ ui.sample.worst.toFixed(1) }} ms</div>
    <div>CPU {{ ui.sample.cpu.toFixed(1) }}　分块峰值 {{ ui.sample.streamPeak.toFixed(1) }} ms</div>
    <div>绘制 {{ ui.sample.calls }} 次　{{ (ui.sample.triangles / 10000).toFixed(1) }} 万三角形</div>
    <div>弟子 {{ ui.sample.visitors.visible }}/{{ ui.sample.visitors.total }}　几何体 {{ ui.sample.geometries }}　纹理 {{ ui.sample.textures }}</div>
    <div>分块 {{ ui.sample.chunks.loaded }}/{{ ui.sample.chunks.total }}　待加载 {{ ui.sample.chunks.pending }}</div>
    <div>已释放 {{ ui.sample.chunks.released }}　临时补载 {{ ui.sample.chunks.late }}</div>
  </aside>
</template>
