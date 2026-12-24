import { build } from 'esbuild'
import { readFile, writeFile } from 'node:fs/promises'
const { outputFiles } = await build({
  entryPoints: ['src/game.js'],
  bundle: true,
  format: 'esm',
  loader: { '.jpg': 'dataurl', '.hdr': 'binary', '.glb': 'binary' },
  minify: true,
  write: false,
  legalComments: 'inline',
})
const template = await readFile('src/page.html', 'utf8')
const license =
  (await readFile('node_modules/three/LICENSE', 'utf8')) +
  '\n' +
  (await readFile('src/assets/EZ-Tree-LICENSE.txt', 'utf8'))
await writeFile(
  'index.html',
  template.replace(
    '<!--code-->',
    () => `<!--${license}--><script type="module">${outputFiles[0].text}</script>`
  )
)
