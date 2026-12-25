import * as T from 'three'

// The first two glyphs share the gate stone's exact cutting pattern.
// Other titles use the same rounded stroke and tall seal-script proportions.
export const entrance = {
  黃: 'M82 40 Q118 37 158 40 M108 22 V46 Q108 60 120 60 T132 46 V22 M76 69 Q120 64 164 69 M120 60 V99 M96 85 C96 69 144 69 144 85 Q144 101 120 101 T96 85 M97 86 H143 M119 100 Q116 115 99 125 M122 100 Q126 111 142 125',
  楓: 'M92 147 V244 M75 150 Q75 174 92 174 T108 150 M73 231 V206 Q73 181 92 181 T111 206 V231 M121 148 Q126 180 116 197 M123 158 H154 Q169 158 163 148 M160 163 Q170 176 154 176 H138 Q129 176 129 183 T142 191 Q160 191 165 200 M146 183 Q136 192 141 212 C126 207 116 219 125 227 M129 214 C128 194 161 195 161 210 T143 218 M143 215 Q144 226 135 232 Q129 236 142 245 Q149 250 151 239 Q154 228 165 225',
}
const letters = {
  ...entrance,
  主: 'M50 4 Q65 12 50 21 Q34 12 50 4 M14 29 Q50 26 86 29 M50 29 V99 M23 61 Q50 57 77 61 M8 101 Q50 97 92 101',
  殿: 'M4 88 Q14 76 14 54 V19 Q14 10 24 10 H41 Q50 10 50 18 V26 H14 M19 43 H50 M28 35 V69 M43 35 V69 M16 69 H53 M30 70 V81 Q30 93 15 101 M41 70 V84 Q41 94 51 98 M58 37 Q66 31 66 20 Q66 10 75 10 Q84 10 84 19 V28 Q84 37 95 34 M57 49 H91 Q90 82 54 103 M63 61 Q67 85 95 102',
  百: 'M8 10 Q50 6 92 10 M50 9 Q50 20 37 30 M21 86 V48 Q21 30 50 30 T79 48 V86 Q79 102 50 102 T21 86 M22 65 H78',
  機: 'M19 7 V103 M5 20 Q5 38 19 38 T33 20 M4 88 V67 Q4 48 19 48 Q32 48 32 67 V86 M57 6 L43 21 Q40 27 51 26 L58 24 L43 43 Q38 50 58 45 L56 39 M89 7 L76 20 Q70 27 82 26 L90 23 L76 42 Q70 49 93 45 L90 39 M39 59 H96 M65 9 Q62 95 95 101 M92 71 Q86 92 63 102 M52 60 Q54 87 40 100 M51 79 L61 90 M82 50 L87 58',
  堂: 'M50 5 V28 M19 8 Q21 26 36 28 M81 8 Q79 26 64 28 M9 49 V39 Q9 28 24 28 H76 Q91 28 91 39 V49 M32 52 Q32 41 50 41 T68 52 T50 63 T32 52 M50 63 V101 M22 80 Q50 77 78 80 M8 102 Q50 99 92 102',
  傳: 'M33 7 Q28 31 5 48 M21 32 V101 M37 17 H92 M65 5 V63 M43 50 V36 Q43 28 52 28 H78 Q87 28 87 36 V50 Z M43 39 H87 M35 64 Q61 64 87 59 M83 55 L94 65 M35 75 H94 M77 68 V94 Q77 105 62 102 M44 85 L55 94',
  功: 'M6 23 Q22 19 40 23 M23 21 V79 M5 85 Q20 84 41 73 M46 35 Q67 29 90 32 Q92 72 84 93 Q80 105 62 100 M65 5 Q63 78 34 102',
  議: 'M18 6 L26 15 M4 26 H37 M10 41 H32 M10 56 H32 M9 98 V80 Q9 70 20 70 T32 80 V98 Q20 102 9 98 M52 6 Q56 17 67 17 Q79 17 82 6 M44 18 H92 M49 30 H87 M42 42 H96 M68 18 V42 M59 50 L44 56 M55 53 V94 Q55 104 42 101 M39 68 H96 M40 87 L64 77 M71 50 Q71 96 94 102 L96 91 M91 75 Q84 93 63 102 M83 51 L90 59',
  事: 'M10 14 Q49 11 90 14 M50 4 V94 Q50 105 36 102 M25 35 Q25 25 35 25 H65 Q75 25 75 35 T65 45 H35 Q25 45 25 35 M18 57 H71 Q82 57 82 68 V73 Q82 84 71 84 H18 M7 71 H93',
  藥: 'M8 15 H92 M33 4 V23 M67 4 V23 M49 21 L43 31 M37 57 V39 Q37 31 44 31 H56 Q63 31 63 39 V57 Z M37 44 H63 M23 26 L11 39 H25 L8 56 L28 54 L25 48 M86 26 L74 39 H88 L71 56 L93 54 L90 48 M9 70 H91 M50 58 V103 M37 71 Q33 91 8 99 M63 71 Q67 91 92 99',
  園: 'M8 86 V23 Q8 8 25 8 H75 Q92 8 92 23 V86 Q92 101 75 101 H25 Q8 101 8 86 M50 17 V39 M32 26 H68 M21 39 H79 M31 55 Q31 48 39 48 H61 Q69 48 69 55 T61 62 H39 Q31 62 31 55 M46 63 Q39 76 20 82 M39 73 V92 L52 86 M54 62 Q56 80 78 91 M64 78 L77 68',
}

