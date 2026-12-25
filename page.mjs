import { transformSync } from 'esbuild'
import { readFileSync } from 'node:fs'

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')
const licenses = ['three', 'vue', 'pinia'].map(name => read(`./node_modules/${name}/LICENSE`))
  .concat(read('./src/assets/EZ-Tree-LICENSE.txt'), read('./src/assets/Ma-Shan-Zheng-OFL.txt')).join('\n')

// Paint the loading screen and arm the retry button before any module downloads.
export function gamePage(html, entry, total = 0, inlineStyle) {
  const loading = transformSync(read('./src/ui/loading.ts'), { loader: 'ts', target: 'es2022' }).code
  if (!html.includes('<!--code-->') || !html.includes('<!--scene-style-->')) throw new Error('缺少游戏入口标记')
  const style = inlineStyle ? `<style>${inlineStyle}</style>` : '<link rel="stylesheet" href="./ui/scene.css">'
  html = html.replace('<!--scene-style-->', () => style)
  // The offline file has no HTTP scope. Keep install URLs relative to the
  // served site's root so a Pages project can live under a subdirectory.
  html = html.replace('<!--web-app-->', inlineStyle ? '' :
    '<link rel="manifest" href="/app.webmanifest">\n<link rel="apple-touch-icon" href="/yunyou.png">')
  return html.replace('<!--code-->', () =>
    `<!--${licenses}-->\n<script data-total="${total}">${loading}</script>\n${entry}`
  )
}
