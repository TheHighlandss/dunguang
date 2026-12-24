import { transformSync } from 'esbuild'
import { readFileSync } from 'node:fs'

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')
const licenses = ['three', 'vue', 'pinia'].map(name => read(`./node_modules/${name}/LICENSE`))
  .concat(read('./src/assets/EZ-Tree-LICENSE.txt')).join('\n')

// Paint the loading screen and arm the retry button before any module downloads.
export function gamePage(html, entry, total = 0) {
  const loading = transformSync(read('./src/ui/loading.ts'), { loader: 'ts', target: 'es2022' }).code
  if (!html.includes('<!--code-->')) throw new Error('缺少游戏入口标记')
  return html.replace('<!--code-->', () =>
    `<!--${licenses}-->\n<script data-total="${total}">${loading}</script>\n${entry}`
  )
}
