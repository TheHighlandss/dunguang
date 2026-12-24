import { Color, type Object3D } from 'three'

const disciple = {
  ink: 0x352c27, belt: 0x362d25, apron: 0x857047, lining: 0x645135, coat: 0xc1a259,
  lapel: 0x856136, tunic: 0xb99b53, sleeve: 0xf0d599, cuff: 0x4f3f35, mantle: 0x927446, collar: 0xf6edde,
}
export type Dye = keyof typeof disciple
const gift: Record<Dye, number> = {
  ink: 0x171822, belt: 0x251e21, apron: 0x314955, lining: 0x1b3b48, coat: 0x174456,
  lapel: 0x457783, tunic: 0x133748, sleeve: 0x143f50, cuff: 0x211e24, mantle: 0x9ab6cc, collar: 0xc3d0d6,
}

export const outfits = {
  disciple: { colors: disciple, wideSleeve: 0, scarf: 0, silverTrim: 0 },
  gift: { colors: gift, wideSleeve: 1, scarf: 1, silverTrim: 1 },
}
export type OutfitId = keyof typeof outfits
export function savedOutfit(robe: boolean): OutfitId {
  return robe ? 'gift' : 'disciple'
}

export type Piece = 'boots' | 'trousers' | 'skirt' | 'tunic' | 'belt' | 'sleeves' | 'outerSleeves' | 'mantle' | 'collar' | 'hairpin'
type Layers = Map<OutfitId | 'shared', Object3D[]>
const dye = (hex: number) => new Color(hex).convertLinearToSRGB()

// Each actor owns its uniforms. Shared cuts change dye and silhouette in place.
// A separately authored cut for a slot replaces only that slot's shared layers.
export class Wardrobe {
  private current: OutfitId = 'disciple'
  private layers = new Map<Piece, Layers>()
  private dyes = new Map<Dye, Color>()
  readonly trim = { value: outfits.disciple.silverTrim }
  readonly reward = { value: 0 }
  readonly scarf = { value: outfits.disciple.scarf }
  readonly wideSleeve = { value: outfits.disciple.wideSleeve }

  get outfit() { return this.current }

  colors(channel: Dye | number) {
    if (typeof channel === 'number') {
      const plain = { value: dye(channel) }
      return { cloth: plain, azure: plain }
    }
    let color = this.dyes.get(channel)
    if (!color) {
      color = dye(this.current === 'disciple' ? gift[channel] : outfits[this.current].colors[channel])
      this.dyes.set(channel, color)
    }
    return { cloth: { value: dye(disciple[channel]) }, azure: { value: color } }
  }

  add(slot: Piece, part: Object3D, outfit: OutfitId | 'shared' = 'shared') {
    let layers = this.layers.get(slot)
    if (!layers) {
      layers = new Map()
      this.layers.set(slot, layers)
    }
    let parts = layers.get(outfit)
    if (!parts) {
      parts = []
      layers.set(outfit, parts)
    }
    if (!part.name) part.name = slot
    parts.push(part)
    this.select(layers)
  }

  private select(layers: Layers) {
    const active = layers.get(this.current) ?? layers.get('shared')
    for (const parts of layers.values()) {
      for (const part of parts) part.visible = parts === active
    }
  }

  wear(id: OutfitId) {
    if (this.current === id) return
    if (!Object.hasOwn(outfits, id)) throw new Error('未注册的服装 ' + id)
    const outfit = outfits[id]
    if (id !== 'disciple') {
      for (const [channel, color] of this.dyes) color.setHex(outfit.colors[channel]).convertLinearToSRGB()
    }
    this.wideSleeve.value = outfit.wideSleeve
    this.scarf.value = outfit.scarf
    this.trim.value = outfit.silverTrim
    this.reward.value = id === 'disciple' ? 0 : 1
    this.current = id
    for (const layers of this.layers.values()) this.select(layers)
  }
}
