import type { Waypoint } from '../world/courtyard.ts'
import { type Vector3, Object3D } from 'three'
import { type Site, ground, noise, boundary, basinZ, glade, meadow, mainHall, assembly, herbs } from '../world/valley.ts'
import { ferryPose, legTime } from '../ferry/ferry.ts'
import { lecture, quarters, spans, workshop, laneStart, laneEnd, laneCenter } from '../world/peaks.ts'
import { ravine, woodland } from '../world/ravine.ts'
import { abode, eastPeakCover } from '../world/sky-crags.ts'

// Sample the collision terrain once. North is -Z, as in the flight controller.
function relief() {
  const tile = document.createElement('canvas')
  const n = (tile.width = tile.height = 768)
  const ctx = tile.getContext('2d')!
  const data = ctx.createImageData(n, n)
  const heights = new Float32Array(n * n)
  for (let i = 0; i < heights.length; i++) {
    const x = ((i % n) * 2 / n - 1) * boundary
    const z = (Math.floor(i / n) * 2 / n - 1) * boundary
    if (x * x + z * z > boundary * boundary) continue
    const h = ground(x, z + basinZ)
    heights[i] = h
    const slope = (heights[i - 1] + heights[i - n]) / 2 - h
    const light = Math.max(-26, Math.min(53, (slope || 0) * 12))
    const land = Math.min(1, Math.max(0, h / 244))
    const shade = light + (h % 26 < 1.6 ? 17 : 0)
    data.data[4 * i] = h > 0 ? 44 + 127 * land + shade : 28
    data.data[4 * i + 1] = h > 0 ? 86 + 63 * land + shade : 107
    data.data[4 * i + 2] = h > 0 ? 73 + 30 * land + shade : 122
    const cover = Math.max(woodland(x, z + basinZ), .83 * eastPeakCover(x, z + basinZ))
    if (h > 0 && cover > 0) {
      const tint = cover * (.72 + .24 * noise(x * .041, z * .041))
      data.data[4 * i] -= (16 + 127 * land) * tint
      data.data[4 * i + 1] += (18 - 45 * land) * tint
      data.data[4 * i + 2] -= (12 + 30 * land) * tint
    }
    if (z + basinZ < -680 && z + basinZ > -1190 && cover < .1 && h > 332) {
      const frost = Math.min(1, (h - 332) / 43)
      data.data[4 * i] += 29 * frost
      data.data[4 * i + 1] += 53 * frost
      data.data[4 * i + 2] += 96 * frost
    }
    data.data[4 * i + 3] = 255
  }
  ctx.putImageData(data, 0, 0)
  return tile
}

export function makeMap(canvas: HTMLCanvasElement, places: Waypoint[]) {
  const tile = relief()
  const ctx = canvas.getContext('2d')!
  const ship = new Object3D()
  let last = -1
  function draw(time: number, player: Vector3, yaw: number, errand: Site | false | undefined, expanded: boolean) {
    const r = expanded ? 240 : 84
    if (time - last < 0.075 && canvas.width === 4 * r) return
    last = time
    const reach = 358
    const scale = (r - 6) / (expanded ? boundary + 45 : reach)
    // Ease the local view inward at the rim instead of showing half a
    // disc of empty space behind the pier. Keep the player arrow on-map.
    const radius = Math.hypot(player.x, player.z - basinZ)
    const track = expanded ? 0 : Math.min(1, (boundary - reach * .62) / Math.max(1, radius))
    const ox = player.x * track
    const oz = basinZ + (player.z - basinZ) * track
    if (canvas.width !== 4 * r) canvas.width = canvas.height = r * 4
    ctx.setTransform(2, 0, 0, 2, r * 2, r * 2)
    ctx.fillStyle = '#112e32'
    ctx.fillRect(-r, -r, r * 2, r * 2)
    const edge = boundary * scale
    ctx.drawImage(tile, -edge - ox * scale, -edge + (basinZ - oz) * scale, edge * 2, edge * 2)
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
    function text(label: string, x: number, z: number, size: number, color: string) {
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
        ctx.lineTo((p.x - ox) * scale, (p.z - oz) * scale)
      }
      ctx.setLineDash([3, 5])
      ctx.strokeStyle = '#fcdf98b5'
      ctx.stroke()
      ctx.setLineDash([])
    }
    ctx.beginPath()
    for (let z = laneStart; z <= laneEnd; z += 4) {
      ctx.lineTo((laneCenter(z) - ox) * scale, (z - oz) * scale)
    }
    ctx.strokeStyle = '#d5e5b6'
    ctx.lineWidth = 1.4
    ctx.stroke()
    ctx.strokeStyle = '#e3c37c'
    ctx.lineWidth = expanded ? 1.7 : 1.3
    for (const { east, cross, start, end } of spans) {
      ctx.beginPath()
      ctx.moveTo(((east ? start : cross) - ox) * scale, ((east ? cross : start) - oz) * scale)
      ctx.lineTo(((east ? end : cross) - ox) * scale, ((east ? cross : end) - oz) * scale)
      ctx.stroke()
    }
    for (const { point, name, site } of places) {
      const x = (point.x - ox) * scale, z = (point.z - oz) * scale
      const dist = Math.hypot(x, z)
      const k = Math.min(1, (r - 12) / Math.max(1, dist))
      const secret = site === glade || site === abode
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
        if (expanded && site === meadow) text(name, x - 51, z - 8, 16, '#fff2c9')
        else if (expanded && site === mainHall) text(name, x - 22, z - 18, 17, '#fff2c9')
        else if (expanded && (site === assembly || site === herbs || secret))
          text(name, x, z - 16, 16, secret ? '#d4ffe3' : '#fff2c9')
        else if (site === workshop || site === lecture || site === quarters) {
          // Stagger the three labels around the L-shaped footpath.
          const dx = site === workshop ? -13 : site === lecture ? 23 : 36
          const dz = site === lecture ? -18 : 17
          const tx = expanded ? x + dx : Math.max(-46, Math.min(46, x + dx * .28))
          const tz = expanded ? z + dz : z + Math.sign(dz) * offset
          text(name, tx, tz, expanded ? 16 : 12, '#fff2c9')
        } else text(name, x, z + (z < 0 ? -offset : offset), expanded ? 17 : 12, secret ? '#d4ffe3' : '#fff2c9')
      }
    }
    const rx = (ravine.x - ox) * scale, rz = (ravine.z - oz) * scale
    if (expanded || (Math.hypot(rx, rz) < r - 28 && Math.hypot(rx, rz) > 21))
      text('古木涧', rx, rz + (expanded ? 13 : 0), expanded ? 16 : 12, '#bef3af')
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
  return { draw }
}
