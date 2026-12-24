import { Object3D } from 'three'
import { ground, boundary, glade } from './valley.js'
import { ferryPose, legTime } from './ferry.js'

// Sample the collision terrain once. North is -Z, as in the flight controller.
function relief() {
  const tile = document.createElement('canvas')
  const n = (tile.width = tile.height = 768)
  const ctx = tile.getContext('2d')
  const data = ctx.createImageData(n, n)
  const heights = new Float32Array(n * n)
  for (let i = 0; i < heights.length; i++) {
    const x = ((i % n) * 2 / n - 1) * boundary
    const z = (Math.floor(i / n) * 2 / n - 1) * boundary
    if (x * x + z * z > boundary * boundary) continue
    const h = ground(x, z)
    heights[i] = h
    const slope = (heights[i - 1] + heights[i - n]) / 2 - h
    const light = Math.max(-26, Math.min(53, (slope || 0) * 12))
    const land = Math.min(1, Math.max(0, h / 244))
    const shade = light + (h % 26 < 1.6 ? 17 : 0)
    data.data[4 * i] = h > 0 ? 44 + 127 * land + shade : 28
    data.data[4 * i + 1] = h > 0 ? 86 + 63 * land + shade : 107
    data.data[4 * i + 2] = h > 0 ? 73 + 30 * land + shade : 122
    if (z < -680 && h > 238) {
      data.data[4 * i] = 174 + shade
      data.data[4 * i + 1] = 191 + shade
      data.data[4 * i + 2] = 201 + shade
    }
    data.data[4 * i + 3] = 255
  }
  ctx.putImageData(data, 0, 0)
  return tile
}

export function makeMap(button, places) {
  const tile = relief()
  const canvas = button.querySelector('canvas')
  const ctx = canvas.getContext('2d')
  const ship = new Object3D()
  let expanded = false, last = -1
  function toggle() {
    expanded = !expanded
    button.setAttribute('aria-expanded', String(expanded))
    button.title = button.ariaLabel = expanded ? '收起舆图 (M)' : '查看黄枫谷全图 (M)'
    last = -1
  }
  button.onclick = toggle
  function draw(time, player, yaw, errand) {
    if (time - last < 0.075) return
    last = time
    const r = expanded ? 240 : 84
    const scale = (r - 6) / (expanded ? boundary + 45 : 358)
    const ox = expanded ? 0 : player.x
    const oz = expanded ? 0 : player.z
    if (canvas.width !== 4 * r) canvas.width = canvas.height = r * 4
    ctx.setTransform(2, 0, 0, 2, r * 2, r * 2)
    ctx.fillStyle = '#112e32'
    ctx.fillRect(-r, -r, r * 2, r * 2)
    const edge = boundary * scale
    ctx.drawImage(tile, -edge - ox * scale, -edge - oz * scale, edge * 2, edge * 2)
    const shade = ctx.createRadialGradient(0, 0, r * 0.4, 0, 0, r)
    shade.addColorStop(0, '#0716150d')
    shade.addColorStop(1, '#00161dd9')
    ctx.fillStyle = shade
    ctx.fillRect(-r, -r, r * 2, r * 2)
    ctx.save()
    ctx.strokeStyle = '#ffdf9090'
    for (let i = 0; i < 48; i++) {
      ctx.beginPath()
      ctx.moveTo(0, 4 - r)
      ctx.lineTo(0, (i % 12 ? 7 : 11) - r)
      ctx.stroke()
      ctx.rotate(Math.PI / 24)
    }
    ctx.restore()
    ctx.lineJoin = 'round'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    function text(label, x, z, size, color) {
      ctx.font = '600 ' + size + 'px STKaiti, KaiTi, serif'
      ctx.strokeStyle = '#112623df'
      ctx.lineWidth = 3
      ctx.strokeText(label, x, z)
      ctx.fillStyle = color
      ctx.fillText(label, x, z)
    }
    if (expanded) {
      ctx.beginPath()
      for (let i = 0; i <= legTime; i++) {
        const p = ferryPose(i, ship).position
        ctx.lineTo(p.x * scale, p.z * scale)
      }
      ctx.setLineDash([3, 5])
      ctx.strokeStyle = '#fcdf98b5'
      ctx.stroke()
      ctx.setLineDash([])
    }
    for (const { point, name, site } of places) {
      const x = (point.x - ox) * scale, z = (point.z - oz) * scale
      const dist = Math.hypot(x, z)
      const k = Math.min(1, (r - 12) / Math.max(1, dist))
      const secret = site === glade
      if (site === errand) {
        ctx.beginPath()
        ctx.arc(x * k, z * k, expanded ? 10 : 7, 0, Math.PI * 2)
        ctx.strokeStyle = '#ffe49f'
        ctx.lineWidth = 1.5
        ctx.stroke()
      }
      text('◆', x * k, z * k, expanded ? 13 : 9, secret ? '#acffce' : '#ffdf89')
      if (expanded || (dist < r - 23 && (dist > 19 || secret))) {
        const offset = !expanded && dist > 19 ? 12 : 17
        text(name, x, z + (z < 0 ? -offset : offset), expanded ? 17 : 12, secret ? '#d4ffe3' : '#fff2c9')
      }
    }
    const ferry = ferryPose(time, ship).position
    const sx = (ferry.x - ox) * scale, sz = (ferry.z - oz) * scale
    if (Math.hypot(sx, sz) < r - 10) text('舟', sx, sz, expanded ? 17 : 13, '#9dfaff')
    text('北', 0, 15 - r, expanded ? 16 : 12, '#ffe6a7')
    ctx.translate((player.x - ox) * scale, (player.z - oz) * scale)
    ctx.rotate(yaw)
    const sight = ctx.createLinearGradient(0, 0, 0, -52)
    sight.addColorStop(0, '#a3fff99e')
    sight.addColorStop(1, '#a3fff900')
    ctx.fillStyle = sight
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.lineTo(-34, -52)
    ctx.lineTo(34, -52)
    ctx.fill()
    ctx.fillStyle = '#ecfffa'
    ctx.strokeStyle = '#083739'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(0, -11)
    ctx.lineTo(6, 7)
    ctx.lineTo(0, 4)
    ctx.lineTo(-6, 7)
    ctx.closePath()
    ctx.stroke()
    ctx.fill()
  }
  return { toggle, draw }
}
