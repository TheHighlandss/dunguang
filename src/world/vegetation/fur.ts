import * as T from 'three'

const { smoothstep, lerp } = T.MathUtils

// One shared atlas. The first strip is neutral fur, followed by the two
// flank patterns. Spots follow the ribs as the skin stretches.
export function furMaterial() {
  const width = 512, height = 512
  const data = new Uint8Array(width * height * 4)
  let seed = 7407
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647
  const spots = new Float32Array(width * 192)
  for (let row = 0; row < 5; row++) {
    for (let j = 0; j < 15; j++) {
      if (random() < .21 || (row === 0 && j > 8)) continue
      const cx = 36 + j * 30 + 19 * random()
      const cy = 76 + row * 21 + random() * 13 + 8 * Math.sin(j * .43 + row * .3)
      const radius = 5 + 6 * random()
      for (let x = Math.floor(cx - 15); x < cx + 16; x++) {
        for (let y = Math.floor(cy - 11); y < cy + 11; y++) {
          const d = Math.hypot((x - cx) * .84, (y - cy) * 1.23)
          spots[x + y * width] = 1 - smoothstep(d, radius * .42, radius * 1.28)
        }
      }
    }
  }
  const strands = new Float32Array(width * height)
  for (let i = 0; i < 77000; i++) {
    const start = Math.floor(random() * strands.length), tone = random() - .5
    for (let j = 0; j < 8; j++) {
      const k = start + j + width * Math.floor(.31 * j)
      if (k < strands.length) strands[k] += tone * Math.sin(.4 * j)
    }
  }
  for (let i = 0; i < strands.length; i++) {
    const x = i % width, y = Math.floor(i / width)
    const f = .96 + strands[i] * .13 + random() * .07
    const v = (y - 128) % 192
    const spot = y < 128 ? 0 : spots[v * width + x]
    const chest = Math.max(1 - smoothstep(v, 20, 58), (1 - smoothstep(x, 30, 95)) * (1 - smoothstep(v, 92, 145)))
    const spine = smoothstep(v, 144, 190) * (1 - smoothstep(x, 335, 470))
    const pale = y >= 320
    const tone = .88 + .1 * Math.sin(v * .022) - .36 * spine
    const light = Math.max(chest, spot * .88)
    data[i*4] = Math.min(255, f * (y < 128 ? 247 : lerp((pale ? 229 : 175) * tone, 245, light)))
    data[i*4+1] = Math.min(255, f * (y < 128 ? 244 : lerp((pale ? 210 : 91) * tone, 218, light)))
    data[i*4+2] = Math.min(255, f * (y < 128 ? 239 : lerp((pale ? 180 : 49) * tone, 177, light)))
    data[i*4+3] = 255
  }
  const map = new T.DataTexture(data, width, height)
  map.colorSpace = T.SRGBColorSpace
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return new T.MeshLambertMaterial({ map, vertexColors: true })
}

// Elliptical sections in bind space. Mix the bone with its parent at
// flexing joints, so an entire animal including the eyes takes one draw.
type Ring = [x: number, y: number, z: number, width: number, radius: number,
  color: number, bone: T.Bone, weight?: number]
export class Hide {
  private readonly bones: T.Bone[] = []
  private readonly origin = new Map<T.Bone, T.Vector3>()
  private readonly positions: number[] = []
  private readonly indices: number[] = []
  private readonly colors: number[] = []
  private readonly uv: number[] = []
  private readonly joints: number[] = []
  private readonly weights: number[] = []
  readonly root = this.bone('body', null, 0, 0, 0)

  bone(name: string, parent: T.Bone | null, x: number, y: number, z: number) {
    const b = new T.Bone()
    b.name = name
    b.position.set(x, y, z)
    this.origin.set(b, b.position.clone())
    if (parent) {
      b.position.sub(this.origin.get(parent)!)
      parent.add(b)
    }
    this.bones.push(b)
    return b
  }

  loft(axis: 'y' | 'z', rings: Ring[], n = 12, flank = 0) {
    const first = this.positions.length / 3
    const reversed = axis === 'y' ? rings[0][1] < rings.at(-1)![1] : rings[0][2] > rings.at(-1)![2]
    const tint = new T.Color()
    for (let j = 0; j < rings.length; j++) {
      const [x,y,z,w,r,color,bone,weight = 1] = rings[j]
      const joint = this.bones.indexOf(bone)
      const parent = Math.max(0, this.bones.indexOf(bone.parent as T.Bone))
      tint.setHex(color)
      for (let i = 0; i < n; i++) {
        const a = 2 * Math.PI * i / n, u = Math.cos(a), v = Math.sin(a)
        const px = x + w * u, py = axis === 'y' ? y : y + r * v, pz = axis === 'y' ? z + r * v : z
        this.positions.push(px, py, pz)
        const occlusion = .89 + .11 * (axis === 'z' ? v : -v) + .025 * Math.cos(i * 7 + j * 11)
        this.colors.push(tint.r * occlusion, tint.g * occlusion, tint.b * occlusion)
        if (flank) this.uv.push(.5 + z * .81, .25 + (flank - 1) * .375 + .186 + .173 * v)
        else this.uv.push(.5 + pz * .36 + px * .47, .018 + .112 * py + px * .072)
        this.joints.push(joint, parent, 0, 0)
        this.weights.push(weight, 1 - weight, 0, 0)
        if (!j) continue
        const b = first + j * n + i, c = first + j * n + (i + 1) % n
        if (reversed) this.indices.push(b-n,b,c, b-n,c,c-n)
        else this.indices.push(b-n,c,b, b-n,c-n,c)
      }
    }
  }

  oval(bone: T.Bone, color: number, x: number, y: number, z: number,
    w: number, h: number, d: number, n = 10) {
    const sections: Ring[] = []
    for (let j = 0; j <= 6; j++) {
      const a = j * Math.PI / 6, r = Math.sin(a)
      sections.push([x, y - h * Math.cos(a), z, w * r, d * r, color, bone])
    }
    this.loft('y', sections, n)
  }

  bind(material: T.Material, radius: number) {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3))
    geo.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3))
    geo.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2))
    geo.setAttribute('skinIndex', new T.Uint16BufferAttribute(this.joints, 4))
    geo.setAttribute('skinWeight', new T.Float32BufferAttribute(this.weights, 4))
    geo.setIndex(this.indices)
    geo.computeVertexNormals()
    const mesh = new T.SkinnedMesh(geo, material)
    mesh.add(this.root)
    mesh.bind(new T.Skeleton(this.bones))
    mesh.boundingSphere = new T.Sphere(new T.Vector3(0, radius * .35, 0), radius)
    return mesh
  }
}
