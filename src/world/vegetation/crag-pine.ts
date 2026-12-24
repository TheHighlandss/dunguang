import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Wind-pruned pines have long exposed limbs and shelves of needles. Both
// the atlas and the close meshes are made from this same one-metre model.
export function cragPine(source: T.Object3D) {
  let seed = 3629
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647
  const wood: T.BufferGeometry[] = []
  const needles: T.BufferGeometry[] = []
  const point = (x: number, y: number, z: number) => new T.Vector3(x, y, z)
  function limb(path: T.Vector3[], radius: number, tip: number) {
    const curve = new T.CatmullRomCurve3(path)
    const tube = new T.TubeGeometry(curve, path.length * 2, radius, radius > .02 ? 8 : 5)
    const { position, uv, normal } = tube.attributes
    const shade = new Float32Array(position.count)
    for (let i = 0; i < position.count; i++) {
      const v = new T.Vector3().fromBufferAttribute(position, i)
      const n = new T.Vector3().fromBufferAttribute(normal, i)
      v.addScaledVector(n, (tip - radius) * uv.getX(i))
      position.setXYZ(i, v.x, v.y, v.z)
      shade[i] = .84 + .32 * n.y
      uv.setXY(i, uv.getY(i), uv.getX(i) * 2)
    }
    tube.deleteAttribute('normal')
    tube.setAttribute('_exposure', new T.BufferAttribute(shade, 1))
    wood.push(tube)
    return curve
  }
  function spray(end: T.Vector3, radius: number) {
    for (let i = 0; i < 24; i++) {
      const angle = i * 2.4, r = Math.sqrt(random()) * radius
      const size = radius * (.64 + .59 * random())
      const y = .043 * (1 - r / radius) + .04 * random()
      const tuft = new T.PlaneGeometry(size, size * .78)
      tuft.rotateZ(random() - .5).rotateX(-.88 + 1.5 * random()).rotateY(angle)
      tuft.translate(end.x + r * Math.cos(angle), end.y + y, end.z + r * Math.sin(angle))
      const shade = .66 + .32 * random() + 4.2 * y
      tuft.setAttribute('_exposure', new T.Float32BufferAttribute([shade, shade, .69 * shade, .69 * shade], 1))
      needles.push(tuft.deleteAttribute('normal'))
    }
  }
  const trunk = limb([
    point(0,0,0), point(-.046,.23,.01), point(.062,.49,.018),
    point(.041,.68,-.028), point(.133,.81,-.04), point(.14,.89,.02),
  ], .032, .005)
  spray(trunk.getPointAt(1), .158)
  for (let i = 0; i < 10; i++) {
    const base = trunk.getPointAt(.3 + .058 * i)
    const a = 2.4 * i + .37, span = .36 - i * .015 + .052 * random()
    const branch = (t: number, y: number, angle = a) =>
      base.clone().add(point(t * span * Math.cos(angle), y, t * span * Math.sin(angle)))
    const elbow = branch(.61, .04)
    const end = branch(1, .093 + .032 * random())
    const fork = branch(.82, .12, a + .51)
    limb([base, branch(.29,.055), elbow, end], .014, .002)
    limb([elbow, fork], .008, .002)
    spray(end, .115)
    spray(fork, .087)
  }
  const tree = new T.Group()
  source.traverse(node => {
    if (!(node instanceof T.Mesh)) return
    const parts = node.material.name === 'bark' ? wood : needles
    tree.add(new T.Mesh(mergeGeometries(parts), node.material))
  })
  return tree
}
