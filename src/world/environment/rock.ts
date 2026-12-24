import * as T from 'three'

// Bake a periodic field of fractured rock once. The two closest joints
// define a chipped bevel. Each block gets a slightly different face angle.
export function fractureMap() {
  const size = 256, cells = 8
  const height = new Float32Array(size * size)
  const bytes = new Uint8ClampedArray(size * size * 4)
  let seed = 9183
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647
  const sites = Array.from({ length: cells * cells }, () => ({
    x: .12 + .76 * random(), y: .12 + .76 * random(),
    level: .44 + random() * .38, tilt: random() - .5,
  }))
  const wrap = (i: number) => (i + cells) % cells
  for (let k = 0; k < height.length; k++) {
    const x = (k % size) * cells / size, y = Math.floor(k / size) * cells / size
    const i = Math.floor(x), j = Math.floor(y)
    let near = Infinity, next = Infinity, plane = 0
    for (let v = j - 1; v <= j + 1; v++) {
      for (let u = i - 1; u <= i + 1; u++) {
        const site = sites[wrap(u) + cells * wrap(v)]
        const dx = x - u - site.x, dy = y - v - site.y
        const dist = dx * dx + dy * dy
        if (dist < near) {
          next = near
          near = dist
          plane = site.level + site.tilt * dx * .7
        } else if (dist < next) next = dist
      }
    }
    const gap = Math.sqrt(next) - Math.sqrt(near)
    const seam = T.MathUtils.smoothstep(gap, 0, .092)
    height[k] = plane * (.56 + .28 * T.MathUtils.smoothstep(gap, 0, .47) + .16 * seam)
    bytes[4 * k + 2] = seam * 255
    bytes[4 * k + 3] = height[k] * 255
  }
  const at = (x: number, y: number) => height[(x + size) % size + (y + size) % size * size]
  for (let k = 0; k < height.length; k++) {
    const x = k % size, y = Math.floor(k / size)
    bytes[4 * k] = 127.5 + (at(x - 1, y) - at(x + 1, y)) * 595
    bytes[4 * k + 1] = 127.5 + (at(x, y - 1) - at(x, y + 1)) * 595
  }
  const map = new T.DataTexture(new Uint8Array(bytes.buffer), size, size)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.generateMipmaps = true
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.needsUpdate = true
  return map
}
