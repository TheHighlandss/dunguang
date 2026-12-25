import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import traveler from '../assets/traveler.glb?url'
import qingyi from '../assets/qingyi.glb?url'
import grove from '../assets/grove.glb?url'
import heads from '../assets/faces.glb?url'
import { portraitMesh } from '../character/portraits.ts'
import rock from '../assets/rock_face_03_diff_1k.jpg'
import normal from '../assets/rock_face_03_nor_gl_1k.jpg'
import sky from '../assets/kloofendal_48d_partly_cloudy_puresky_2k.hdr?url'

// Vite emits cacheable URLs. The offline bundler embeds the same files
// as byte arrays, so file:// never needs to fetch a relative URL.
type Source = string | Uint8Array<ArrayBuffer>

async function readAssets(sources: Source[], report: (fraction: number) => void) {
  const loader = new T.FileLoader().setResponseType('arraybuffer')
  const progress = sources.map(() => 0)
  function loaded(index: number, fraction: number) {
    progress[index] = fraction
    report(progress.reduce((sum, part) => sum + part, 0) / sources.length)
  }
  return Promise.all(sources.map(async (source, index) => {
    if (typeof source !== 'string') return source.buffer
    const data = await loader.loadAsync(source, (event) => {
      // A compressed response can report a smaller Content-Length than the
      // decoded data. Only a completed request earns the last percent.
      loaded(index, event.total ? Math.min(0.99, event.loaded / event.total) : 0)
    })
    if (!(data instanceof ArrayBuffer)) throw new Error('无法读取资源 ' + source)
    loaded(index, 1)
    return data
  }))
}

async function jpeg(data: ArrayBuffer) {
  const url = URL.createObjectURL(new Blob([data], { type: 'image/jpeg' }))
  try {
    return await new T.TextureLoader().loadAsync(url)
  } finally {
    URL.revokeObjectURL(url)
  }
}

interface LoadingScreen {
  download(fraction: number): void
  stage(value: number, text: string): Promise<void>
}

export async function loadValleyAssets(loading: LoadingScreen) {
  const [hero, silk, trees, faces, diffuse, normalMap, hdr] = await readAssets(
    [traveler, qingyi, grove, heads, rock, normal, sky],
    loading.download
  )
  await loading.stage(88, '正在载入人物与林木')
  const gltf = new GLTFLoader()
  const [person, garment, forest, portraits, stone, crevices] = await Promise.all([
    gltf.parseAsync(hero, ''),
    gltf.parseAsync(silk, ''),
    gltf.parseAsync(trees, ''),
    gltf.parseAsync(faces, ''),
    jpeg(diffuse),
    jpeg(normalMap),
  ])
  const skirt = garment.scene.getObjectByName('Qingyi')
  if (!(skirt instanceof T.Mesh) || !skirt.geometry.attributes.normal ||
      !skirt.geometry.attributes.color || !skirt.geometry.attributes.uv)
    throw new Error('青衣模型缺少裁片或织物数据')
  for (const texture of [stone, crevices]) {
    texture.wrapS = texture.wrapT = T.RepeatWrapping
    texture.anisotropy = 4
  }
  const data = new HDRLoader().parse(hdr)
  const skyMap = new T.DataTexture(data.data, data.width, data.height, T.RGBAFormat, data.type)
  skyMap.mapping = T.EquirectangularReflectionMapping
  skyMap.wrapS = T.RepeatWrapping
  skyMap.magFilter = skyMap.minFilter = T.LinearFilter
  skyMap.needsUpdate = true
  return { person: person.scene, skirt: skirt.geometry as T.BufferGeometry, trees: forest.scene, stone, crevices, skyMap,
    heroHead: portraitMesh(portraits.scene, 'Traveler'), chenHead: portraitMesh(portraits.scene, 'Chen') }
}

export type ValleyAssets = Awaited<ReturnType<typeof loadValleyAssets>>
