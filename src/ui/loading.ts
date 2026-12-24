// Runs inline so a stalled module or asset download can be retried.
const valleyLoad = (() => {
  const total = Number(document.currentScript!.dataset.total)
  const panel = document.getElementById('loading')!
  const label = document.getElementById('loadStage')!
  const bar = document.getElementById('loadBar')!
  const percent = document.getElementById('loadPercent')!
  const retry = document.getElementById('loadRetry')!
  retry.onclick = () => location.reload()

  function stalled() {
    label.textContent = '资源读取较慢，可等待或重试'
    retry.hidden = false
  }
  let idle = setTimeout(stalled, 15000)

  function progress(value: number) {
    if (bar.getAttribute('aria-valuenow') === String(value)) return
    bar.style.setProperty('--loaded', value + '%')
    bar.setAttribute('aria-valuenow', String(value))
    percent.textContent = value + '%'
  }

  function download(fraction: number) {
    if (bar.hidden) return
    clearTimeout(idle)
    if (!retry.hidden) {
      retry.hidden = true
      label.textContent = '正在读取资源'
    }
    progress(Math.floor(85 * fraction))
    if (fraction < 1) idle = setTimeout(stalled, 15000)
  }

  async function stage(value: number, text: string) {
    clearTimeout(idle)
    retry.hidden = true
    label.textContent = text
    bar.classList.add('preparing')
    progress(value)
    // Give the browser a paint before synchronous terrain or shader work.
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  }

  function fail(message: string) {
    clearTimeout(idle)
    label.textContent = message
    retry.hidden = false
    bar.hidden = percent.hidden = true
  }

  async function finish() {
    await stage(100, '山门已就绪')
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      await panel.animate({ opacity: [1, 0] }, { duration: 240, easing: 'ease-in' }).finished
    }
    panel.hidden = true
  }

  async function start(load: () => Promise<unknown>) {
    try {
      await load()
    } catch (error) {
      if (!bar.hidden) fail('场景加载失败，请重新加载')
      console.error(error)
    }
  }

  // Only the standalone build embeds JS chunks. The web entry imports the
  // game directly and reports progress as the separate resources arrive.
  const parts: string[] = []
  let received = 0
  function read(chunk: string) {
    parts.push(chunk)
    received += chunk.length
    download(received / total)
    document.currentScript!.remove()
  }

  async function loadEmbedded() {
    if (received !== total) {
      fail('资源读取中断，请重新加载')
      throw new Error('Incomplete game bundle')
    }
    await stage(85, '正在解析资源')
    const url = URL.createObjectURL(new Blob(parts, { type: 'text/javascript' }))
    parts.length = 0
    try {
      await import(url)
    } finally {
      URL.revokeObjectURL(url)
    }
  }

  if (total) document.addEventListener('DOMContentLoaded', () => start(loadEmbedded), { once: true })
  return { read, download, stage, fail, start, finish }
})()
