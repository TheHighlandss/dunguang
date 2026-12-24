import { Color, type Object3D } from 'three'

const disciple = {
  ink: 0x372823, belt: 0x35272a, apron: 0x764927, lining: 0xae742e, coat: 0xe4a438,
  lapel: 0x985723, tunic: 0xd69734, sleeve: 0xffcf68, cuff: 0x845329, mantle: 0x624332, collar: 0xffefd4,
}
type Dye = keyof typeof disciple
const gift: Record<Dye, number> = {
  ink: 0x10252b, belt: 0x181d29, apron: 0xe7ece2, lining: 0x92bdbc, coat: 0x138784,
  lapel: 0x409991, tunic: 0x117775, sleeve: 0x2ca49d, cuff: 0x6dc1b9, mantle: 0xe1f1ff, collar: 0xecfeff,
}

export const outfits = {
  disciple: { colors: disciple, wideSleeve: 0, scarf: 0, silverTrim: 0 },
  gift: { colors: gift, wideSleeve: 1, scarf: 1, silverTrim: 1 },
}
export type OutfitId = keyof typeof outfits
export function savedOutfit(robe: boolean): OutfitId {
  return robe ? 'gift' : 'disciple'
}

type Piece = 'boots' | 'trousers' | 'skirt' | 'tunic' | 'belt' | 'sleeves' | 'mantle' | 'collar'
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
