import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'
import { gamePage } from './page.mjs'

export default defineConfig({
  root: 'src',
  base: './',
  build: {
    outDir: '../dist',
    emptyOutDir: true,
    target: 'es2022',
    assetsInlineLimit: 0,
    // Keep the engine cached across gameplay and map edits.
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'ui-runtime', test: /node_modules\/(?:@vue|vue|pinia)\// },
            { name: 'three-core', test: /three\/build\/three\.core\.js$/ },
            { name: 'three-webgl', test: /three\/build\/three\.module\.js$/ },
            // Preload the character meshes and shaders as one cacheable unit.
            { name: 'appearance', test: /\/(?:character\/(?:portraits|hair|robes|disciple|drape|gift|section|wardrobe|rig)|npc\/crowd-face|world\/environment\/sun)\.ts$/ },
            // Cache the peak geometry separately, but still preload it before entering the valley.
            { name: 'retreats', test: /\/world\/(?:sky-crags|retreats)\.ts$/ },
          ],
        },
      },
    },
  },
  plugins: [vue(), {
    name: 'valley-loading-screen',
    transformIndexHtml: {
      order: 'pre',
      handler: (html) => gamePage(html, `<script type="module">valleyLoad.start(() => import('./game.ts'))</script>`),
    },
  }],
})
