import {
  Bone, Group, Matrix4, Quaternion, Skeleton, SkinnedMesh, Vector3,
  type BufferGeometry, type Material, type Object3D,
} from 'three'

// Names on the left describe the animation contract, independent of the
// artist's bone names or the order of joints in the glTF skin.
const travelerBones = {
  Hips: 'Hips', LowerSpine: 'Spine02', UpperSpine: 'Spine01', Chest: 'Spine', Neck: 'neck', Head: 'Head',
  LeftArm: 'LeftArm', LeftForeArm: 'LeftForeArm', LeftHand: 'LeftHand',
  RightArm: 'RightArm', RightForeArm: 'RightForeArm', RightHand: 'RightHand',
  LeftUpLeg: 'LeftUpLeg', LeftLeg: 'LeftLeg', LeftFoot: 'LeftFoot', LeftToeBase: 'LeftToeBase',
  RightUpLeg: 'RightUpLeg', RightLeg: 'RightLeg', RightFoot: 'RightFoot', RightToeBase: 'RightToeBase',
}
export type JointName = keyof typeof travelerBones
const jointNames = Object.keys(travelerBones) as JointName[]

export interface Portrait {
  eye: { x: number, y: number, z: number }
  position: [number, number, number]
  scale: [number, number, number]
  blink: { period: number, offset: number, duration: number }
}

export const chenPortrait: Portrait = {
  eye: { x: .0328, y: .00468, z: .0881 },
  position: [0, .112, .011], scale: [.905, .9, .905],
  blink: { period: 4.28, offset: 2.7, duration: 0.107 },
}

export interface BodyProfile {
  bones: Record<JointName, string>
  position: [number, number, number]
  yaw: number
  scale: number
  headCut: number
  portrait: Portrait
}

export const traveler: BodyProfile = {
  bones: travelerBones,
  position: [-0.008, 0.036, -0.04],
  yaw: Math.PI,
  scale: 1,
  headCut: 1.568,
  portrait: {
    eye: { x: .0328, y: .00468, z: .0881 },
    position: [-.006, 1.69, -.019], scale: [.985, .987, .987],
    blink: { period: 4.56, offset: 2.05, duration: 0.114 },
  },
}

