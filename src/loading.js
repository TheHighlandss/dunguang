// Runs before the first piece of the bundled game, including on slow connections.
const valleyLoad = (() => {
  const total = Number(document.currentScript.dataset.total)
  const panel = document.getElementById('loading')
  const label = document.getElementById('loadStage')
  const bar = document.getElementById('loadBar')
  const percent = document.getElementById('loadPercent')
  const retry = document.getElementById('loadRetry')
  const parts = []
  let received = 0
  retry.onclick = () => location.reload()

  // A stalled response may never finish parsing. Let the player retry without
  // abandoning a slow download that can still recover.
  function stalled() {
    label.textContent = '资源读取较慢，可等待或重试'
    retry.hidden = false
  }
  let idle = setTimeout(stalled, 15000)

  function progress(value) {
    bar.style.setProperty('--loaded', value + '%')
    bar.setAttribute('aria-valuenow', value)
    percent.textContent = value + '%'
  }

  function read(chunk) {
    clearTimeout(idle)
    if (!retry.hidden) {
      retry.hidden = true
      label.textContent = '正在读取资源'
    }
    parts.push(chunk)
    received += chunk.length
    progress(Math.floor((85 * received) / total))
    if (received < total) idle = setTimeout(stalled, 15000)
    document.currentScript.remove()
  }

  async function stage(value, text) {
    label.textContent = text
    progress(value)
    // Give the browser a paint before synchronous terrain or shader work.
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  }

  function fail(message) {
    label.textContent = message
    retry.hidden = false
    bar.hidden = percent.hidden = true
  }

  async function start() {
    clearTimeout(idle)
    if (received !== total) return fail('资源读取中断，请重新加载')
    await stage(85, '正在解析资源')
    let url
    try {
      url = URL.createObjectURL(new Blob(parts, { type: 'text/javascript' }))
      parts.length = 0
      await import(url)
      await stage(100, '黄枫谷已就绪')
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
        await panel.animate({ opacity: [1, 0] }, { duration: 320, easing: 'ease-in' }).finished
      }
      panel.hidden = true
    } catch (error) {
      if (retry.hidden) fail('场景加载失败，请重新加载')
      console.error(error)
    } finally {
      if (url) URL.revokeObjectURL(url)
    }
  }

  document.addEventListener('DOMContentLoaded', start, { once: true })
  return { read, stage, fail }
})()
