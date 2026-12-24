import * as T from 'three'
import { ferryPose, sections } from './ferry.ts'

interface ShipTools {
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: number, angle?: number): void
  paint(geo: T.BufferGeometry, color: number): void
  line(points: T.Vector3[], radius: number, color: number): void
  roof(x: number, y: number, z: number, w: number, d: number, h: number, straw?: boolean): void
  finish(): T.Mesh
}

// Built in the ship's own frame. The keel, planking, cabin and rigging
// are merged into one rigid mesh, with separate wind-driven cloth and lights.
export function makeAirship({ box, paint, line, roof, finish }: ShipTools, time: T.IUniform<number>, silkMap: T.Texture) {
  const wood = 0x613223,
    dark = 0x302023,
    gold = 0xe5ab50,
    jade = 0x237074,
    bronze = 0xab6634
  function orb(x: number, y: number, z: number, r: number, color: number, h = r) {
    paint(
      new T.SphereGeometry(r, 10, 8)
        .scale(1, h / r, 1)
        .translate(x, y, z)
        .toNonIndexed(),
      color
    )
  }
  const cord = (points: number[][], r = 0.035, c = dark) =>
    line(
      points.map((p) => new T.Vector3(...p)),
      r,
      c
    )
  // A strip between successive longitudinal strakes.
  function contour([x, w, rise]: number[], s: number, f: number, height: number) {
    return [x * (1 + 0.034 * Math.min(0, height)), rise + height, w * s * f]
  }
  function strake(s: number, a: number[], b: number[], color: number) {
    const vertices = []
    for (let i = 1; i < sections.length; i++) {
      const u = sections[i - 1],
        v = sections[i]
      const p = contour(u, s, a[0], a[1]),
        q = contour(v, s, a[0], a[1]),
        r = contour(v, s, b[0], b[1]),
        t = contour(u, s, b[0], b[1])
      vertices.push(...p, ...q, ...t, ...q, ...r, ...t)
      if (i === 1 || i === sections.length - 1) {
        const [j, k] = i === 1 ? [p, t] : [q, r]
        vertices.push(...j, ...k, j[0], j[1], 0, ...k, k[0], k[1], 0, j[0], j[1], 0)
      }
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
    g.computeVertexNormals()
    paint(g, color)
  }
  const belts = [
    [0, -5.8, bronze],
    [0.26, -5.42, dark],
    [0.36, -5.23, gold],
    [0.42, -4.99, jade],
    [0.59, -4.36, dark],
    [0.68, -4.05, gold],
    [0.7, -3.94, wood],
    [0.81, -3.32, bronze],
    [0.84, -3.17, dark],
    [0.94, -2.4, jade],
    [0.96, -2.25, gold],
    [0.965, -2.06, wood],
    [0.995, -1.38, 0x824127],
    [1, -0.66, dark],
    [1.013, -0.45, gold],
    [1.018, -0.23, wood],
    [1, 0, 0x9e6039],
    [0, 0],
  ]
  for (const s of [-1, 1]) {
    for (let j = 1; j < belts.length; j++) strake(s, belts[j - 1], belts[j], belts[j - 1][2])
    for (const [x, w, y] of sections.slice(1, -1)) {
      cord(
        [
          [x, y - 0.2, s * w],
          [x * 0.921, y - 2.34, s * w * 0.976],
          [x * 0.858, y - 4.1, s * w * 0.687],
          [x * 0.819, y - 5.23, s * w * 0.38],
        ],
        0.071,
        bronze
      )
    }
    // Deck guard rails, brackets and hanging silk lanterns.
    for (let i = 1; i < sections.length; i++) {
      const [x, w, h] = sections[i - 1],
        [u, v, k] = sections[i]
      if (x === -6) continue
      for (const y of [0.33, 0.96]) {
        cord(
          [
            [x, h + y, s * w],
            [(x + u) / 2, (h + k) / 2 + y, (s * (w + v)) / 2],
            [u, k + y, s * v],
          ],
          y > 0.5 ? 0.079 : 0.055,
          y > 0.5 ? gold : wood
        )
      }
      const n = Math.ceil((u - x) / 1.5)
      for (let j = 0; j < n; j++) {
        const t = j / n,
          px = x + (u - x) * t,
          py = h + (k - h) * t,
          pz = s * (w + (v - w) * t)
        box(px, py + 0.56, pz, 0.14, 1.18, 0.14, wood)
        orb(px, py + 1.15, pz, 0.117, gold)
      }
      if (i % 2 === 0) {
        box(x, h - 0.34, s * (w + 0.48), 0.17, 0.22, 1.12, gold)
        box(x, h - 1.12, s * (w + 1), 0.058, 1.53, 0.058, dark)
        orb(x, h - 2.02, s * (w + 1), 0.36, 0xf28c37, 0.53)
        for (const d of [-0.45, 0.45]) box(x, h - 2.02 + d, s * (w + 1), 0.38, 0.105, 0.38, gold)
        box(x, h - 2.9, s * (w + 1), 0.06, 0.84, 0.06, 0xc53419)
      }
    }
    // A carved upswept bow and a smaller countercurve at the stern.
    for (let j = 0; j < 3; j++) {
      cord(
        [
          [12, -2 + j * 0.39, 5 * s],
          [19, 0.37 + j * 0.36, 4.1 * s],
          [25, 3.2 + j * 0.34, 1.32 * s],
          [28 + j * 0.53, 6.8 + j * 0.21, s * 0.46],
          [29.2 + j * 0.85, 8.7 - j * 0.22, s * 0.21],
        ],
        0.24 - j * 0.043,
        j === 1 ? jade : gold
      )
      cord(
        [
          [-13, -1.95 + j * 0.43, s * 5.47],
          [-20, 0.43 + j * 0.54, s * 4.14],
          [-25, 3.46 + j * 0.52, s * 2.92],
          [-26.4 - j * 0.69, 6.86, s * 2.56],
        ],
        0.156,
        j === 1 ? jade : gold
      )
    }
    for (let i = 0; i < 5; i++) {
      const x = 13 - i * 5.3
      cord(
        [
          [x, -1.55, 5.84 * s],
          [x - 2.4, -0.7, 6.15 * s],
          [x - 4.9, -1.52, 6.1 * s],
        ],
        0.063,
        gold
      )
      orb(x - 2.4, -1.09, 6.09 * s, 0.23, 0xa5f7db)
    }
    for (const x of [-13, -8, -3, 2, 7, 12]) {
      cord(
        [
          [x, -3.8, 4 * s],
          [x - 1, -5.12, 3.5 * s],
          [x - 3.1, -6.14, 2.56 * s],
        ],
        0.154,
        gold
      )
    }
  }
  // Lacquered two-storey stern pavilion.
  for (const [y, w, d, h] of [
    [0.28, 11.6, 7.55, 3.5],
    [5.69, 8.14, 5.6, 2.88],
  ]) {
    const x = -13.55
    box(x, y + 0.14, 0, w + 0.85, 0.44, d + 0.78, wood)
    box(x, y + h * 0.5, 0, w - 0.56, h, d - 0.54, 0x9b4921)
    for (const s of [-1, 1]) {
      for (let j = 0; j <= 7; j++) {
        const px = x + w * (j / 7 - 0.5)
        box(px, y + h * 0.52, d * 0.5 * s, 0.18, h, 0.24, wood)
        box(px, y + h - 0.27, d * 0.5 * s, 0.31, 0.26, 0.37, gold)
        if (j < 7) {
          box(px + w / 14, y + h * 0.52, (d * 0.5 - 0.22) * s, w / 7 - 0.17, h * 0.59, 0.09, 0xffc971)
          for (let k = 1; k <= 3; k++)
            box(px + (w * k) / 28, y + h * 0.52, (d * 0.5 - 0.15) * s, 0.055, h * 0.6, 0.055, wood)
        }
      }
      for (const k of [-1, 0, 1]) box(x, y + h * (0.53 + k * 0.16), (d * 0.5 - 0.11) * s, w, 0.08, 0.08, wood)
      for (let j = -2; j <= 2; j++) box(x + w * 0.5 * s, y + h * 0.5, d * 0.192 * j, 0.2, h, 0.2, wood)
    }
    box(x, y + h - 0.15, 0, w + 0.94, 0.34, d + 0.92, wood)
    box(x, y + h + 0.065, 0, w + 1.18, 0.13, d + 1.17, gold)
    roof(x, y + h + 0.18, 0, w + 3.3, d + 3.14, 2.51)
  }
  for (const s of [-1, 1]) {
    // Fine bronze scrolls following the sheer of the hull.
    for (let j = -3; j <= 2; j++) {
      const x = j * 3.8 + 0.9
      const points = []
      for (let i = 0; i < 30; i++) {
        const t = i / 29,
          angle = t * 8.1
        const u = x + 0.99 * (1 - t) * Math.cos(angle)
        const z = 6 - Math.max(u - 4, 0) * 0.076 - Math.max(-u - 6, 0) * 0.063
        points.push([u, -2.93 + 0.46 * (1 - t) * Math.sin(angle), s * (z * 0.936)])
      }
      cord(points, 0.037, gold)
    }
    for (const x of [7.1, 19.1]) {
      const y = x > 10 ? 1.57 : 0,
        z = x > 10 ? 2.7 : 4.3
      box(x, y + 1.94, s * z, 0.13, 4.28, 0.13, wood)
      box(x, y + 3.66, s * z, 1.8, 0.16, 0.18, bronze)
      orb(x, y + 4.1, s * z, 0.21, gold, 0.36)
      for (const dx of [-0.71, 0.71]) {
        orb(x + dx, y + 2.99, s * z, 0.235, 0xcb411b, 0.39)
        for (const end of [-1, 1]) {
          orb(x + dx, y + 2.99 + end * 0.331, s * z, 0.149, gold, 0.056)
          orb(x + dx, y + 2.99 + end * 0.238, s * z, 0.189, bronze, 0.035)
        }
        box(x + dx, y + 2.34, s * z, 0.05, 0.61, 0.06, 0xc02c17)
        box(x + dx, y + 3.5, s * z, 0.046, 0.35, 0.046, wood)
      }
    }
  }
  const masts = [
    [0.35, 25.8, 8.25],
    [14.5, 17.8, 5.07],
  ]
  for (const [x, h] of masts) {
    box(x, h / 2, 0, 0.33, h, 0.33, wood)
    for (const y of [0.63, 0.78, 1.76, 2.32, 2.44]) box(x, y, 0, 0.394, 0.065, 0.394, bronze)
    box(x, 0.32, 0, 0.69, 0.6, 0.69, dark)
    for (let k = 1; k <= 5; k++) box(x, (h * k) / 5, 0, 0.46, 0.26, 0.46, gold)
    orb(x, h + 0.45, 0, 0.31, gold, 0.61)
    for (const s of [-1, 1]) {
      for (const end of [
        [x - 6, 0.95, s * 5.5],
        [x + 6, 1.42, s * 3.2],
      ]) {
        cord([[x, h - 0.24, 0], [(x + end[0]) / 2, (h + end[1]) / 2 - 1, s * 2.12], end])
      }
    }
  }
  cord([
    [-24, 4.28, 0],
    [-12, 12.77, 0],
    [0.35, 25.6, 0],
    [7.3, 20, 0],
    [14.5, 17.7, 0],
    [23, 9.22, 0],
    [28, 7.2, 0],
  ])
  const ship = finish()
  ferryPose(0, ship)
  ship.castShadow = false

  // Battened sails belly out between ribs. The tips of the pennants move
  // farther than the sewn edge, with a travelling wave along the fabric.
  const positions = [],
    uv = [],
    indices = [],
    flags = []
  for (const [x, h, w] of masts) {
    for (const flag of [0, 1]) {
      const count = flag ? 30 : 20,
        rows = flag ? 4 : 48
      for (let j = 0; j <= rows; j++) {
        const t = j / rows
        for (let i = 0; i <= count; i++) {
          const u = i / count,
            a = u * 2 - 1,
            n = positions.length / 3
          const f = 0.75 + 0.31 * Math.sin(t * Math.PI) - 0.27 * t
          if (flag)
            positions.push(
              x - u * (8.7 + 1.3 * Math.abs(2 * t - 1)),
              h - 0.29 - (1 - t) * (1.1 - 0.83 * u),
              0.15
            )
          else
            positions.push(
              x + w * a * f - 0.17 * w * t,
              h * (0.19 + 0.73 * t) - a * 1.29 + 1.21 * a * a * (1 - t),
              0.21 + 0.105 * w * a + (1 - a * a) * 1.45
            )
          flags.push(flag)
          uv.push(u, t)
          if (i && j) indices.push(n - count - 2, n - count - 1, n, n - count - 2, n, n - 1)
        }
      }
    }
  }
  const g = new T.BufferGeometry()
  g.setIndex(indices)
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setAttribute('pennant', new T.Float32BufferAttribute(flags, 1))
  const sails = new T.Mesh(
    g,
    new T.ShaderMaterial({
      uniforms: { time, silkMap: { value: silkMap } },
      side: T.DoubleSide,
      vertexShader: `
      uniform float time;
      attribute float pennant;
      varying vec2 v;
      varying float flag,shade;
      void main(){
        v=uv; flag=pennant;
        vec3 p=position;
        float wave=uv.x*9.-time*4.+position.x*.16;
        float batten=sin(uv.y*8.*3.14159);
        if(flag>.5){
          p.z+=.97*uv.x*sin(wave);p.y+=uv.x*(.54*sin(wave*.9)+.26*sin(1.8*wave));
        }else p.z+=batten*batten*(.34+.091*sin(time*2.+v.x*3.));
        shade=.93+.073*sin(uv.y*50.26)+.12*sin(uv.x*3.14)+.028*sin(uv.x*116.);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
      fragmentShader: `
      varying vec2 v;
      varying float flag,shade;
      uniform sampler2D silkMap;
      void main(){
        vec2 d=abs(v-.5);
        vec2 face=gl_FrontFacing?v:vec2(1.-v.x,v.y);
        vec3 silk=texture2D(silkMap,face).rgb;
        float rib=abs(fract(v.y*8.+.5)-.5);
        silk*=.64+.36*smoothstep(.0,.15,rib);
        if(max(d.x,d.y)>.489||rib<.026)silk=vec3(.31,.15,.074);
        if(flag>.5)silk=d.y>.38?vec3(.98,.64,.26):vec3(.79,.155,.065);
        gl_FragColor=vec4(silk*shade,1.);
      }`,
    })
  )
  ship.add(sails)
  const glow = new T.Mesh(
    new T.PlaneGeometry(52, 9),
    new T.ShaderMaterial({
      uniforms: { time },
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      side: T.DoubleSide,
      vertexShader: `varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `
      uniform float time;varying vec2 v;
      void main(){
        float x=abs(v.x-.5)*2.,y=v.y-.48-.78*x*x*x;
        float intensity=(.26+.04*cos(v.x*51.+time*2.))*exp(-abs(y)*8.)+.59*exp(-abs(y)*96.);
        gl_FragColor=vec4(.31,.91,1.,intensity*(1.-smoothstep(.52,.96,x)));
      }`,
    })
  )
  glow.position.y = -5.82
  ship.add(glow)
  return (t: number) => ferryPose(t, ship)
}

// A single brush painting printed on both sails. The ribs, wind and folds
// are evaluated on the actual sail mesh rather than baked into the image.
export function paintedSilk() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1024
  const ink = canvas.getContext('2d')!
  const color = ink.createLinearGradient(0, 0, 0, 1024)
  color.addColorStop(0, '#d69c5b')
  color.addColorStop(0.31, '#ffedbf')
  color.addColorStop(0.68, '#ead19d')
  color.addColorStop(1, '#cf8f41')
  ink.fillStyle = color
  ink.fillRect(0, 0, 1024, 1024)
  let seed = 574
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const circle = (x: number, y: number, r: number) => {
    ink.beginPath()
    ink.arc(x, y, r, 0, Math.PI * 2)
  }
  ink.fillStyle = '#b54223'
  circle(602, 330, 154)
  ink.fill()
  ink.strokeStyle = '#a44d24'
  for (const r of [163, 172]) {
    circle(602, 330, r)
    ink.lineWidth = 2
    ink.stroke()
  }
  for (let j = 0; j < 3; j++) {
    ink.beginPath()
    ink.moveTo(0, 1024)
    for (let x = 0; x <= 1024; x += 3) {
      const t = x * 0.015 + j * 4
      ink.lineTo(
        x,
        754 + 92 * j - 74 * Math.cos(t * 0.4) - 44 * Math.sin(t) - 18 * Math.sin(t * 3.4) - rand() * 16
      )
    }
    ink.lineTo(1024, 1024)
    ink.fillStyle = ['#b79b6f9c', '#866f49a1', '#483d34bb'][j]
    ink.fill()
  }
  // The crest sits high above the crane. Turn the UV on the reverse
  // face of the cloth so the seal reads correctly from either pier.
  ink.fillStyle = '#fff1c4'
  ink.textAlign = 'center'
  ink.textBaseline = 'middle'
  ink.font = 'bold 221px STKaiti, KaiTi, "Kaiti SC", serif'
  ink.fillText('枫', 602, 338)
  // A long-necked crane gliding in front of the sun, with ink-tipped feathers.
  const stroke = (d: string, c: string) => {
    ink.fillStyle = c
    ink.fill(new Path2D(d))
  }
  const black = '#382f28'
  stroke('M462 542 Q390 479 366 375 Q351 312 203 203 Q278 311 286 383 Q307 504 410 582Z', '#67513e')
  stroke(
    'M321 627 Q462 503 547 507 C665 510 685 415 749 430 Q788 434 810 456 C696 406 710 560 533 578 Q443 573 321 627Z',
    black
  )
  stroke('M427 551 Q520 509 576 522 Q674 508 700 462 Q673 533 544 561 Q487 556 427 551', '#f4e4c1')
  stroke('M765 437 L908 422 L782 448Z', black)
  stroke('M338 605 L104 746 L361 619Z', black)
  stroke('M382 600 L210 758 L398 606Z', black)
  for (let i = 0; i < 11; i++) {
    const x = 103 + i * 15,
      y = 355 + 24 * i - 1.3 * i * i
    stroke(
      'M473 545 Q315 ' +
        (420 + i * 12) +
        ' ' +
        x +
        ' ' +
        y +
        ' Q' +
        (244 + i * 4) +
        ' ' +
        (533 + i * 7) +
        ' 425 586Z',
      i % 2 ? '#342b27' : '#48382a'
    )
  }
  stroke('M464 552 C413 456 290 388 182 395 Q318 428 345 480 Q388 559 464 552Z', '#efe0c5')
  ink.strokeStyle = '#fff2bfad'
  for (let i = 0; i < 80; i++) {
    const x = rand() * 1024,
      y = rand() * 800 + 99
    ink.lineWidth = rand() * 5
    ink.beginPath()
    ink.moveTo(x, y)
    ink.lineTo(x + 12 + rand() * 202, y)
    ink.stroke()
  }
  for (let i = 0; i < 5400; i++) {
    ink.fillStyle = rand() > 0.5 ? '#46220c14' : '#ffffd823'
    ink.fillRect(rand() * 1024, rand() * 1024, rand() * 2, rand() * 46)
  }
  for (const d of [19, 35, 42]) {
    ink.lineWidth = d === 19 ? 19 : 3
    ink.strokeStyle = d === 19 ? '#863e20' : '#ac6729'
    ink.strokeRect(d, d, 1024 - 2 * d, 1024 - 2 * d)
  }
  return new T.CanvasTexture(canvas)
}