export type Plaque = '黃楓主殿' | '議事殿' | '百藥園' | '百機堂' | '傳功堂'

export function gardenSeal(parent: T.Object3D) {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 768
  const ctx = canvas.getContext('2d')!
  ctx.lineJoin = ctx.lineCap = 'round'
  ctx.scale(2,2)
  for (const key of ['百','藥','園'] as const) {
    const path = new Path2D(letters[key])
    ctx.save()
    ctx.translate(14,11)
    for (const [color, width] of [['#ceb98a',8],['#351912',6],['#88381e',3]] as const) {
      ctx.strokeStyle = color
      ctx.lineWidth = width
      ctx.stroke(path)
      ctx.translate(0,-1)
    }
    ctx.restore()
    ctx.translate(0,128)
  }
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  const seal = new T.Mesh(new T.PlaneGeometry(.76,2.28),new T.MeshLambertMaterial({map,alphaTest:.35}))
  seal.rotation.y = -.48
  seal.position.set(9.43+.447*Math.sin(-.48),1.79,7.37+.447*Math.cos(-.48))
  parent.add(seal)
}

export function inscription(parent: T.Object3D, name: Plaque, y: number, z: number, w: number) {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 256
  const ink = canvas.getContext('2d')!
  const lacquer = ink.createLinearGradient(0, 0, 0, 256)
  lacquer.addColorStop(0, '#110e10')
  lacquer.addColorStop(.53, '#35201b')
  lacquer.addColorStop(1, '#191215')
  ink.fillStyle = lacquer
  ink.fillRect(0, 0, 1024, 256)
  for (let i = 0; i < 120; i++) {
    ink.fillStyle = i % 3 ? '#cd8a480d' : '#1008081a'
    ink.fillRect(0, 1 + i * 2.14, 1024, .65 + .35 * Math.sin(i))
  }
  ink.strokeStyle = '#8b5c31'
  ink.lineWidth = 12
  ink.strokeRect(8, 8, 1008, 240)
  ink.strokeStyle = '#ddb576'
  ink.lineWidth = 3
  ink.strokeRect(13, 13, 998, 230)
  ink.strokeRect(23, 23, 978, 210)
  const fret = new Path2D('M24 84 H40 V41 H83 V55 H56 V68 H97 V23 M23 63 H54 V23')
  for (const dx of [-1, 1]) for (const dy of [-1, 1]) {
    ink.save()
    ink.translate(dx === 1 ? 0 : 1024, dy === 1 ? 0 : 256)
    ink.scale(dx, dy)
    ink.stroke(fret)
    ink.restore()
  }
  ink.lineJoin = ink.lineCap = 'round'
  const foil = ink.createLinearGradient(0, 31, 0, 227)
  foil.addColorStop(0, '#db9c47')
  foil.addColorStop(.32, '#ffedb1')
  foil.addColorStop(.61, '#ebbc67')
  foil.addColorStop(.92, '#f7d78e')
  foil.addColorStop(1, '#b57937')
  const lettering = new Path2D()
  const keys = Array.from(name) as (keyof typeof letters)[]
  keys.forEach((key, i) => {
    const cx = 512 + (i - (keys.length - 1) / 2) * (keys.length === 3 ? 252 : 201)
    const centre = key === '黃' ? [120, 74] : key === '楓' ? [120, 197] : [50, 54]
    const transform = new DOMMatrix().translate(cx, 128).scale(1.72).translate(-centre[0], -centre[1])
    lettering.addPath(new Path2D(letters[key]), transform)
  })
  for (const [color, width, offset] of [['#100a09', 16, 4], ['#9c5f2b', 13, 2], [foil, 10, 0]] as const) {
    ink.save()
    ink.translate(0, offset)
    ink.lineWidth = width
    ink.strokeStyle = color
    ink.stroke(lettering)
    ink.restore()
  }
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  const sign = new T.Mesh(new T.PlaneGeometry(w, w / 4), new T.MeshBasicMaterial({ map }))
  sign.position.set(0, y, z)
  parent.add(sign)
}