const chains: JointName[][] = [
  ['Hips', 'LowerSpine', 'UpperSpine', 'Chest', 'Neck', 'Head'],
  ['Chest', 'LeftArm', 'LeftForeArm', 'LeftHand'],
  ['Chest', 'RightArm', 'RightForeArm', 'RightHand'],
  ['Hips', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase'],
  ['Hips', 'RightUpLeg', 'RightLeg', 'RightFoot', 'RightToeBase'],
]

function resolveSkin(person: Object3D, profile: BodyProfile) {
  const skins: SkinnedMesh[] = []
  person.traverse(node => {
    if (node instanceof SkinnedMesh) skins.push(node)
  })
  if (!skins.length) throw new Error('人物模型缺少蒙皮网格')
  const bones = skins[0].skeleton.bones
  for (const skin of skins) {
    const other = skin.skeleton.bones
    if (other.length !== bones.length || other.some((bone, i) => bone !== bones[i])) {
      throw new Error('人物模型的身体网格需要共用一套骨骼')
    }
  }
  const slots = {} as Record<JointName, Bone>
  const used = new Set<Bone>()
  for (const key of jointNames) {
    const name = profile.bones[key]
    const matches = bones.filter(bone => bone.name === name)
    if (!matches.length) throw new Error('人物模型缺少骨骼 ' + key + ' (' + name + ')')
    if (matches.length > 1 || used.has(matches[0])) throw new Error('人物模型骨骼重复 ' + name)
    slots[key] = matches[0]
    used.add(matches[0])
  }
  for (const chain of chains) {
    for (let i = 1; i < chain.length; i++) {
      let parent = slots[chain[i]].parent
      while (parent && parent !== slots[chain[i - 1]]) parent = parent.parent
      if (!parent) throw new Error('人物模型骨骼层级不匹配 ' + chain[i - 1] + ' → ' + chain[i])
    }
  }
  return { skins, slots }
}

// Trim only this instance. GLTF clones may share the original body geometry.
function fitPortrait(skin: SkinnedMesh, height: number) {
  const geo = skin.geometry
  const p = new Vector3()
  const visible = Array.from({ length: geo.attributes.position.count }, (_, i) =>
    skin.getVertexPosition(i, p).applyMatrix4(skin.matrixWorld).y < height)
  const triangles = []
  const count = geo.index?.count ?? visible.length
  for (let i = 0; i < count; i += 3) {
    const a = geo.index?.getX(i) ?? i
    const b = geo.index?.getX(i + 1) ?? i + 1
    const c = geo.index?.getX(i + 2) ?? i + 2
    if (visible[a] && visible[b] && visible[c]) triangles.push(a, b, c)
  }
  if (triangles.length !== count) skin.geometry = geo.clone().setIndex(triangles)
}

function bindJoint(bone: Bone, index: number) {
  const parent = bone.parent!.getWorldQuaternion(new Quaternion())
  return {
    bone, index, parent,
    origin: bone.getWorldPosition(new Vector3()),
    inv: parent.clone().invert(),
    bind: bone.quaternion.clone(),
    delta: new Quaternion(),
  }
}

// Assemble in metres, +Y up, facing -Z, before placing the actor in the valley.
export function bindHumanoid(body: Group, person: Object3D, profile = traveler) {
  const { skins, slots } = resolveSkin(person, profile)
  if (!Number.isFinite(profile.scale) || profile.scale <= 0) throw new Error('人物比例必须为正数')
  person.rotation.y = profile.yaw
  person.position.set(...profile.position)
  person.scale.setScalar(profile.scale)
  body.add(person)
  body.updateMatrixWorld(true)
  // The GLB keeps its own skin. Clothing uses one canonical joint order even
  // when the source file reorders its bones or contains extra helper joints.
  const skeleton = new Skeleton(jointNames.map(name => slots[name]))
  const joints = {} as Record<JointName, ReturnType<typeof bindJoint>>
  for (const [index, name] of jointNames.entries()) joints[name] = bindJoint(slots[name], index)
  for (const skin of skins) {
    skin.frustumCulled = false
    fitPortrait(skin, profile.headCut)
  }

  // Slots hold rigid parts authored in the same rest space as the clothing.
  function mount(key: JointName, part: Object3D) {
    joints[key].bone.attach(part)
  }
  function skinPart(geometry: BufferGeometry, material: Material | Material[]) {
    const mesh = new SkinnedMesh(geometry, material)
    mesh.bind(skeleton, new Matrix4())
    mesh.frustumCulled = false
    body.add(mesh)
    return mesh
  }
  // An imported garment must be authored for this body in the same rest pose.
  // Remap indexed weights once, keeping the source asset reusable by other actors.
  function importPart(source: SkinnedMesh, names = profile.bones) {
    const indices = source.geometry.getAttribute('skinIndex')
    const weights = source.geometry.getAttribute('skinWeight')
    if (!indices || !weights || indices.itemSize !== 4 || weights.itemSize !== 4 ||
        indices.count !== weights.count || indices.count !== source.geometry.attributes.position.count) {
      throw new Error('服装需要每顶点四个骨骼索引和权重')
    }
    const order = source.skeleton.bones.map(bone => jointNames.findIndex(key => names[key] === bone.name))
    const geometry = source.geometry.clone().applyMatrix4(source.bindMatrix)
    const target = geometry.getAttribute('skinIndex')
    for (let i = 0; i < indices.count; i++) {
      let sum = 0
      for (let k = 0; k < 4; k++) {
        const index = indices.getComponent(i, k)
        const weight = weights.getComponent(i, k)
        if (!Number.isFinite(weight) || weight < 0) throw new Error('服装骨骼权重无效')
        sum += weight
        if (weight !== 0 && (order[index] === undefined || order[index] < 0)) {
          throw new Error('服装引用了未映射的骨骼 ' + (source.skeleton.bones[index]?.name ?? index))
        }
        target.setComponent(i, k, weight === 0 ? 0 : order[index])
      }
      if (Math.abs(sum - 1) > 0.001) throw new Error('服装骨骼权重总和应为 1')
    }
    return skinPart(geometry, source.material)
  }
  return { body, skins, skeleton, joints, mount, skinPart, importPart, portrait: profile.portrait }
}

export type Rig = ReturnType<typeof bindHumanoid>
export type Joint = Rig['joints'][JointName]
