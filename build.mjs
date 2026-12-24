import { gamePage } from './page.mjs'
import { build } from 'esbuild'
import { parse, compileScript } from 'vue/compiler-sfc'
import { basename } from 'node:path'
import { readFile, writeFile } from 'node:fs/promises'
const { outputFiles } = await build({
  entryPoints: ['src/game.ts', 'src/ui/scene.css'],
  outdir: 'dist',
  bundle: true,
  format: 'esm',
  charset: 'ascii',
  loader: { '.jpg': 'binary', '.hdr': 'binary', '.glb': 'binary', '.webp': 'dataurl', '.woff2': 'dataurl' },
  // Compile the same script-setup components into the offline module. The
  // shared stylesheet remains in index.html, with no runtime template compiler.
  plugins: [{
    name: 'offline-vue',
    setup(builder) {
      builder.onLoad({ filter: /\.vue$/ }, async ({ path }) => {
        const { descriptor, errors } = parse(await readFile(path, 'utf8'), { filename: path })
        if (errors.length) throw errors[0]
        const script = compileScript(descriptor, { id: basename(path), isProd: true, inlineTemplate: true })
        return { contents: script.content, loader: 'ts' }
      })
    },
  }],
  define: {
    'process.env.NODE_ENV': '"production"',
    __VUE_OPTIONS_API__: 'true',
    __VUE_PROD_DEVTOOLS__: 'false',
    __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: 'false',
  },
  minify: true,
  write: false,
  legalComments: 'inline',
})
const style = outputFiles.find(file => basename(file.path) === 'scene.css')
const game = outputFiles.find(file => basename(file.path) === 'game.js')
if (!style || !game) throw new Error('缺少选景样式或游戏入口')
const template = await readFile('src/index.html', 'utf8')

// A single inline module only runs after the entire file arrives. Small parser
// checkpoints also work on file://, where fetching the page again isn't allowed.
const source = game.text
const chunkSize = 128 * 1024
const scripts = []
for (let offset = 0; offset < source.length; offset += chunkSize) {
  const chunk = JSON.stringify(source.slice(offset, offset + chunkSize)).replaceAll('<', '\\u003c')
  scripts.push(`<script>valleyLoad.read(${chunk})</script>`)
}
await writeFile('index.html', gamePage(template, scripts.join('\n'), source.length, style.text))
