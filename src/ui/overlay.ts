// Only continuous screen-space effects use this path. Resolve their elements
// once, after Vue mounts the HUD, and never retain vectors from the scene.
type Point = { x: number, y: number, z: number }

function element(id: string) {
  const node = document.getElementById(id)
  if (!node) throw new Error('缺少游戏界面元素 ' + id)
  return node
}

export function createOverlay() {
  const markers = element('markers')
  const needle = element('needle')
  const guide = element('guide')
  const line = element('dialogue')
  const stick = element('stick')
  const thumb = stick.querySelector('i')!
  const velocity = element('velocity')
  const progress = element('progress')
  const prompt = element('prompt')
  const rush = element('rush')

  function marker(name: string) {
    const node = document.createElement('div')
    node.className = 'place'
    const title = document.createElement('span')
    title.textContent = name
    const distance = document.createElement('small')
    node.append(title, distance)
    markers.append(node)
    return (point: Point | null, meters = 0) => {
      node.style.opacity = point ? '1' : '0'
      if (!point) return
      const range = Math.round(meters) + ' m'
      if (distance.textContent !== range) distance.textContent = range
      const anchor = Math.abs(point.x) < 0.14 ? Math.max(point.y, 0.32) : point.y
      node.style.left = 50 + 50 * point.x + '%'
      node.style.top = 'max(' + (innerHeight < 521 ? 111 : 152) + 'px, ' + (50 - 50 * anchor) + '%)'
    }
  }

  return {
    mapCanvas: element('map').querySelector('canvas')!,
    marker,
    bearing(angle: number) {
      needle.style.transform = 'rotate(' + angle + 'rad)'
    },
    aim(point: Point | null) {
      guide.hidden = !point || point.z > 1 || point.z < 0
      if (!point) return
      guide.style.left = 50 + 50 * Math.max(-0.94, Math.min(0.94, point.x)) + '%'
      guide.style.top = 50 - 50 * Math.max(-0.75, Math.min(0.75, point.y)) + '%'
    },
    speech(point: Point | null, text: string) {
      line.hidden = !point || point.z > 1 || point.z < 0 || Math.abs(point.x) > 0.94 || Math.abs(point.y) > 0.88
      if (!point) return
      if (line.textContent !== text) line.textContent = text
      line.style.setProperty('--speaker-x', 50 + 50 * point.x + '%')
      line.style.top = Math.max(33, Math.min(70, 50 - 50 * point.y)) + '%'
    },
    meters(speedRatio: number, dashRatio: number) {
      velocity.style.strokeDasharray = speedRatio * 184 + ' 245'
      progress.style.strokeDashoffset = String((1 - dashRatio) * 100)
    },
    opacity(message: number, surge: number) {
      prompt.style.opacity = String(message)
      rush.style.opacity = String(surge * 0.4)
    },
    showStick(x: number, y: number) {
      stick.hidden = false
      stick.style.left = x - 46 + 'px'
      stick.style.top = y - 46 + 'px'
      thumb.style.transform = 'none'
    },
    moveStick(x: number, y: number) {
      thumb.style.transform = 'translate(' + x * 28 + 'px,' + -y * 28 + 'px)'
    },
    hideStick() {
      stick.hidden = true
    },
  }
}
