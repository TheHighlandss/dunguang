import { build } from 'esbuild'
import { readFile, writeFile } from 'node:fs/promises'
const { outputFiles } = await build({
  entryPoints: ['src/game.js'],
  bundle: true,
  format: 'esm',
  charset: 'ascii',
  loader: { '.jpg': 'dataurl', '.hdr': 'binary', '.glb': 'binary' },
  minify: true,
  write: false,
  legalComments: 'inline',
})
const template = await readFile('src/page.html', 'utf8')
const loading = await readFile('src/loading.js', 'utf8')
const license =
  (await readFile('node_modules/three/LICENSE', 'utf8')) +
  '\n' +
  (await readFile('src/assets/EZ-Tree-LICENSE.txt', 'utf8'))

// A single inline module only runs after the entire file arrives. Small parser
// checkpoints also work on file://, where fetching the page again isn't allowed.
const source = outputFiles[0].text
const chunkSize = 128 * 1024
const scripts = [`<script data-total="${source.length}">${loading}</script>`, `<!--${license}-->`]
for (let offset = 0; offset < source.length; offset += chunkSize) {
  const chunk = JSON.stringify(source.slice(offset, offset + chunkSize)).replaceAll('<', '\\u003c')
  scripts.push(`<script>valleyLoad.read(${chunk})</script>`)
}
await writeFile('index.html', template.replace('<!--code-->', () => scripts.join('\n')))
