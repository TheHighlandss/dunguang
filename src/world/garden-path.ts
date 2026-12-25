import { MathUtils } from 'three'

const { smoothstep } = MathUtils

// Local to the garden. Keep the path straight through the medicinal beds,
// then follow the hillside in two bends up to a broad grassy saddle.
export const gardenPathStart = 17.54
export const gardenPathEnd = 99
export function gardenPathX(z: number) {
  return 6 * smoothstep(z, 21, 37) - 17 * smoothstep(z, 37, 68) + 5 * smoothstep(z, 68, 86)
}

export function gardenPathWidth(z: number) {
  const bank = 3.35 + 1.85 * smoothstep(z, 20, 29) + .72 * Math.sin(.29 * z)
  const meadow = Math.sqrt(Math.max(0, 1 - ((z - 87) / 13) ** 2))
  return Math.max(bank, 16 * meadow) * (1 - .44 * smoothstep(z, 96, 100))
}

export function gardenPathRise(z: number) {
  return 3.6 * smoothstep(z, 25, 47) + 11 * smoothstep(z, 41, 72) + 10 * smoothstep(z, 63, 86)
}
